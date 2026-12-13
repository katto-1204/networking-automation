from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
from hmac import compare_digest
from threading import Lock
from time import monotonic
from typing import Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, PlainTextResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, ConfigDict, Field
from starlette.middleware.trustedhost import TrustedHostMiddleware

from crud_operations import Change, OPTIONS, READS
from engine import KNOWN_HOSTS, Settings, batch, proofs, redact, settings, targets
from inventory import ROOT, PROFILE, LINUX, load_inventory
import linux_lab
from readiness import inspect_lab
from storage import STATE, backup_text, diff, put, records

app = FastAPI(title="Network Automation", version="1.0.0")
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1", "[::1]"])
security = HTTPBearer(auto_error=False)
pool = ThreadPoolExecutor(max_workers=3, thread_name_prefix="job")
guard = Lock()
pending = OrderedDict()
previews = OrderedDict()
TOKEN = ROOT / ".api-token"


def authorize(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    try:
        expected = TOKEN.read_text(encoding="utf-8-sig").strip()
    except OSError:
        raise HTTPException(503, "Run setup to create the operator key") from None
    if len(expected) < 32 or credentials is None or not compare_digest(
        credentials.credentials.encode(), expected.encode()
    ):
        raise HTTPException(401, "Enter the local operator key", headers={"WWW-Authenticate": "Bearer"})


secured = APIRouter(prefix="/api", dependencies=[Depends(authorize)])


@app.exception_handler(RequestValidationError)
async def invalid_request(request: Request, error: RequestValidationError):
    fields = [".".join(str(part) for part in item["loc"] if part != "body") for item in error.errors()]
    return JSONResponse(status_code=422, content={"detail": "Check fields: " + ", ".join(fields)})


@app.exception_handler(ValueError)
async def invalid_value(request: Request, error: ValueError):
    return JSONResponse(status_code=400, content={"detail": str(error)})


class Selection(BaseModel):
    model_config = ConfigDict(extra="forbid")
    devices: list[str] = Field(min_length=1, max_length=25)


class ReadRequest(Selection):
    resource: str


class PreviewRequest(Selection):
    change: Change


class ExecutionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    confirmation: str = Field(pattern=r"^[a-f0-9]{32}$")


class JobStarted(BaseModel):
    id: str


class JobResult(BaseModel):
    id: str
    status: Literal["queued", "running", "passed", "failed", "partial", "cancelled"]
    total: int
    operation: str
    results: dict[str, dict]
    duration_ms: int | None = None
    confirmation: str | None = None
    error: str | None = None


@app.get("/api/health")
def health():
    return {"status": "ready", "operator_key_configured": TOKEN.is_file()}


def submit(devices, action, resource=None, change=None, confirmed=None):
    job_id = uuid4().hex
    description = change.operation if change else resource or action
    initial = dict(id=job_id, status="queued", total=len(devices), results={}, operation=description)

    def run():
        try:
            result = batch(devices, action, job_id, resource, change, confirmed)
            if action == "preview":
                proof = proofs(result)
                for item in result["results"].values():
                    item.pop("snapshot", None)
                    item.pop("identity", None)
                with guard:
                    if len(proof) == len(devices):
                        previews[job_id] = (monotonic() + 300, [d.name for d in devices], change, proof)
                        while len(previews) > 40:
                            previews.popitem(last=False)
                        result["confirmation"] = job_id
                    pending[job_id] = result
        except Exception:
            failed = dict(initial, status="failed", error="Job interrupted. Check local service and storage.")
            if action == "preview":
                with guard:
                    pending[job_id] = failed
            else:
                put("job", job_id, failed)
        finally:
            with guard:
                active.discard(job_id)

    with guard:
        if len(active) >= 12:
            raise HTTPException(429, "The job queue is full")
        active.add(job_id)
        if action == "preview":
            pending[job_id] = initial
            while len(pending) > 60:
                pending.popitem(last=False)
        else:
            put("job", job_id, initial)
        pool.submit(run)
    return JobStarted(id=job_id)


active = set()


@secured.get("/monitor")
def monitor():
    if not LINUX:
        raise HTTPException(409, "Activate the Containerlab profile for live monitoring")
    from monitor import snapshot
    return snapshot()


@secured.get("/devices")
def devices():
    cache = {item["id"]: item for item in records("connectivity") if item.get("verified")}
    return [dict(device.public(), connectivity=cache.get(device.name)) for device in load_inventory().values()]


@secured.get("/devices/{name}")
def device_details(name: str):
    for device in devices():
        if device["name"] == name:
            return device
    raise HTTPException(404, "Device not found")


@secured.post("/devices/test", response_model=JobStarted)
def test_devices(request: Selection):
    return submit(targets(request.devices), "test")


@secured.get("/catalog")
def catalog():
    return {
        "changes": {name: {"roles": roles, "fields": fields} for name, (roles, fields) in OPTIONS.items() if not LINUX or name in linux_lab.CHANGES},
        "reads": {name: {"roles": roles, "command": name if LINUX else cmd} for name, (roles, cmd) in READS.items() if not LINUX or name in linux_lab.READS},
    }


@secured.post("/read", response_model=JobStarted)
def read_devices(request: ReadRequest):
    if request.resource not in READS:
        raise ValueError("Unknown read operation")
    return submit(targets(request.devices, READS[request.resource][0]), "read", resource=request.resource)


@secured.post("/operations/preview", response_model=JobStarted)
def preview(request: PreviewRequest):
    operation = request.change.operation
    if operation not in OPTIONS:
        raise ValueError("Unknown change operation")
    selected = targets(request.devices, OPTIONS[operation][0])
    request.change.for_devices(selected)
    return submit(selected, "preview", change=request.change)


@secured.post("/operations/execute", response_model=JobStarted)
def execute(request: ExecutionRequest):
    with guard:
        entry = previews.pop(request.confirmation, None)
    if entry is None or monotonic() > entry[0]:
        raise HTTPException(409, "Preview expired or was already used. Preview again.")
    _, names, change, proof = entry
    return submit(targets(names, OPTIONS[change.operation][0]), "execute", change=change, confirmed=proof)


@secured.get("/jobs/{job_id}", response_model=JobResult)
@secured.get("/jobs/{job_id}/results", response_model=JobResult)
def job(job_id: str):
    with guard:
        item = pending.get(job_id)
        running = job_id in active
    if item:
        return item
    entries = records("job", job_id)
    if not entries:
        raise HTTPException(404, "Job not found")
    item = entries[0]
    if item["status"] in {"running", "queued"} and not running:
        item.update(status="failed", error="Service restarted during this job. Inspect the devices.")
    return item


@secured.get("/operations")
def operations():
    return records("job", limit=50)


@secured.post("/backups", response_model=JobStarted)
def create_backup(request: Selection):
    return submit(targets(request.devices), "backup")


@secured.get("/backups")
def list_backups():
    return records("backup")


def visible_backup(identifier):
    try:
        name, content = backup_text(identifier)
    except KeyError:
        raise HTTPException(404, "Backup not found") from None
    secrets = [secret for device in load_inventory().values() for secret in (
        device.password.get_secret_value(), device.secret.get_secret_value()
    )]
    return name, redact(content, secrets)


@secured.get("/backups/{identifier}", response_class=PlainTextResponse)
def get_backup(identifier: str, download: bool = False):
    name, content = visible_backup(identifier)
    headers = {"Content-Disposition": f'attachment; filename="{name}"'} if download else {}
    return PlainTextResponse(content, headers=headers)


@secured.get("/backups/{identifier}/compare/{other}", response_class=PlainTextResponse)
def compare_backups(identifier: str, other: str):
    return diff(visible_backup(identifier)[1], visible_backup(other)[1])


@secured.get("/lab-check")
def lab_check():
    return inspect_lab(KNOWN_HOSTS)


@secured.get("/dashboard")
def dashboard():
    return {"devices": devices(), "operations": operations()[:8], "backups": list_backups()[:5]}


@secured.get("/settings")
def get_settings():
    return dict(settings().model_dump(), backup_directory=str(STATE / "backups"),
                ssh_keys_ready=KNOWN_HOSTS.is_file(), inventory=str(PROFILE / "devices.yaml"))


@secured.put("/settings", response_model=Settings)
def update_settings(value: Settings):
    put("settings", "local", {"values": value.model_dump()})
    return value


app.include_router(secured)

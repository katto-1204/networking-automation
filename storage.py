from datetime import datetime, timezone
import difflib
from hashlib import sha256
from uuid import uuid4

from sqlalchemy import Column, JSON, MetaData, String, Table, create_engine, select
from sqlalchemy.dialects.sqlite import insert

from inventory import ROOT, LINUX

STATE = ROOT / ".state" / ("containerlab" if LINUX else ".")
STATE.mkdir(exist_ok=True)
DB = create_engine(f"sqlite:///{(STATE / 'metadata.sqlite3').as_posix()}", connect_args={"timeout": 15})
SCHEMA = MetaData()
RECORDS = Table(
    "records", SCHEMA,
    Column("kind", String, primary_key=True),
    Column("id", String, primary_key=True),
    Column("updated", String, nullable=False),
    Column("data", JSON, nullable=False),
)
SCHEMA.create_all(DB)


def now():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def put(kind, record_id, data):
    values = {"kind": kind, "id": record_id, "updated": now(), "data": data}
    statement = insert(RECORDS).values(**values)
    with DB.begin() as connection:
        connection.execute(statement.on_conflict_do_update(
            index_elements=["kind", "id"],
            set_={"updated": statement.excluded.updated, "data": statement.excluded.data},
        ))


def records(kind, record_id=None, limit=100):
    query = select(RECORDS).where(RECORDS.c.kind == kind)
    if record_id is not None:
        query = query.where(RECORDS.c.id == record_id)
    with DB.connect() as connection:
        return [dict(row.data, id=row.id, updated=row.updated) for row in connection.execute(
            query.order_by(RECORDS.c.updated.desc()).limit(limit)
        )]


def save_backup(device, content, backup_type, job_id):
    directory = STATE / "backups" / device
    directory.mkdir(parents=True, exist_ok=True)
    identifier = uuid4().hex
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S-%fZ")
    filename = f"{device}_{timestamp}_{identifier[:8]}_running-config.txt"
    data = content.encode("utf-8")
    (directory / filename).write_bytes(data)
    put("backup", identifier, {
        "device": device, "filename": filename, "type": backup_type, "size": len(data),
        "sha256": sha256(data).hexdigest(), "job": job_id,
    })
    return identifier


def backup_text(identifier):
    entries = records("backup", identifier)
    if not entries:
        raise KeyError("Backup not found")
    item = entries[0]
    data = (STATE / "backups" / item["device"] / item["filename"]).read_bytes()
    if sha256(data).hexdigest() != item["sha256"]:
        raise ValueError("Backup integrity check failed")
    return item["filename"], data.decode("utf-8")


def diff(left, right):
    return "".join(difflib.unified_diff(
        left.splitlines(keepends=True), right.splitlines(keepends=True),
        fromfile="Earlier", tofile="Later",
    ))

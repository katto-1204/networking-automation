import asyncio
from contextlib import contextmanager
from threading import Barrier

import httpx
from pydantic import ValidationError
from sqlalchemy import create_engine
import pytest

import api
from crud_operations import Change, build_plan
import engine
from inventory import ROOT, load_inventory
import storage


@pytest.fixture
def inventory():
    return load_inventory(ROOT / "devices.example.yaml")


@pytest.fixture(autouse=True)
def isolated_storage(tmp_path, monkeypatch):
    database = create_engine(f"sqlite:///{(tmp_path / 'test.sqlite').as_posix()}")
    storage.SCHEMA.create_all(database)
    monkeypatch.setattr(storage, "DB", database)
    monkeypatch.setattr(storage, "STATE", tmp_path)


def test_inventory_and_validation(tmp_path, inventory):
    assert [str(item.host) for item in inventory.values()] == ["192.168.56.21", "192.168.56.22", "192.168.56.23"]
    assert "password" not in inventory["R1"].public()
    path = tmp_path / "devices.yaml"
    content = (ROOT / "devices.example.yaml").read_text()
    for fault in (content.replace(".22", ".21"), content.replace("R2", "R1"),
                  content.replace(".21", ".101"), "!!python/object/apply:builtins.print [unsafe]"):
        path.write_text(fault)
        with pytest.raises(ValueError):
            load_inventory(path)


@pytest.mark.parametrize("values", [
    {"operation": "create-vlan", "vlan": 4095, "name": "Lab"},
    {"operation": "create-loopback", "address": "10.10.22.1/99"},
    {"operation": "create-route", "prefix": "10.10.22.1/24"},
    {"operation": "update-description", "description": "test\nshutdown"},
])
def test_invalid_input(values):
    with pytest.raises(ValidationError):
        Change.model_validate(values)


RUNNING = """Building configuration...

Current configuration : 200 bytes
!
hostname R1
!
interface GigabitEthernet0/0
 ip address 192.168.56.21 255.255.255.0
!
interface Loopback220
 description Old
 ip address 10.10.22.1 255.255.255.255
!
end
"""


def test_config_is_hierarchical(inventory):
    plan = build_plan(inventory["R1"], Change(operation="update-description", interface="Loopback220",
                                              description="Verified"), RUNNING)
    assert plan.commands == ("interface Loopback220", "description Verified")
    assert not plan.matches(RUNNING.replace("hostname R1", "hostname R1\n description Verified"))
    assert plan.matches(RUNNING.replace("description Old", "description Verified"))


def test_delete_and_enable_verification(inventory):
    removed = build_plan(inventory["R1"], Change(operation="delete-loopback", interface="Loopback220"), RUNNING)
    assert not removed.matches(RUNNING)
    assert removed.matches(RUNNING[:RUNNING.index("interface Loopback")] + "end")
    enabled = build_plan(inventory["R1"], Change(operation="update-state", interface="Loopback220", enabled=True), RUNNING)
    assert enabled.matches(RUNNING)
    assert not enabled.matches(RUNNING.replace("description Old", "shutdown"))


def test_protected_resources(inventory):
    for device, fields in [
        ("R1", dict(operation="update-state", interface="GigabitEthernet0/0", enabled=False)),
        ("R1", dict(operation="delete-user", name="netadmin")),
        ("R1", dict(operation="create-route", prefix="0.0.0.0/0", next_hop="10.0.12.2")),
        ("SW1", dict(operation="delete-vlan", vlan=100)),
        ("SW1", dict(operation="delete-loopback", interface="Loopback220")),
    ]:
        with pytest.raises(ValueError):
            build_plan(inventory[device], Change(**fields), RUNNING)


def test_per_device_address_map(inventory):
    devices = [inventory["R1"], inventory["R2"]]
    change = Change(operation="create-loopback", interface="Loopback221",
                    addresses={"R1": "10.10.22.31/32", "R2": "10.10.22.32/32"})
    assert str(change.for_devices(devices)["R2"].address) == "10.10.22.32/32"
    with pytest.raises(ValueError, match="distinct"):
        Change(operation="create-loopback", interface="Loopback221", address="10.10.22.31/32").for_devices(devices)


def test_backup_integrity_and_diff():
    identifier = storage.save_backup("R1", RUNNING, "manual", None)
    filename, data = storage.backup_text(identifier)
    assert data == RUNNING
    assert "+ description New" in storage.diff(RUNNING, RUNNING.replace("Old", "New"))
    (storage.STATE / "backups" / "R1" / filename).write_bytes(b"tampered")
    with pytest.raises(ValueError):
        storage.backup_text(identifier)


def test_redaction():
    visible = engine.redact("username netadmin privilege 15 secret 9 $HASH\nsnmp-server community lab RW\nprivatePassword",
                            ["privatePassword"])
    assert "$HASH" not in visible and "community lab" not in visible and "privatePassword" not in visible


def test_setup_failure_does_not_claim_a_connection_check(inventory, monkeypatch):
    @contextmanager
    def missing_key(device, timeout):
        raise engine.SetupRequired("Missing verified host key")
        yield

    monkeypatch.setattr(engine, "connect", missing_key)
    result = engine.worker(inventory["R1"], "test")
    assert result["status"] == "failed"
    assert storage.records("connectivity", "R1") == []


class Session:
    def __init__(self, action):
        self.action = action
        self.running = RUNNING
        self.startup = RUNNING
        self.saves = 0

    def send_command(self, command, **kwargs):
        return {"show version": "Cisco IOS Software, IOSv", "show running-config": self.running,
                "show startup-config": self.startup}[command]

    def send_config_set(self, commands, **kwargs):
        assert commands == ("interface Loopback220", "description New")
        if self.action == "cli-error":
            return "% Invalid input detected at '^' marker."
        if self.action != "verify-error":
            self.running = self.running.replace("Old", "New")
        return "Configuration mode exited"

    def save_config(self):
        self.saves += 1
        if self.action == "save-error":
            return "% Error saving configuration"
        self.startup = self.running
        return "[OK]"


@pytest.mark.parametrize("case,status,saves", [
    ("ok", "passed", 1), ("cli-error", "partial", 0), ("verify-error", "partial", 0),
    ("save-error", "partial", 1), ("changed", "failed", 0),
])
def test_verify_before_save_and_report_partial(inventory, monkeypatch, case, status, saves):
    device = inventory["R1"]
    session = Session(case)

    @contextmanager
    def mock_connection(device, timeout):
        yield session

    monkeypatch.setattr(engine, "connect", mock_connection)
    change = Change(operation="update-description", interface="Loopback220", description="New")
    preview = engine.worker(device, "preview", change=change)
    if case == "changed":
        session.running = RUNNING.replace("Old", "Changed outside the app")
    proof = preview["identity"], preview["snapshot"]
    result = engine.worker(device, "execute", change=change, confirmed=proof)
    assert result["status"] == status and session.saves == saves
    assert ("backup" in result) == (case != "changed")
    if case == "ok":
        assert result["execution"] == result["verification"] == result["save"] == result["persistence"] == "passed"


def test_concurrent_partial_result(inventory, monkeypatch):
    barrier = Barrier(2)

    def worker(device, *args):
        barrier.wait(timeout=5)
        return {"device": device.name, "status": "passed" if device.name == "R1" else "failed"}

    monkeypatch.setattr(engine, "worker", worker)
    report = engine.batch([inventory["R1"], inventory["R2"]], "test")
    assert report["status"] == "partial"
    assert set(report["results"]) == {"R1", "R2"}
    assert storage.records("job", report["id"])[0]["status"] == "partial"


def test_http_auth_and_validation(tmp_path, monkeypatch):
    token = tmp_path / "token"
    token.write_text("a" * 40)
    monkeypatch.setattr(api, "TOKEN", token)
    monkeypatch.setattr(api, "load_inventory", lambda: load_inventory(ROOT / "devices.example.yaml"))
    async def verify():
        transport = httpx.ASGITransport(app=api.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://127.0.0.1") as client:
            assert (await client.get("/api/health")).status_code == 200
            assert (await client.get("/api/lab-check")).status_code == 401
            assert (await client.get("/api/devices")).status_code == 401
            headers = {"Authorization": "Bearer " + "a" * 40}
            response = await client.get("/api/devices", headers=headers)
            assert response.status_code == 200 and len(response.json()) == 3
            assert "REPLACE_ME" not in response.text
            error = await client.post("/api/operations/execute", json={"confirmation": "learn-my-value"}, headers=headers)
            assert error.status_code == 422 and "learn-my-value" not in error.text

    asyncio.run(verify())

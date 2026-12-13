import pytest

from crud_operations import Change, OPTIONS, READS
import engine
from storage import backup_text

from inventory import LINUX

pytestmark = [pytest.mark.live, pytest.mark.skipif(LINUX, reason="Cisco profile only")]


def check(report):
    assert report["status"] == "passed", report
    return report


@pytest.fixture
def device_pair():
    return engine.targets(["R1", "R2"])


def apply(devices, operation, **parameters):
    assert all(device.role in OPTIONS[operation][0] for device in devices)
    change = Change(operation=operation, **parameters)
    plans = check(engine.batch(devices, "preview", change=change))
    return check(engine.batch(devices, "execute", change=change, confirmed=engine.proofs(plans)))


def retrieve(devices, resource):
    assert resource in READS
    return check(engine.batch(devices, "read", resource=resource))


def cleanup(devices, operation, **parameters):
    change = Change(operation=operation, **parameters)
    report = engine.batch(devices, "preview", change=change)
    proof = engine.proofs(report)
    available = [device for device in devices if device.name in proof]
    if available:
        check(engine.batch(available, "execute", change=change, confirmed=proof))


def test_connections_and_reads():
    devices = engine.targets(["R1", "R2", "SW1"])
    check(engine.batch(devices, "test"))
    for resource in ("ssh", "version", "interfaces"):
        retrieve(devices, resource)
    retrieve(devices[:2], "routes")
    retrieve(devices[2:], "vlans")
    backups = check(engine.batch(devices, "backup"))
    for item in backups["results"].values():
        assert backup_text(item["backup"])[1].strip().endswith("end")


def test_two_router_crud_and_persistence(device_pair):
    name = "Loopback892"
    addresses = {"R1": "10.10.89.21/32", "R2": "10.10.89.22/32"}
    create = Change(operation="create-loopback", interface=name, addresses=addresses)
    preview = check(engine.batch(device_pair, "preview", change=create))
    try:
        result = check(engine.batch(device_pair, "execute", change=create, confirmed=engine.proofs(preview)))
        assert all(row["persistence"] == "passed" for row in result["results"].values())
        assert all(name in item["output"] for item in retrieve(device_pair, "interfaces")["results"].values())
        apply(device_pair, "update-description", interface=name, description="Integration test")
        apply(device_pair, "update-state", interface=name, enabled=False)
        apply(device_pair, "update-state", interface=name, enabled=True)
        apply(device_pair, "delete-loopback", interface=name)
        assert all(name not in item["output"] for item in retrieve(device_pair, "interfaces")["results"].values())
    finally:
        cleanup(device_pair, "delete-loopback", interface=name)


def test_switch_vlan():
    switch = engine.targets(["SW1"])
    create = Change(operation="create-vlan", vlan=892, name="INTEGRATION")
    preview = check(engine.batch(switch, "preview", change=create))
    try:
        check(engine.batch(switch, "execute", change=create, confirmed=engine.proofs(preview)))
        assert "INTEGRATION" in retrieve(switch, "vlans")["results"]["SW1"]["output"]
        apply(switch, "update-vlan", vlan=892, name="INTEGRATION2")
        apply(switch, "delete-vlan", vlan=892)
    finally:
        cleanup(switch, "delete-vlan", vlan=892)


def test_router_route_and_batch_error(device_pair):
    router = device_pair[:1]
    options = {"prefix": "10.10.89.128/28", "next_hop": "10.0.12.2"}
    existing = retrieve(router, "running")["results"]["R1"]["output"]
    assert "ip route 10.10.89.128 255.255.255.240 10.0.12.2" not in existing
    try:
        apply(router, "create-route", **options)
        assert "10.10.89.128" in retrieve(router, "routes")["results"]["R1"]["output"]
        apply(router, "delete-route", **options)
    finally:
        cleanup(router, "delete-route", **options)
    bad_port = device_pair[1].model_copy(update={"port": 65022})
    report = engine.batch([device_pair[0], bad_port], "test")
    assert report["status"] == "partial"
    assert report["results"]["R1"]["status"] == "passed"
    assert report["results"]["R2"]["status"] == "failed"


def test_authentication_failure(device_pair):
    from pydantic import SecretStr

    original = device_pair[1]
    incorrect = original.model_copy(update={"password": SecretStr("integration-invalid-credential")})
    result = engine.worker(incorrect, "test")
    assert result["status"] == "failed"
    assert result["error"] == "SSH authentication failed"

"""Opt-in CRUD checks on the dedicated Containerlab profile."""
import json
import pytest
import engine
from crud_operations import Change
from inventory import LINUX
from storage import backup_text

pytestmark = [pytest.mark.live, pytest.mark.skipif(not LINUX, reason="Containerlab only")]


def checked(devices, action, **args):
    report = engine.batch(devices, action, **args)
    assert report["status"] == "passed", {k: v.get("error") for k, v in report["results"].items()}
    return report


def mutate(devices, operation, **args):
    change = Change(operation=operation, **args)
    preview = checked(devices, "preview", change=change)
    result = checked(devices, "execute", change=change, confirmed=engine.proofs(preview))
    for row in result["results"].values():
        assert row["persistence"] == "passed"
        assert json.loads(backup_text(row["backup"])[1])["node"] == row["device"]


def test_linux_ssh_and_backups():
    devices = engine.targets(["R1", "R2", "SW1"])
    checked(devices, "test")
    for read in ("interfaces", "running", "startup"):
        checked(devices, "read", resource=read)
    checked(devices, "backup")


def test_linux_routers():
    routers = engine.targets(["R1", "R2"])
    interface = "Loopback892"
    mutate(routers, "create-loopback", interface=interface, addresses={"R1":"10.10.89.21/32","R2":"10.10.89.22/32"})
    try:
        mutate(routers, "update-description", interface=interface, description="Integration check")
        mutate(routers, "update-state", interface=interface, enabled=False)
        mutate(routers, "update-state", interface=interface, enabled=True)
        rows = checked(routers, "read", resource="interfaces")["results"]
        assert all(json.loads(row["output"])[interface]["description"] == "Integration check" for row in rows.values())
    finally:
        mutate(routers, "delete-loopback", interface=interface)


def test_linux_switch():
    switch = engine.targets(["SW1"])
    mutate(switch, "create-vlan", vlan=892, name="TEST")
    try:
        mutate(switch, "update-vlan", vlan=892, name="UPDATED")
        rows = checked(switch, "read", resource="vlans")["results"]
        assert json.loads(rows["SW1"]["output"])["892"]["name"] == "UPDATED"
    finally:
        mutate(switch, "delete-vlan", vlan=892)


def test_linux_route():
    router = engine.targets(["R1"])
    args = dict(prefix="10.10.89.128/28", next_hop="10.0.12.2")
    mutate(router, "create-route", **args)
    try:
        rows = checked(router, "read", resource="routes")["results"]
        assert any(row["dst"] == args["prefix"] for row in json.loads(rows["R1"]["output"]))
    finally:
        mutate(router, "delete-route", **args)


def test_ospf_advertisement_and_withdrawal():
    from time import sleep, monotonic
    r1, r2 = engine.targets(["R1", "R2"])
    prefix = "10.10.89.31/32"
    def observe(device):
        row = checked([device], "read", resource="ospf")["results"][device.name]
        data = json.loads(row["output"])
        assert any(peer["state"].startswith("Full") for peers in data["neighbors"]["neighbors"].values() for peer in peers)
        return data["routes"]

    def wait_for_route(expected):
        deadline = monotonic() + 45
        while monotonic() < deadline:
            routes = observe(r2)
            if any(r.get("installed") for r in routes.get(prefix, [])) == expected:
                return
            sleep(1)
        pytest.fail(f"OSPF route presence failed to converge to {expected}")

    assert any(r.get("installed") for r in observe(r1)["10.255.0.2/32"])
    assert any(r.get("installed") for r in observe(r2)["10.255.0.1/32"])
    assert prefix not in observe(r2)
    mutate([r1], "create-loopback", interface="Loopback893", address=prefix)
    try:
        mutate([r1], "create-ospf-network", prefix=prefix, process=1, area=0)
        try:
            wait_for_route(True)
        finally:
            mutate([r1], "delete-ospf-network", prefix=prefix, process=1, area=0)
        wait_for_route(False)
    finally:
        mutate([r1], "delete-loopback", interface="Loopback893")

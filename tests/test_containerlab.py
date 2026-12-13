from pathlib import Path
import runpy
import yaml
import pytest

from inventory import Device, ROOT
from crud_operations import Change
import linux_lab


def test_topology_ports_and_links():
    topo = yaml.safe_load((ROOT / "containerlab/network.clab.yml").read_text())["topology"]
    assert len(topo["links"]) == 3
    assert len({s for link in topo["links"] for s in link["endpoints"]}) == 6
    for i, name in enumerate(("R1", "R2", "SW1"), 2221):
        assert topo["nodes"][name]["ports"] == [f"127.0.0.1:{i}:22/tcp"]
        device = dict(name=name, role="switch" if name == "SW1" else "router",
                      device_type="linux", management_interface="eth0", lab_interfaces=["eth1", "eth2"],
                      host="127.0.0.1", port=i, username="netadmin", password="example", secret="example")
        Device(**device)
        for override in (dict(port=22), dict(host="192.168.56.21"), dict(device_type="cisco_ios")):
            with pytest.raises(ValueError):
                Device(**(device | override))


@pytest.mark.parametrize("name", ["R1", "SW1"])
def test_kernel_commands_are_scoped(name, monkeypatch):
    original = Path.read_text
    monkeypatch.setattr(Path, "read_text", lambda p, *a, **kw: name if p.as_posix() == "/data/name" else original(p, *a, **kw))
    plan = runpy.run_path(str(ROOT / "containerlab/node.py"))["plan"]
    state = dict(interfaces={"eth0": {"address":"172.31.56.21/24"}, "eth1": {"address":""}}, routes={}, vlans={})
    for c in (dict(operation="update-state", interface="eth0", enabled=False),
              dict(operation="delete-loopback", interface="eth1"),
              dict(operation="delete-vlan", vlan=100),
              dict(operation="create-loopback", interface="Loopback1", address="192.168.1.1/32"),
              dict(operation="update-description", interface="eth1", description="hello; exit")):
        with pytest.raises(ValueError):
            plan(c, state)
    if name == "R1":
        cmds = plan(dict(operation="create-loopback", interface="Loopback1", address="10.10.0.1/32"), state)
        assert cmds[-1] == ["ip","address","add","10.10.0.1/32","dev","Loopback1"]
    else:
        cmds = plan(dict(operation="create-vlan", vlan=30, name="Students"), state)
        assert cmds[0] == ["bridge","vlan","add","vid","30","dev","br0","self"]


def test_linux_verification():
    change = Change(operation="update-description", interface="Loopback1", description="Test")
    assert not linux_lab.matches(change, {"interfaces": {}})
    assert linux_lab.matches(change, {"interfaces": {"Loopback1": {"description":"Test"}}})
    assert not linux_lab.matches(Change(operation="delete-vlan", vlan=30),
                                 {"interfaces": {"Vlan30": {}}, "vlans": {}})

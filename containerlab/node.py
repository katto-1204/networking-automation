"""Restricted Netmiko endpoint for three dedicated Linux network namespaces."""
import ipaddress
import json
import os
from pathlib import Path
import platform
import re
import shlex
import socket
import subprocess
import sys
if __name__ == "__main__":
    sys.path.insert(0, "/opt")
    import routing

NAME = Path("/data/name").read_text().strip()
SW = NAME == "SW1"
FILE = Path("/data/startup.json")


def run(*args):
    return subprocess.check_output(args, text=True, stderr=subprocess.STDOUT).strip()


def state():
    interfaces = {}
    for row in json.loads(run("ip", "-j", "address")):
        name = row["ifname"]
        interfaces[name] = dict(address=next((f"{a['local']}/{a['prefixlen']}" for a in row.get("addr_info", [])
                                              if a["family"] == "inet"), ""),
                                enabled="UP" in row["flags"], link="LOWER_UP" in row["flags"],
                                description=Path("/sys/class/net", name, "ifalias").read_text().strip())
    routes = {r["dst"]: r["gateway"] for r in json.loads(run("ip", "-j", "-4", "route"))
              if r.get("gateway") and r.get("dev") == "eth1" and r.get("protocol", "boot") == "boot"}
    vlans = {}
    if SW:
        for port in json.loads(run("bridge", "-j", "vlan", "show")):
            for v in port["vlans"]:
                tag = str(v["vlan"])
                entry = vlans.setdefault(tag, dict(name=interfaces.get("Vlan"+tag, {}).get("description", ""), ports=[]))
                entry["ports"].append(port["ifname"])
    return dict(node=NAME, interfaces=interfaces, routes=routes, vlans=vlans,
                frr="" if SW else routing.cli("show running-config"),
                forwarding=Path("/proc/sys/net/ipv4/ip_forward").read_text().strip() == "1")


def plan(c, s):
    op = c["operation"]
    name = c.get("interface", "")
    interfaces = s["interfaces"]
    if op in ("create-route", "delete-route") and not SW:
        prefix = ipaddress.ip_network(c["prefix"])
        hop = "10.0.12.2" if NAME == "R1" else "10.0.12.1"
        if not prefix.subnet_of(ipaddress.ip_network("10.10.0.0/16")) or c["next_hop"] != hop:
            raise ValueError("Use a lab prefix and the other router's transit address")
        add = op == "create-route"
        if add and str(prefix) in s["routes"] or not add and s["routes"].get(str(prefix)) != hop:
            raise ValueError("Route exists or cannot be removed")
        return [["ip", "route", "add" if add else "del", str(prefix), "via", hop, "dev", "eth1"]]
    if op in ("create-vlan", "update-vlan", "delete-vlan") and SW:
        vlan = int(c["vlan"])
        if not 2 <= vlan <= 4094 or vlan in (100, 1002, 1003, 1004, 1005):
            raise ValueError("Protected VLAN")
        tag = str(vlan)
        link = "Vlan" + tag
        entry = s["vlans"].get(tag)
        cmds = []
        if op == "create-vlan":
            if entry or link in interfaces:
                raise ValueError("VLAN already exists")
            cmds = [["bridge", "vlan", "add", "vid", tag, "dev", "br0", "self"],
                    ["ip", "link", "add", "link", "br0", "name", link, "type", "vlan", "id", tag],
                    ["ip", "link", "set", link, "up"]]
        elif not entry or link not in interfaces or entry["ports"] != ["br0"]:
            raise ValueError("Missing or assigned VLAN")
        if op == "delete-vlan":
            return [["ip", "link", "del", link], ["bridge", "vlan", "del", "vid", tag, "dev", "br0", "self"]]
        if not re.fullmatch(r"[A-Za-z][A-Za-z0-9_.-]{0,31}", c["name"]):
            raise ValueError("Invalid VLAN name")
        return cmds + [["ip", "link", "set", link, "alias", c["name"]]]
    loop = re.fullmatch(r"Loopback[0-9]{1,4}", name) and not SW
    if not loop and name not in ("eth1", "eth2"):
        raise ValueError("Protected interface or unsupported operation")
    if op != "create-loopback" and name not in interfaces:
        raise ValueError("Missing interface")
    if op in ("create-loopback", "update-address") and loop:
        addr = ipaddress.ip_interface(c["address"])
        if addr.network.prefixlen != 32 or addr.ip not in ipaddress.ip_network("10.10.0.0/16"):
            raise ValueError("Use a /32 address in 10.10.0.0/16")
        if any(i["address"] == str(addr) for i in interfaces.values()):
            raise ValueError("Address already configured")
        if op == "create-loopback":
            if name in interfaces:
                raise ValueError("Interface already exists")
            cmds = [["ip", "link", "add", name, "type", "dummy"], ["ip", "link", "set", name, "up"]]
        else:
            cmds = [["ip", "address", "del", interfaces[name]["address"], "dev", name]]
        return cmds + [["ip", "address", "add", str(addr), "dev", name]]
    if op == "delete-loopback" and loop:
        return [["ip", "link", "del", name]]
    if op == "update-description" and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9 ._/-]{0,79}", c["description"]):
        return [["ip", "link", "set", name, "alias", c["description"]]]
    if op == "update-state" and loop:
        return [["ip", "link", "set", name, "up" if c["enabled"] else "down"]]
    raise ValueError("Unsupported change for this interface")


def apply(change):
    for args in plan(change, state()):
        run(*args)


def init():
    for dev in ("eth1", "eth2"):
        run("ip", "link", "set", dev, "up")
    if SW:
        run("ip", "link", "add", "br0", "type", "bridge", "vlan_filtering", "1")
        for dev in ("eth1", "eth2"):
            run("ip", "link", "set", dev, "master", "br0")
        run("ip", "link", "set", "br0", "up")
    else:
        Path("/proc/sys/net/ipv4/ip_forward").write_text("1")
        for dev, addr in [("eth1", "10.0.12."+NAME[-1]+"/30"), ("eth2", "10.0.23."+NAME[-1]+"/24")]:
            run("ip", "address", "replace", addr, "dev", dev)
        routing.start()
    if FILE.exists():
        saved = json.loads(FILE.read_text())
        for dev, row in saved["interfaces"].items():
            if dev.startswith("Loopback"):
                apply(dict(operation="create-loopback", interface=dev, address=row["address"]))
                if not row["enabled"]:
                    apply(dict(operation="update-state", interface=dev, enabled=False))
            if row["description"] and (dev.startswith("Loopback") or dev in ("eth1", "eth2")):
                apply(dict(operation="update-description", interface=dev, description=row["description"]))
        for tag, row in saved["vlans"].items():
            if tag != "1":
                apply(dict(operation="create-vlan", vlan=tag, name=row["name"]))
        for prefix, hop in saved["routes"].items():
            apply(dict(operation="create-route", prefix=prefix, next_hop=hop))
    else:
        save()


def save():
    if not SW:
        routing.persist()
    tmp = FILE.with_suffix(".tmp")
    tmp.write_text(json.dumps(state(), sort_keys=True))
    os.replace(tmp, FILE)
    return "saved"


def handle(line):
    if line == "monitor":
        return dict(stats=routing.stats(), interfaces=state()["interfaces"], ospf=None if SW else routing.ospf())
    if line == "ospf" and not SW:
        return routing.ospf()
    if line == "version":
        return dict(node=NAME, version="Linux " + platform.release(), hostname=socket.gethostname())
    if line == "startup":
        stored = json.loads(FILE.read_text())
        if not SW:
            stored["frr"] = routing.SAVED.read_text()
        return stored
    if line == "save":
        return save()
    if line == "uptime":
        return run("cat", "/proc/uptime")
    if line == "routes":
        return json.loads(run("ip", "-j", "-4", "route"))
    if line == "running":
        return state()
    verb, raw = line.split(" ", 1)
    change = json.loads(raw)
    if not SW and change["operation"] in ("create-ospf-network", "delete-ospf-network", "update-ospf-cost"):
        commands = routing.plan(change)
        if verb == "preview":
            return ["configure terminal", *commands, "end", "write memory"]
        if verb == "apply":
            routing.cli("configure terminal", *commands, "end")
            return "applied"
    if verb == "preview":
        return [shlex.join(args) for args in plan(change, state())]
    if verb == "apply":
        apply(change)
        return "applied"
    raise ValueError("Unknown operation")


if __name__ == "__main__":
    if sys.argv[1:] == ["init"]:
        init()
    else:
        while True:
            try:
                line = input(NAME + "$ ").strip()
                if line == "exit":
                    break
                if line:
                    print(json.dumps({"data": handle(line)}))
            except EOFError:
                break
            except Exception as exc:
                print(json.dumps({"error": exc.output.strip() if isinstance(exc, subprocess.CalledProcessError) else str(exc)}))

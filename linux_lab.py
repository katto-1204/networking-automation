"""Netmiko transport for the Containerlab Linux profile."""
import json
import re
from hashlib import sha256

from crud_operations import OPTIONS
from storage import save_backup

CHANGES = {"create-ospf-network", "delete-ospf-network", "update-ospf-cost", "create-loopback", "delete-loopback", "create-route", "delete-route",
           "update-description", "update-state", "update-address", "create-vlan", "update-vlan", "delete-vlan"}
READS = {"ospf", "interfaces", "descriptions", "routes", "vlans", "running", "startup", "version", "uptime"}


def query(session, line):
    if line.startswith("apply "):
        output = session.send_config_set([line], enter_config_mode=False, exit_config_mode=False,
                                         strip_prompt=True, strip_command=True, read_timeout=15)
    else:
        output = session.send_command(line, read_timeout=15, cmd_verify=False)
    try:
        reply, = [json.loads(row) for row in output.splitlines() if row.startswith(("{\"data\":", "{\"error\":"))]
    except ValueError:
        raise ValueError("Linux device returned an invalid response") from None
    if "error" in reply:
        raise ValueError(reply["error"])
    return reply["data"]


def encode(data):
    return json.dumps(data, indent=2, sort_keys=True)


def matches(c, state):
    op = c.operation
    if op == "update-ospf-cost":
        return bool(re.search(rf"(?m)^interface eth1\n(?: .+\n)*? ip ospf cost {c.cost}$", state["frr"]))
    if op in {"create-ospf-network", "delete-ospf-network"}:
        found = f"network {c.prefix} area " in state["frr"]
        return found == (op == "create-ospf-network")
    if c.vlan:
        row = state["vlans"].get(str(c.vlan))
        return row is None and f"Vlan{c.vlan}" not in state["interfaces"] if op == "delete-vlan" else bool(row and row["name"] == c.name)
    if c.prefix:
        hop = state["routes"].get(str(c.prefix))
        return hop is None if op == "delete-route" else hop == str(c.next_hop)
    row = state["interfaces"].get(c.interface)
    if op == "delete-loopback":
        return row is None
    if not row:
        return False
    if c.address:
        return row["address"] == str(c.address)
    if c.enabled is not None:
        return row["enabled"] == c.enabled
    return row["description"] == c.description


def operate(session, device, action, resource, change, confirmed, job_id, result, identity):
    version = query(session, "version")
    if version["node"] != device.name:
        raise ValueError("Wrong Containerlab node")
    result["version"] = version["version"]
    if action == "test":
        result["output"] = encode(version)
        return
    if action == "read":
        if resource not in READS or (resource in {"routes","ospf"} and device.role != "router") or (resource == "vlans" and device.role != "switch"):
            raise ValueError("Unsupported Linux read")
        if resource in {"interfaces", "descriptions", "vlans"}:
            state = query(session, "running")
            output = state["vlans" if resource == "vlans" else "interfaces"]
        else:
            output = query(session, resource)
        result["output"] = encode(output)
        return
    before = encode(query(session, "running"))
    if action == "backup":
        result["backup"] = save_backup(device.name, before, "manual", job_id)
        return
    if change.operation not in CHANGES:
        raise ValueError("Unsupported Linux change")
    roles, fields = OPTIONS[change.operation]
    if device.role not in roles or change.model_fields_set != set(fields) | {"operation"} or any(getattr(change, k) is None for k in fields):
        raise ValueError("Check device role and fields")
    payload = change.model_dump_json(exclude_unset=True)
    commands = query(session, "preview " + payload)
    snapshot = sha256((before + payload).encode()).hexdigest()
    result.update(commands=commands, before=before)
    if action == "preview":
        result.update(identity=identity, snapshot=snapshot)
        return
    if action != "execute" or confirmed != (identity, snapshot):
        raise ValueError("The device or plan changed. Preview again.")
    result["backup"] = save_backup(device.name, before, "pre-change", job_id)
    result["execution"] = "started"
    result["output"] = query(session, "apply " + payload)
    result["execution"] = "passed"
    observed = query(session, "running")
    result["after"] = encode(observed)
    if not matches(change, observed):
        raise ValueError("Kernel state did not match the requested change")
    result["verification"] = "passed"
    if query(session, "save") != "saved":
        raise ValueError("Save failed")
    result["save"] = "passed"
    if not matches(change, query(session, "startup")):
        raise ValueError("Startup state differs")
    result["persistence"] = "passed"

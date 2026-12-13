from concurrent.futures import ThreadPoolExecutor, as_completed
from contextlib import contextmanager
from hashlib import sha256
from pathlib import Path
import re
from threading import Lock
from time import perf_counter
from uuid import uuid4

from filelock import FileLock, Timeout
from netmiko import ConnectHandler, NetmikoAuthenticationException, NetmikoTimeoutException
from pydantic import BaseModel, ConfigDict, Field

from crud_operations import READS, Change, build_plan
from inventory import PROFILE, load_inventory
import linux_lab
from storage import STATE, now, put, records, save_backup

REJECTED = re.compile(
    r"(?im)^\s*(?:%\s*(?:(?!SYS-|LINK-|LINEPROTO-).+)|error:|command rejected|"
    r"invalid command|failed\b|cannot\b)"
)
SENSITIVE = re.compile(
    r"(?im)^(\s*(?:username\s+\S+|enable|(?:ip\s+)?tacacs(?:-server)?(?:\s+\S+)?|"
    r"radius(?:-server)?(?:\s+\S+)?|neighbor\s+\S+)\b).*?\b(?:secret|password|key)\b.*$"
    r"|^(\s*(?:password|secret|key|key-string|snmp-server community|snmp-server user|"
    r"crypto isakmp key|ip ospf authentication-key|ip ospf message-digest-key)\b).*$"
)
KNOWN_HOSTS = PROFILE / "known_hosts"


class SetupRequired(ValueError):
    pass


class Settings(BaseModel):
    model_config = ConfigDict(extra="forbid")
    workers: int = Field(default=3, ge=2, le=5)
    timeout: int = Field(default=8, ge=3, le=30)
    refresh: int = Field(default=1200, ge=750, le=10000)


def settings():
    saved = records("settings", "local")
    return Settings.model_validate(saved[0]["values"]) if saved else Settings()


def redact(output, secrets=()):
    output = SENSITIVE.sub(lambda match: (match[1] or match[2]) + " [redacted]", output)
    for secret in sorted(set(secrets), key=len, reverse=True):
        if secret and secret != "REPLACE_ME":
            output = output.replace(secret, "[redacted]")
    return output


def command_ok(output):
    if REJECTED.search(output):
        raise ValueError("IOS rejected the command")
    return output


def identity(device):
    values = (device.name, device.role, device.device_type, str(device.host), device.port,
              device.username, device.management_interface, device.management_vlan, tuple(device.lab_interfaces))
    return sha256(repr(values).encode()).hexdigest()


@contextmanager
def connect(device, timeout):
    password, secret = device.password.get_secret_value(), device.secret.get_secret_value()
    if not password or not secret or {password, secret} & {"REPLACE_ME"}:
        raise SetupRequired("Configure the local inventory credentials first")
    if not KNOWN_HOSTS.is_file():
        raise SetupRequired("Pin the device's verified SSH host key in known_hosts first")
    lock = FileLock(STATE / f"{device.host}-{device.port}.lock", timeout=60)
    with lock:
        session = ConnectHandler(
            device_type=device.device_type, host=str(device.host), port=device.port,
            username=device.username, password=password, secret=secret,
            conn_timeout=timeout, auth_timeout=timeout, banner_timeout=timeout,
            ssh_strict=True, alt_host_keys=True, alt_key_file=str(KNOWN_HOSTS),
            session_timeout=30,
        )
        try:
            if device.device_type == "linux":
                yield session
                return
            session.enable()
            if not session.check_enable_mode():
                raise ValueError("IOS enable mode could not be established")
            yield session
        finally:
            session.disconnect()


def show(session, command):
    return command_ok(session.send_command(command, read_timeout=25))


def vlan_table(session, vlan):
    output = session.send_command(f"show vlan id {vlan}", read_timeout=25)
    if re.search(r"(?i)(?:VLAN\s+(?:id\s+)?\d+\s+not found|VLAN does not exist)", output):
        return None, output
    command_ok(output)
    for line in output.splitlines():
        match = re.match(rf"^\s*{vlan}\s+(\S+)\s+(\S+)\s*(.*)$", line)
        if match:
            return match.groups(), output
    raise ValueError("IOS VLAN output could not be verified")


def current_config(session):
    output = show(session, "show running-config")
    if not re.search(r"(?m)^hostname \S+", output) or not re.search(r"(?m)^end\s*$", output):
        raise ValueError("IOS did not return a complete running configuration")
    return output


def digest(config):
    stable = [line.strip("\r") for line in config.splitlines()
              if line.strip() and not line.startswith(("!", "Building configuration", "Current configuration"))]
    return sha256("\n".join(stable).encode()).hexdigest()


def device_secrets(device, change=None):
    values = [device.password.get_secret_value(), device.secret.get_secret_value()]
    if change and change.credential:
        values.append(change.credential.get_secret_value())
    return values


def validate_role(device, version):
    has_switch = bool(re.search(r"(?i)(?:IOSv[- _]?L2|VIOS[- _]?L2|vios_l2)", version))
    has_router = bool(re.search(r"(?i)(?:IOSv|VIOS-ADVENTERPRISEK9)", version))
    if (device.role == "switch" and not has_switch) or (
        device.role == "router" and (has_switch or not has_router)
    ):
        raise ValueError("IOS platform output did not match the inventory role")


def validate_vlan(change, row):
    if change.operation == "create-vlan" and row:
        raise ValueError("This VLAN already exists")
    if change.operation != "create-vlan" and not row:
        raise ValueError("This VLAN does not exist")
    if change.operation == "delete-vlan" and row and row[2].strip():
        raise ValueError("IOS reports ports assigned to this VLAN")


def worker(device, action, resource=None, change=None, confirmed=None, job_id=None):
    started = perf_counter()
    result = {
        "device": device.name, "timestamp": now(), "status": "failed", "execution": "pending",
        "verification": "pending", "save": "pending", "persistence": "pending", "timings": {},
    }
    secrets = device_secrets(device, change)
    stage = "connection"
    attempted = True
    try:
        with connect(device, settings().timeout) as session:
            if device.device_type == "linux":
                result["timings"]["connection_ms"] = round((perf_counter() - started) * 1000)
                stage = "execution"
                linux_lab.operate(session, device, action, resource, change, confirmed, job_id, result, identity(device))
            else:
                version = show(session, "show version")
                validate_role(device, version)
                result["timings"]["connection_ms"] = round((perf_counter() - started) * 1000)
                stage = "execution"
                if action == "test":
                    result["output"] = redact(version, secrets)
                    result["version"] = next((line.strip() for line in version.splitlines() if "Version " in line), "")
                elif action == "read":
                    roles, command = READS[resource]
                    if device.role not in roles:
                        raise ValueError("Read operation is unavailable for this device")
                    result["output"] = redact(show(session, command), secrets)
                elif action == "backup":
                    result["backup"] = save_backup(device.name, current_config(session), "manual", job_id)
                else:
                    before = current_config(session)
                    plan = build_plan(device, change, before)
                    if change.vlan:
                        row, previous_output = vlan_table(session, change.vlan)
                        validate_vlan(change, row)
                    else:
                        row, previous_output = None, before
                    snapshot = digest(before + "\n" + repr(row))
                    result["commands"] = [redact(command, secrets) for command in plan.commands]
                    result["before"] = redact(previous_output, secrets)
                    if action == "preview":
                        result["snapshot"] = snapshot
                        result["identity"] = identity(device)
                    else:
                        if confirmed != (identity(device), snapshot):
                            raise ValueError("Device or configuration changed since preview. Preview again.")
                        result["backup"] = save_backup(device.name, before, "pre-change", job_id)
                        mark = perf_counter()
                        result["execution"] = "started"
                        try:
                            output = session.send_config_set(plan.commands, read_timeout=35)
                            result["output"] = redact(output, secrets)
                            command_ok(output)
                        except Exception:
                            try:
                                observed = vlan_table(session, change.vlan)[1] if change.vlan else current_config(session)
                                result["after"] = redact(observed, secrets)
                            except Exception:
                                result["after"] = "The running state could not be read after the error."
                            raise
                        result["execution"] = "passed"
                        result["timings"]["configure_ms"] = round((perf_counter() - mark) * 1000)
                        stage = "verification"
                        mark = perf_counter()
                        if change.vlan:
                            row, after = vlan_table(session, change.vlan)
                            verified = row is None if not plan.present else bool(row and row[0] == change.name)
                        else:
                            after = current_config(session)
                            verified = plan.matches(after)
                        result["after"] = redact(after, secrets)
                        result["timings"]["verify_ms"] = round((perf_counter() - mark) * 1000)
                        if not verified:
                            raise ValueError("Running state does not match the requested change")
                        result["verification"] = "passed"
                        stage = "save"
                        mark = perf_counter()
                        saved = command_ok(session.save_config())
                        if not re.search(r"(?i)\[OK\]|successfully|copy complete", saved):
                            raise ValueError("IOS did not confirm the save")
                        result["save"] = "passed"
                        result["timings"]["save_ms"] = round((perf_counter() - mark) * 1000)
                        stage = "persistence"
                        if plan.persistent:
                            if not plan.matches(show(session, "show startup-config")):
                                raise ValueError("Startup configuration does not match the requested change")
                            result["persistence"] = "passed"
                        else:
                            result["persistence"] = "requires reload verification (VLAN database)"
            result["execution"] = "passed"
            result["status"] = "passed"
    except (NetmikoTimeoutException, NetmikoAuthenticationException, Timeout, OSError, ValueError) as exc:
        attempted = not isinstance(exc, (SetupRequired, Timeout))
        if isinstance(exc, NetmikoTimeoutException):
            detail = "SSH connection timed out"
        elif isinstance(exc, NetmikoAuthenticationException):
            detail = "SSH authentication failed"
        elif isinstance(exc, Timeout):
            detail = "Device is busy"
        elif isinstance(exc, OSError):
            detail = "Network or local storage operation failed"
        else:
            detail = redact(str(exc), secrets)
        if device.device_type == "linux" and result["execution"] == "passed":
            stage = next((k for k in ("verification", "save", "persistence") if result[k] != "passed"), stage)
        fail(result, stage, detail)
    except Exception as exc:
        fail(result, stage, f"Device operation interrupted ({type(exc).__name__})")
    result["duration_ms"] = round((perf_counter() - started) * 1000)
    if "connection_ms" in result["timings"] or stage == "connection" and attempted:
        previous = records("connectivity", device.name)
        put("connectivity", device.name, {
            "reachable": "connection_ms" in result["timings"],
            "verified": True,
            "checked_at": now(),
            "version": result.get("version") or (previous[0].get("version", "") if previous else ""),
        })
    return result


def fail(result, stage, detail):
    may_have_changed = result["execution"] in {"started", "passed"}
    result["status"] = "partial" if may_have_changed else "failed"
    result["error"] = detail
    result[stage if stage != "connection" else "execution"] = "failed"
    if may_have_changed and stage in {"execution", "verification"}:
        result["recovery"] = "Inspect the running configuration against the pre-change backup before saving."


def targets(names, roles=None):
    inventory = load_inventory()
    if names == ["all"]:
        names = [d.name for d in inventory.values() if not roles or d.role in roles]
    if not names or len(set(names)) != len(names) or any(name not in inventory for name in names):
        raise ValueError("Select distinct inventory devices")
    if roles and any(inventory[name].role not in roles for name in names):
        raise ValueError("Selected devices do not all support this operation")
    return [inventory[name] for name in names]


GLOBAL_DEVICE_POOL = ThreadPoolExecutor(max_workers=5, thread_name_prefix="device")


def batch(devices, action, job_id=None, resource=None, change=None, confirmed=None):
    changes = change.for_devices(devices) if change else {}
    job_id = job_id or uuid4().hex
    description = change.operation if change else resource or action
    stamp = perf_counter()
    results = {}
    if action != "preview":
        put("job", job_id, {"status": "running", "total": len(devices), "results": {}, "operation": description})
    waiting = iter(devices)

    def submit(device):
        proof = confirmed.get(device.name) if confirmed else None
        return GLOBAL_DEVICE_POOL.submit(worker, device, action, resource, changes.get(device.name), proof, job_id)

    inflight = {submit(device) for device in [next(waiting, None) for _ in range(settings().workers)] if device}
    while inflight:
        completed = next(as_completed(inflight))
        inflight.remove(completed)
        result = completed.result()
        results[result["device"]] = result
        if action != "preview":
            put("job", job_id, {"status": "running", "total": len(devices), "results": results, "operation": description})
        following = next(waiting, None)
        if following:
            inflight.add(submit(following))
    passed = sum(item["status"] == "passed" for item in results.values())
    status = "passed" if passed == len(results) else "partial" if passed or any(
        item["status"] == "partial" for item in results.values()
    ) else "failed"
    report = {"id": job_id, "status": status, "operation": description, "total": len(devices), "results": results,
              "duration_ms": round((perf_counter() - stamp) * 1000)}
    if action != "preview":
        put("job", job_id, report)
    return report


def proofs(report):
    return {name: (item["identity"], item["snapshot"]) for name, item in report["results"].items()
            if item["status"] == "passed"}

"""Read-only preflight for the fixed lab and validated local inventory."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import socket

from paramiko import HostKeys

from inventory import load_inventory


def responds(endpoint):
    try:
        with socket.create_connection(endpoint, timeout=1.5):
            return True
    except OSError:
        return False


def inspect_lab(path):
    devices = list(load_inventory().values())
    keys = HostKeys()
    try:
        keys.load(str(path))
    except FileNotFoundError:
        pass
    except Exception:
        # Paramiko may have loaded only some lines before a parse failure.
        keys = None
    linux = all(d.device_type == "linux" for d in devices)
    endpoints = ([] if linux else [("192.168.56.10", 443)]) + [(str(d.host), d.port) for d in devices]
    with ThreadPoolExecutor(max_workers=5) as pool:
        answers = list(pool.map(responds, endpoints))
        eve = False if linux else answers.pop(0)
    rows = []
    for device, answered in zip(devices, answers):
        host = str(device.host) if device.port == 22 else f"[{device.host}]:{device.port}"
        try:
            pinned = bool(keys.lookup(host)) if keys is not None else None
        except ValueError:
            pinned = None
        rows.append(dict(name=device.name, answered=answered, pinned=pinned,
                         configured=all(x.get_secret_value() not in ("", "REPLACE_ME")
                                        for x in (device.password, device.secret))))
    return dict(checked=datetime.now(timezone.utc).isoformat(), eve=eve, devices=rows)

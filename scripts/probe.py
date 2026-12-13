from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import socket
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from inventory import load_inventory, LINUX


def check(target):
    name, host, port = target
    try:
        with socket.create_connection((host, port), timeout=1.5):
            return f"{name} {host}:{port} TCP answered"
    except OSError:
        return f"{name} {host}:{port} TCP unavailable"


try:
    checks = [] if LINUX else [("EVE-NG", "192.168.56.10", 443)]
    checks.extend((device.name, str(device.host), device.port) for device in load_inventory().values())
    with ThreadPoolExecutor(max_workers=5) as pool:
        for line in pool.map(check, checks):
            print(line)
except ValueError as error:
    print(error)

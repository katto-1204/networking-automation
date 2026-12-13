"""Read-only Netmiko snapshots, separate from the operation log."""
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from threading import Lock
from time import monotonic
from engine import connect, settings, targets
from linux_lab import query
from storage import now

_history = {}
_guard = Lock()
_last = 0
_cached = None


def sample(device):
    try:
        with connect(device, settings().timeout) as session:
            if query(session, "version")["node"] != device.name:
                raise ValueError("Incorrect node")
            data = query(session, "monitor")
        stats = data.pop("stats")
        samples = _history.setdefault(device.name, deque(maxlen=24))
        cpu = None
        if samples:
            elapsed = stats["clock"] - samples[-1]["clock"]
            delta = stats["usec"] - samples[-1]["usec"]
            if elapsed > 0 and delta >= 0:
                cpu = round(delta / (elapsed * 10000), 2)
        samples.append(dict(stats, cpu=cpu, checked=now()))
        return dict(name=device.name, **data, samples=list(samples))
    except Exception as exc:
        return dict(name=device.name, error=type(exc).__name__, samples=[])


def snapshot():
    global _cached, _last
    with _guard:
        if _cached and monotonic() - _last < 2:
            return _cached
        with ThreadPoolExecutor(max_workers=3) as pool:
            rows = list(pool.map(sample, targets(["all"])))
        _cached = dict(checked=now(), devices=rows)
        _last = monotonic()
        return _cached

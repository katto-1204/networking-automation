"""FRRouting management for the dedicated two-router lab."""
import ipaddress
import json
from pathlib import Path
import re
import subprocess
import time

NAME = Path("/data/name").read_text().strip()
RID = "10.255.0." + NAME[-1]
SAVED = Path("/data/frr.conf")


def cli(*commands):
    args = ["vtysh"]
    for cmd in commands:
        args.extend(["-c", cmd])
    return subprocess.check_output(args, text=True, stderr=subprocess.STDOUT, timeout=8).strip()


def start():
    subprocess.run(["ip", "address", "replace", RID + "/32", "dev", "lo"], check=True)
    config = Path("/etc/frr/frr.conf")
    config.write_text(SAVED.read_text() if SAVED.exists() else f"""hostname {NAME}
service integrated-vtysh-config
interface eth1
 ip ospf network point-to-point
 ip ospf hello-interval 2
 ip ospf dead-interval 8
exit
router ospf
 ospf router-id {RID}
 passive-interface default
 no passive-interface eth1
 network 10.0.12.0/30 area 0
 network {RID}/32 area 0
exit
""")
    subprocess.run(["chown", "frr:frr", str(config)], check=True)
    subprocess.run(["/usr/lib/frr/frrinit.sh", "start"], check=True)
    for _ in range(30):
        try:
            if "router ospf" in cli("show running-config"):
                return
        except subprocess.CalledProcessError:
            pass
        time.sleep(.5)
    raise ValueError("FRR did not load OSPF")


def persist():
    response = cli("write memory")
    if "error" in response.lower() or "failed" in response.lower():
        raise ValueError(response)
    config = Path("/etc/frr/frr.conf").read_text()
    if "router ospf" not in config:
        raise ValueError("OSPF startup configuration missing")
    temp = SAVED.with_suffix(".tmp")
    temp.write_text(config)
    temp.replace(SAVED)


def ospf():
    return dict(neighbors=json.loads(cli("show ip ospf neighbor json")),
                routes=json.loads(cli("show ip route ospf json")))


def plan(c):
    running = cli("show running-config")
    if c["operation"] == "update-ospf-cost":
        cost = int(c["cost"])
        if c["interface"] != "eth1" or not 1 <= cost <= 65535:
            raise ValueError("Set cost on eth1 only")
        return ["interface eth1", f"ip ospf cost {cost}"]
    prefix = ipaddress.ip_network(c["prefix"])
    area = int(c["area"])
    if not prefix.subnet_of(ipaddress.ip_network("10.10.0.0/16")) or c["process"] != 1 or area != 0:
        raise ValueError("Use the lab instance 1, area 0, and a 10.10.0.0/16 subnet")
    if c["operation"] == "create-ospf-network":
        if f"network {prefix} area " in running:
            raise ValueError("OSPF network already configured")
        local = json.loads(subprocess.check_output(["ip","-j","-4","addr"]))
        if not any(ipaddress.ip_address(a["local"]) in prefix for i in local for a in i["addr_info"]):
            raise ValueError("Create a matching local loopback first")
        return ["router ospf", f"network {prefix} area 0"]
    if not re.search(rf"network {re.escape(str(prefix))} area (0|0\.0\.0\.0)\s", running+"\n"):
        raise ValueError("OSPF network missing")
    return ["router ospf", f"no network {prefix} area 0"]


def stats():
    group = Path("/sys/fs/cgroup")
    cpu = dict(line.split() for line in (group/"cpu.stat").read_text().splitlines())
    limit = (group/"memory.max").read_text().strip()
    return dict(usec=int(cpu["usage_usec"]), clock=time.monotonic(), memory=int((group/"memory.current").read_text()),
                limit=int(limit) if limit.isdigit() else None)

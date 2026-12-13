#!/bin/bash
set -euo pipefail
[ "$(id -u)" = 0 ]
umask 077
src="$(cd "$(dirname "$0")" && pwd)"
state="$src/../.state/containerlab"
lab=/var/lib/netops-containerlab
mkdir -p "$lab" "$state"
cd "$lab"
systemctl start docker
cp "$src/network.clab.yml" .
mkdir -p image
cp "$src"/{Dockerfile,node.py,routing.py,boot.sh} image/
docker build -t netops-lab:1 image
for node in R1 R2 SW1; do
    mkdir -p "data/$node"
    echo "$node" > "data/$node/name"
    if [ ! -s "data/$node/login" ]; then
        echo "netadmin:$(openssl rand -hex 24)" > "data/$node/login"
    fi
done
if ! docker inspect clab-netops-R1 >/dev/null 2>&1; then
    containerlab deploy -t network.clab.yml
else
    docker start clab-netops-R1 clab-netops-R2 clab-netops-SW1
    bash "$src/links.sh"
fi
python3 - "$state" <<'PY'
from pathlib import Path
import sys, json, subprocess, time
out = Path(sys.argv[1])
rows, keys = [], []
for n, node in enumerate(["R1","R2","SW1"], 21):
    folder = Path("data") / node
    name = "clab-netops-" + node
    for _ in range(30):
        result = subprocess.run(["docker","exec", name, "cat", "/proc/1/comm"], capture_output=True, text=True)
        if result.stdout.strip() == "sshd":
            break
        time.sleep(1)
    else:
        raise SystemExit("SSH failed to start on " + node)
    port = 2200 + n
    public = (folder / "host.pub").read_text().split()
    keys.append(f"[127.0.0.1]:{port} {public[0]} {public[1]}\n")
    password = (folder / "login").read_text().strip().split(":")[1]
    rows.append(dict(name=node, role="switch" if node=="SW1" else "router", device_type="linux",
        host="127.0.0.1", port=port, username="netadmin", password=password, secret=password,
        management_interface="eth0", management_vlan=100, lab_interfaces=["eth1","eth2"]))
(out/"known_hosts").write_text("".join(keys))
(out/"devices.yaml").write_text(json.dumps(dict(devices=rows),indent=2))
PY
docker exec clab-netops-R1 ping -c 2 -W 2 10.0.12.2
docker exec clab-netops-R1 ping -c 2 -W 2 10.0.23.2
echo "Containerlab data links passed."

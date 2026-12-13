#!/bin/bash
set -eu
systemctl start docker
for node in clab-netops-R1 clab-netops-R2 clab-netops-SW1; do
    if [ "$(docker inspect --format '{{.State.Running}}' "$node")" != true ]; then
        docker start "$node"
    fi
done
bash "$(dirname "$0")/links.sh"
for node in clab-netops-R1 clab-netops-R2 clab-netops-SW1; do
    for i in {1..30}; do
        if docker exec "$node" grep -q sshd /proc/1/comm; then break; fi
        sleep 1
    done
    docker exec "$node" grep -q sshd /proc/1/comm
done

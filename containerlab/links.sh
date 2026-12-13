#!/bin/bash
set -eu
link() {
    if ! docker exec "clab-netops-$1" ip link show "$2" >/dev/null 2>&1; then
        containerlab tools veth create -a "clab-netops-$1:$2" -b "clab-netops-$3:$4"
    fi
}
link R1 eth1 R2 eth1
link R1 eth2 SW1 eth1
link R2 eth2 SW1 eth2

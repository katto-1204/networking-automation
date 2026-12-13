#!/bin/bash
set -eu
umask 077
mkdir -p /run/sshd
[ -f /data/host ] || ssh-keygen -q -t ed25519 -N '' -f /data/host
chpasswd < /data/login
until [ -e /sys/class/net/eth1 ] && [ -e /sys/class/net/eth2 ]; do sleep 1; done
python3 -I /opt/node.py init
exec /usr/sbin/sshd -D -e -f /dev/null -h /data/host -o PermitRootLogin=no -o AllowUsers=netadmin -o DisableForwarding=yes -o PermitUserRC=no -o 'ForceCommand=sudo -n /usr/bin/python3 -I /opt/node.py'

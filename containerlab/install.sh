#!/bin/bash
set -euo pipefail
[ "$(id -u)" = 0 ]
cache="$(dirname "$(realpath "$0")")/../../../work"
cd "$(mktemp -d)"
export DEBIAN_FRONTEND=noninteractive
if ! command -v docker >/dev/null; then
  apt-get update -qq
  apt-get install -y --no-install-recommends docker.io
fi
systemctl start docker
docker info --format '{{.ServerVersion}}'
if ! command -v containerlab >/dev/null; then
  release=https://github.com/srl-labs/containerlab/releases/download/v0.83.0
  pkg=containerlab_0.83.0_linux_amd64.deb
  if [ -f "$cache/$pkg" ]; then cp "$cache/$pkg" .; else curl -fsSLO --retry 3 "$release/$pkg"; fi
  echo "679bce04e29f9f96784b6415d04675bb57ab52ffac3a63277f6157ee3635b998  $pkg" | sha256sum -c -
  apt-get install -y --no-install-recommends "./$pkg"
fi
containerlab version

# Automated Network Management

A local web console and Python CLI that automates a three-node **Containerlab + FRRouting** network over encrypted **SSH (Netmiko)** — with mandatory command previews, pre-change backups, live verification, and 5-second telemetry. No VirtualBox, EVE-NG, or proprietary Cisco images required.

![Automated Network Management Demo](docs/demo-snapshot.gif)

---

## How It Works

```text
Browser (React + Vite, 127.0.0.1)
   │  Operator Key (.api-token)
   ▼
FastAPI Backend + SQLite + Per-Device Locks (Windows · Python 3.12)
   │  Netmiko over SSH (127.0.0.1:2221–2223 · pinned known_hosts)
   ▼
Containerlab 0.83.0 + Docker (WSL2 Ubuntu)
   ├── R1  (FRRouting 8.4.4 · OSPF Area 0 · RID 10.255.0.1/32)
   ├── R2  (FRRouting 8.4.4 · OSPF Area 0 · RID 10.255.0.2/32)
   └── SW1 (VLAN-aware Linux Bridge br0)
```

* **Safe by default:** Every write operation requires selecting target devices, previewing the exact commands, and confirming once. Each container runs a restricted Python CLI — no raw shell commands from web forms can execute.
* **Beginner-friendly UI:** The sidebar groups all 13 pages into four sections (*Monitor & Map*, *Network Inventory*, *Changes & Backups*, *Audit & System*) with plain-English page subtitles and an automatic onboarding tutorial on unlock.

---

## Lab Topology & Addressing

| Node | Role | Management / Local SSH | Data Interfaces |
| --- | --- | --- | --- |
| **R1** | FRRouting 8.4.4 Router | `172.31.56.21` / `127.0.0.1:2221` | `lo: 10.255.0.1/32`, `eth1: 10.0.12.1/30`, `eth2: 10.0.23.1/24` |
| **R2** | FRRouting 8.4.4 Router | `172.31.56.22` / `127.0.0.1:2222` | `lo: 10.255.0.2/32`, `eth1: 10.0.12.2/30`, `eth2: 10.0.23.2/24` |
| **SW1** | VLAN-Aware Linux Bridge | `172.31.56.23` / `127.0.0.1:2223` | `br0` (`eth1` ↔ R1, `eth2` ↔ R2) |

* **OSPF Baseline:** Process `1`, Area `0`, point-to-point on `eth1` (Hello `2s`, Dead `8s`, neighbor state `Full/-`).
* **Demo Pool:** Temporary interfaces and OSPF advertisements use `10.10.0.0/16` so permanent router IDs and `eth1` stay untouched.

---

## Quick Start (Already Configured PC)

Open **Windows PowerShell** inside this folder and run:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/start.ps1
```

1. Open the printed Frontend URL (typically `http://127.0.0.1:5173/` or `5174/`).
2. Copy your local operator key to the clipboard without displaying it on screen:
   ```powershell
   Set-Clipboard -Value ((Get-Content -Raw .api-token).Trim())
   ```
3. Paste into the browser with `Ctrl+V` and click **Unlock**.
4. When finished, stop the web and API services cleanly:
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/stop.ps1
   ```

---

## Fresh Windows PC Setup

> **Security Note:** Never copy `.api-token`, `.state/`, `devices.yaml`, `known_hosts`, `.venv/`, or `node_modules/` from another computer. Each PC generates its own local secrets and SSH keys automatically.

### 1. Install Windows Prerequisites
* **Python 3.12** (exact 3.12.x required): https://www.python.org/downloads/windows/
* **Node.js (LTS + npm):** https://nodejs.org/en/download
* **WSL2 + Ubuntu** (distro named `Ubuntu` with `systemd=true` in `/etc/wsl.conf`): https://learn.microsoft.com/en-us/windows/wsl/install

*(Docker `docker.io` and Containerlab `v0.83.0` are installed automatically inside Ubuntu in Step 2.)*

### 2. Run Setup, Deploy Lab & Start
In Windows PowerShell inside the project root:

```powershell
# 1. Create .venv, install Python/Node packages, initialize SQLite & generate .api-token
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/setup.ps1

# 2. Install Docker + Containerlab v0.83.0 in Ubuntu, deploy R1/R2/SW1 & generate fresh SSH keys
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/containerlab.ps1 -Install

# 3. Start the dashboard and API
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/start.ps1
```

---

## Core Walkthrough (Three Stages)

1. **CRUD Operations (`Loopback220`):** Select only `R1` and `R2` in **Operations** → Create `Loopback220` (`10.10.22.21/32` & `10.10.22.22/32`) → Preview & Apply → Refresh **Interfaces** → Update description to `Networking 2 demo` → Refresh → Delete `Loopback220` → Refresh.
2. **Dynamic OSPF Routing:** Select only `R1` → Create `Loopback221` (`10.10.22.31/32`) → Advertise in OSPF Process `1`, Area `0` → Confirm `R2` learns the `/32` route → Delete the OSPF statement first → Confirm `R2` drops the route → Delete `Loopback221`.
3. **Live Monitoring:** Open **Live monitoring** → wait ~10 seconds for two CPU samples → inspect CPU/memory graphs for `R1`, `R2`, and `SW1`, `Full/-` OSPF neighbors, and separate Admin vs. Carrier interface states.

### Useful CLI Commands

```powershell
.\.venv\Scripts\python.exe main.py devices list
.\.venv\Scripts\python.exe main.py devices test --all
.\.venv\Scripts\python.exe main.py read interfaces --devices R1 R2
.\.venv\Scripts\python.exe main.py read ospf --devices R1 R2
```

---

## Documentation & Honest Scope

* [ASD-STE100 Defense & Setup Guide (DOCX)](docs/Defense-and-Setup-Guide-STE100.docx)
* [Containerlab Defense Guide](docs/DEFENSE.md)
* [Technical Report](docs/technical-report.md)
* [Measured Live Evidence](docs/live-evidence.md)
* [Containerlab Deployment Guide](docs/containerlab.md)
* [Lab Topology YAML](containerlab/network.clab.yml) & [Topology SVG](containerlab/topology.svg)

> **Persistence Transparency:** After every configuration change, the system saves FRR config (`write memory`) and Linux state JSON, then verifies the saved files via automated readback. A full controlled container or PC reboot test with a temporary change still active has not yet been formally tested.

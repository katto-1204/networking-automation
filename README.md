# Automated Network Management

Current route · [Containerlab with Netmiko](docs/containerlab.md). Linux device profile prepared. Deployment and live verification pending. The Cisco setup below remains available as a separate profile.

Networking 2 project for a host-only Cisco lab in EVE-NG. The Python CLI and local web console use the same Netmiko automation engine. Inventory lives in an external YAML file. SQLite stores job metadata, connectivity history, settings, and backup indexes. IOS supplies the network state.

[Project status, instructor message and next-session prompt](docs/HANDOFF.md)

## Run locally

Run the setup and startup scripts from the repository root in Windows PowerShell.

    powershell -NoProfile -ExecutionPolicy Bypass -File scripts/setup.ps1
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts/start.ps1

The script prints the console, API, and OpenAPI URLs. Enter the operator key from the local .api-token file to unlock the console. The execution policy flag applies only to that PowerShell process. Use scripts/stop.ps1 to stop this project's processes.

Start the interactive CLI or use individual commands against your selected devices.

    .\.venv\Scripts\python.exe main.py
    .\.venv\Scripts\python.exe main.py devices list
    .\.venv\Scripts\python.exe main.py devices test --all
    .\.venv\Scripts\python.exe main.py read interfaces --devices R1 R2

Fresh installs copy devices.example.yaml to the ignored devices.yaml. Configure matching Cisco credentials and pin each verified SSH key in known_hosts before connecting. See [installation](docs/installation.md) and [network configuration](docs/network-configuration.md).

## Submission materials

- [Environment readiness](docs/environment-readiness.md)
- [Architecture and constraints](docs/architecture.md)
- [Technical report](docs/technical-report.md)
- [Test results](docs/test-results.md)
- [Ten-minute demonstration guide](docs/demonstration-guide.md)
- [Usage](docs/user-guide.md) and [troubleshooting](docs/troubleshooting.md)
- [Upgraded frontend guide](docs/frontend-upgrade.md)
- [Planned topology SVG](eve-ng/topology.svg), [PNG](eve-ng/topology.png), and [candidate UNL](eve-ng/topology.candidate.unl)

The candidate UNL describes the planned lab. Import, boot, and export it from EVE-NG to satisfy the working lab deliverable. The project records live integration as blocked until the three Cisco devices can boot and accept SSH.

# Containerlab with Netmiko

The student confirmed that the instructor permits Containerlab. The proposed network uses native Linux namespaces, two forwarding routers and one VLAN-aware Linux bridge. It does not emulate Cisco IOS. Confirm the instructor accepts Linux nodes if vendor-specific grading applies.

## Deployment

The target is Windows with Ubuntu on WSL2. The normal Windows services, CLI and operator key remain unchanged. Install the application dependencies with scripts/setup.ps1 on a fresh checkout. Review the topology and scripts before using Ubuntu root. The installation installs Ubuntu docker.io when absent, starts Docker, verifies the pinned Containerlab Debian package and builds a Debian-based image. Containerlab creates privileged lab containers. Use this on a dedicated local development system only.

Run in PowerShell from the repository after approving Ubuntu administration. Close any active jobs first.

    powershell -NoProfile -ExecutionPolicy Bypass -File scripts/containerlab.ps1 -Install
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts/stop.ps1
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts/start.ps1

Use the first command without -Install for subsequent lab starts. If installation or deployment fails, inspect the error before continuing. The script activates the Linux profile only after evaluating the data links and TCP forwarding. Verify SSH separately. Existing containers retain their original image when started again.

| Node | Management IP | Local SSH | Data links |
| --- | --- | --- | --- |
| R1 | 172.31.56.21 | 127.0.0.1 port 2221 | eth1 to R2, eth2 to SW1 |
| R2 | 172.31.56.22 | 127.0.0.1 port 2222 | eth1 to R1, eth2 to SW1 |
| SW1 | 172.31.56.23 | 127.0.0.1 port 2223 | eth1 and eth2 on br0 |

The routers use 10.0.12.1 and .2 on the direct /30 and 10.0.23.1 and .2 on the switched /24. Only management ports are published on Windows loopback through WSL. Use Overview → Check lab setup, then Test connections. The local lab console reports the selected platform. If it still says Cisco IOS, verify deployment completed and restart both project services.

The installer obtains public host keys directly from local node storage. Never share .state, the API token, or /var/lib/netops-containerlab/data. On Windows the Linux inventory, known hosts, backups and history are isolated under .state/containerlab. Remove only the activation marker .state/containerlab.active with the services stopped to return to the original Cisco profile. The original devices.yaml is preserved.

## Validation and demonstration

Use the dedicated lab only. Check that Loopback892, VLAN 892 and 10.10.89.128/28 are unused. The opt-in tests create and delete resources. Check partial errors manually before repeating.

    .\.venv\Scripts\python.exe main.py devices test --all
    .\.venv\Scripts\python.exe -m pytest tests/test_linux_live.py --live -q
    wsl.exe -d Ubuntu -u root -- containerlab inspect -t /var/lib/netops-containerlab/network.clab.yml

In the app, preview and confirm Loopback220 on R1 and R2 with 10.10.22.21/32 and 10.10.22.22/32. Refresh Interfaces and read routing state. Update both descriptions, then delete the two dummy interfaces. On SW1 create VLAN 30, rename it and remove it. Review pre-change backups and the actual kernel state after each step. Compare the Linux startup JSON with the observed state. Readback of saved state alone does not prove restart persistence. A reload requires explicit permission. Save the topology YAML, test records, screenshots and demonstration evidence without credentials.

The SSH endpoint is a restricted Python CLI over OpenSSH using Netmiko's Linux driver. It executes validated iproute2 and bridge commands inside the containers. It provides loopback, static route, VLAN, description, address and loopback state changes. FRRouting handles OSPF on R1 and R2. Use process 1 and area 0. Advertisements are limited to the lab pool and cost changes to eth1. IOS user administration remains Cisco-only. The network definition is [network.clab.yml](../containerlab/network.clab.yml). See [Containerlab on Windows](https://containerlab.dev/windows/) and [Linux node support](https://containerlab.dev/manual/kinds/linux/).

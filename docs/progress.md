# Progress log

## Current release · Containerlab and FRRouting

The student reported approval of the Containerlab alternative. Use [the live evidence](live-evidence.md), [technical report](technical-report.md) and [defense guide](DEFENSE.md) for this deployment. Earlier Cisco and EVE-NG results below are historical.

Docker and Containerlab 0.83.0 run in Ubuntu WSL2. The final Python run used the project temp directory and pytest --live. It passed 30 checks in 56.04 seconds, including all five Linux integration cases. Five Cisco-only tests were skipped. The independent Netmiko CLI check passed all three devices in 1,266 ms. The live Edge monitoring case passed, including two Full neighbors, refreshed counters, device filtering and narrow-screen layout. The opt-in Edge job case passed in 42.8 seconds. It created, updated and removed Loopback894 on both routers and checked saved state. Both Edge tests were run separately. A controlled reboot with a pending test change remains unverified.

## Earlier profile notes


13 December 2026, Singapore time

| Phase | Status | Evidence and decision |
| --- | --- | --- |
| 0. Inspect environment | PASS | Inspected the rubric, Windows, disks, virtualization, installed software, and accessible file candidates. |
| 1. Storage, RAM, virtualization | BLOCKED | About 10.10 GiB free on C:, no partition on TEAM, limited free memory, and nested AMD-V unavailable to VirtualBox. |
| 2. Locate authorized components | BLOCKED | Windows client bundle is present. VM media and Cisco files authorized for EVE-NG remain outstanding. Project dependencies installed. |
| 3–6. EVE-NG, images, topology, SSH | BLOCKED | No EVE-NG guest registered or reachable. Prepared XML candidate, topology diagrams, inventory, and IOS baseline templates. |
| 7–12. Application | PASS | Python 3.12 environment, modular CLI and API, React console, protected inventory, and pinned packages built. |
| 13–15. Application verification | PASS | Local checks and independent job tests completed. |
| 13–15. Live integration and timing | BLOCKED | Hardware and image access are pending. |
| 16. Source and documentation | PASS | Source, topology plan, test evidence, technical report, and demonstration guide available. |
| 16. Working EVE export and live demonstration | BLOCKED | Requires the three-node lab. |

## Command record

- Checked the supplied PDF with pdftoppm and read each rendered page. Read the request separately from the PDF.
- Used Get-CimInstance for operating system, hypervisor, firmware, optional features, and Win32_DeviceGuard. Used Get-Disk, Get-Partition, Get-Volume, Get-BitLockerVolume, Get-NetIPAddress, Get-NetTCPConnection, and Get-Process to check hardware and host state.
- Ran VBoxManage --version, list vms, list runningvms, list hostinfo, list hostonlyifs, list dhcpservers, and showvminfo for the inaccessible VM. Sandbox checks initially returned E_ACCESSDENIED. Read-only host checks worked outside the sandbox. The inaccessible VM's individual query remained denied.
- Ran rg --files against accessible C: with targeted ISO, OVA, WinSCP, QCOW2, refplat and UNL patterns. Checked Downloads with Get-ChildItem, Get-FileHash, and Get-AuthenticodeSignature. The Windows client bundle was unsigned and its SHA-256 was 111EEE7A4F892F7710E62A8124B528344B39AA864302C0A44C28D072A8FD8166. No publisher hash for this specific file was established.
- Ran py -0p, uv python list --only-installed, the discovered Python 3.12 executable with --version and -m pip --version, node --version, npm.cmd --version, git --version, wsl -l -v, and ssh -V. An initial workspace-local uv Python installation access attempt failed on sandbox DNS. The existing 3.12 executable worked when invoked directly.
- Initialized local Git with git init -b main. Used uv venv, uv pip compile, uv pip sync, and uv pip check, then exercised setup.ps1 and its standard Python and npm dependency workflow. Ran npm.cmd install --no-audit --no-fund to create the initial lock file.
- Ran Python compileall, import checks, scripts/bootstrap.py, scripts/probe.py, main.py devices list, main.py --help, and pytest. Validated the XML candidate with ElementTree. Rendered the PNG from the SVG in Edge.
- Ran npm.cmd run lint, npm.cmd run build, and npm.cmd test. Exercised PowerShell start and stop scripts and verified service URLs. See test-results.md for release evidence.

## Resume

Resolve storage and nested virtualization on the current host with the required approvals, or use a lecturer-approved VirtualBox host that already meets the requirements. Acquire the approved CE installer and EVE-NG-authorized IOSv and IOSvL2 images. Then import, boot, validate SSH, run the opt-in live tests, export the working lab, and rehearse the demonstration.

## Frontend redesign

- Recorded the baseline with scripts/test.ps1 -Browser. The existing suite passed 19 backend checks and two Edge checks. Five live Cisco cases were skipped.
- Ran scripts/probe.py against the planned EVE-NG and Cisco management endpoints. EVE-NG at .10 and the three device SSH ports at .21 through .23 were unavailable.
- Installed the Geist and Geist Mono fonts and Sonner in the frontend. Rebuilt the navigation, inventory, topology, operation workspaces, automation builder, and help. The FastAPI and Netmiko behavior and Python CLI were retained.
- Used the existing CRUD API for all submitted jobs. Workflow mutation steps request the existing preview token and await explicit confirmation. Browser storage holds topology positions, workflows, and tutorial preferences.
- Browser verification identified a notification element occupying a grid cell. Moved notifications outside the shell, then reran the layout and interaction checks.

## Latest lab check, 13 December 2026

Overview → Check lab setup checks the planned EVE management port and each inventory SSH port without logging in. It checks each host entry in known_hosts separately. A listed key still needs identity verification during SSH login. After the ports respond and the verified keys are installed, use Test connections.

BLOCKED. No VirtualBox guest was running. VirtualBox reported no nested hardware virtualization and 2,338 MiB of available RAM. C: had about 35 GiB free. The TEAM disk still had zero partitions. The accessible C: filename search found the EVE-NG Windows Client Pack and candidate lab. The student confirmed no known Cisco image access. No authorized IOSv or IOSvL2 disk is confirmed. A later Community ISO download was initiated. Check the local download status and checksum before use. See [handoff](HANDOFF.md) for platform approval and licensing requirements. All four planned ports were unavailable. No key entries were found for R1, R2 or SW1. No disk, boot or host security changes were made.

Resume with the authorized image locations and a host that meets the lab requirements. Follow installation.md and the live test gate in test-results.md. Retain the actual exported UNL separately from the candidate.

## Containerlab preparation

Instructor approval for Containerlab was reported. The Linux alternative uses Netmiko with a restricted SSH endpoint, kernel IP forwarding, Linux bridge VLANs and persistent per-node JSON. Ubuntu WSL2 exposed CONFIG_BRIDGE, CONFIG_DUMMY, CONFIG_BRIDGE_VLAN_FILTERING and CONFIG_VLAN_8021Q. The verified official Containerlab 0.83.0 binary ran its version command. All three shell scripts passed bash syntax checks. The pinned package digest is recorded in containerlab/install.sh.

Local regression results were 25 Python passes, nine live skips, 12 Edge passes on the existing profile, ESLint and a successful production build. No live Containerlab devices were deployed during these checks. See [the deployment guide](containerlab.md). Remaining steps include privileged setup approval, Docker installation, topology deployment, SSH and kernel state tests, live CRUD and evidence.

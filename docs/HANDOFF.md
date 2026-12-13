# Network Automation project handoff

## Current direction · Containerlab approved

The student confirmed instructor approval for Containerlab. The app now has an alternative Linux profile for two routers and a VLAN-aware bridge switch. See [deployment and demonstration](containerlab.md). Cisco media and EVE-NG are unnecessary for this route. The earlier EVE download stopped at a partial file and is not required. Ubuntu WSL2 is present. The Containerlab 0.83.0 Debian package downloaded and matched its published SHA-256 in work/. The extracted CLI returned its version. Docker installation and the three-node deployment still require privileged setup. No live Linux network result is claimed.

### Prompt to continue

Continue in outputs/network-automation. Read docs/containerlab.md first. The instructor approved Containerlab. Preserve the original Cisco profile. Confirm the student's explicit Ubuntu root install permission before running scripts/containerlab.ps1 -Install. Use the three-node Linux profile, real Netmiko SSH, isolated credentials and actual Linux kernel state. Inspect the kernel data links, verify SSH and backups, then run the opt-in tests/test_linux_live.py on unused lab resources. Fix deployment and application errors. Confirm running and startup values and capture real UI and CLI evidence. Do not assume grading approval for any vendor-specific deviation beyond Containerlab. Update the technical report, demonstration, handoff and sanitized ZIP. Preserve unrelated WSL data and avoid host boot, disk or security changes. Do not present fixture or unit results as live testing.

## Historical Cisco route only

The older instructions below apply only if the lecturer requires returning to Cisco. Do not repeat the earlier platform approval request for Containerlab.

13 December 2026 · Windows · Networking 2

**The local application works. A live Cisco lab and its demonstration are still required.**

## Your next step

Copy this message to your instructor. No passwords, licenses or disk images need to be sent through chat.

> Hi Professor, I’m preparing the Networking 2 automation project with two routers and a switch. Does the school have a lab I can use with EVE-NG, two Cisco IOSv routers, one IOSvL2 switch, SSH access from my application, console access for checking device identities, and permission to make test changes and export my lab? If I need to build it locally, can you provide the approved EVE-NG appliance and access to IOSv and IOSvL2 images licensed for use in EVE-NG? My PC currently cannot provide nested virtualization in VirtualBox. EVE-NG lists VirtualBox as unsupported and Community 6.2.0-4 as end-of-life. Would you accept a school-hosted lab, a supported hypervisor, or an ISO installation instead of the VirtualBox OVA? Please confirm what evidence you require for grading.

Bring the instructor's reply back to this project. If you get lab access, say which platform the school provides and how it is reached. Enter account details only in the school's login page or local setup tools.

## What works today

The React dashboard and Python CLI share a FastAPI/Netmiko project with YAML inventory, SQLite history, guarded configuration previews, backups, comparisons, verification and save logic. The topology and workflow editors, help, inventory and configuration pages are implemented. The last local run passed 21 Python tests, 12 Edge tests, lint, TypeScript and a production build. Five live tests were skipped. Successful fixture tests do not prove real Cisco operation.

Open [the local console](http://127.0.0.1:5173/) and choose **Overview → Check lab setup**. This checks ports and local settings. **Test connections** performs SSH login. The operator key unlocks the app only. The last checks found no response from the EVE server or devices and no verified host keys. R1, R2 and SW1 are planned inventory entries.

If the page is closed and the app is stopped, open PowerShell in the network-automation folder and run the first line below. Use the URL it prints. The second line copies the operator key. Paste it into the unlock field with Ctrl+V, then clear your clipboard. Never share this key.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start.ps1
Set-Clipboard -Value ((Get-Content -Raw -LiteralPath .\.api-token).Trim())
```

To shut down the local app, run `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\stop.ps1`. On a fresh computer, follow [installation](installation.md) first. The source ZIP excludes local credentials and runtime data.

## Copy this prompt for the next Codex session

```text
Continue my Networking 2 Automated Network Management project. Work in
C:\Users\g11ar\Documents\Codex\2026-12-13\files-mentioned-by-the-user-project\outputs\network-automation
Read README.md, docs/HANDOFF.md, docs/environment-readiness.md, docs/test-results.md, docs/network-configuration.md and docs/demonstration-guide.md. Check the original rubric in Downloads/project guidelines (1).pdf and my instructor's latest reply before changing the required platform.

The app is implemented, with 21 backend and 12 browser tests passing in the last run. Five live tests were skipped. No Cisco images, entitlements or functioning VM have been confirmed. Do not assume I have them. The Windows client pack is separate from the EVE server. The Community ISO download was started. Check ../EVE-download-status.txt, the ISO and its SHA-256 before use. If missing, check ../../work for the partial download and verifier. Do not start duplicate downloads. Community 6.2.0-4 is end-of-life. The ISO workflow needs instructor approval.

The last VirtualBox check showed no running guest, nested hardware virtualization unavailable, about 2.3 GB of available RAM and about 35 GiB of C: space before the download. The TEAM SSD has no partitions. Recheck the host. Preserve WSL2. Do not partition, format, alter boot or security settings, reboot, change hypervisors, buy anything or push remotely without the necessary explicit approvals. Never disclose secrets or download unlicensed Cisco images.

Prioritize an instructor-approved school lab or approved host. Verify permission for two IOSv nodes from one router image and an IOSvL2 switch, console and SSH access, configuration changes and lab export. The planned host-only addresses are Windows 192.168.56.1, EVE .10, R1 .21, R2 .22 and SW1 .23. If the approved lab differs, reconcile its management network with inventory.py, readiness.py, scripts/probe.py, the frontend, CLI and tests before connecting. Keep the authorized scope narrow. Do not overwrite existing school configurations.

Validate eve-ng/topology.candidate.unl against actual templates and ports. Boot all three nodes, configure the approved dedicated lab, compare SSH host keys via the trusted device consoles, and pin only verified keys. Run Overview > Check lab setup, then Test connections and independent CLI checks. Back up actual configurations. Verify reserved resources are free before opt-in live tests. Demonstrate two operations per CRUD category and multi-device execution, verification and startup persistence. Do not reload devices without approval. Record real results, export the working UNL, update topology and technical report, rehearse the ten-minute demo, repeat regression tests and regenerate the sanitized source ZIP. Never count fixtures or the candidate UNL as live evidence. Explain the next action in plain language.
```

## Official references

- [EVE-NG installation media and checksums](https://www.eve-ng.net/index.php/download/) lists Community Edition 6.2.0-4 as end-of-life. The ISO is 3,348,297,728 bytes. Its published SHA-256 is `a1c035135d618ea86975c9e8d03df549889999adbaec9bfaba480a2b11e8f347`.
- [EVE-NG platform limitations](https://www.eve-ng.net/index.php/not-supported-systems-or-hw/) lists VirtualBox as unsupported.
- [Cisco licensing note](https://developer.cisco.com/docs/modeling-labs/cml-installation-guide/) explains why CML reference images require separate rights for use in EVE-NG.

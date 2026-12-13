# Current project and continuation prompt

The approved Containerlab installation uses WSL2 Ubuntu, Docker, FRRouting and Netmiko. The original EVE-NG setup and Cisco profile remain historical alternatives. No Cisco download is needed for the running lab. Use the [startup and defense guide](DEFENSE.md) and [measured evidence](live-evidence.md).

## Paste into another Codex session

Continue the Networking 2 project in outputs/network-automation. Read docs/DEFENSE.md, docs/technical-report.md, docs/live-evidence.md and docs/containerlab.md. The instructor allowed Containerlab. This PC has Docker and Containerlab installed inside WSL Ubuntu. R1 and R2 use FRR and SW1 is a Linux bridge. The running profile is selected by .state/containerlab.active. Do not revert to the earlier Cisco lab or download EVE. Never expose local tokens, credentials or keys.

Check the current app URLs and the three project containers first. If the dashboard is stopped use scripts/start.ps1. If already active, reuse it. Confirm SSH, both OSPF neighbors Full, reciprocal routes and current telemetry. Live Netmiko CRUD, route advertisement and withdrawal, per-change backup, startup readback and browser refresh have been exercised. Existing results are historical evidence, so recheck the current lab before presenting. Never run destructive tests on occupied resources. Obtain explicit permission before reloading devices or changing host security, boot or disks. A controlled reload test remains separate from saved-file readback. Preserve other applications and WSL data. Prepare for the student’s live ten-minute defense using the Containerlab YAML and SVG. Keep the ZIP free of local secrets.

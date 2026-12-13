# User guide

## Current release · Containerlab and FRRouting

The student reported approval of the Containerlab alternative. Use [the live evidence](live-evidence.md), [technical report](technical-report.md) and [defense guide](DEFENSE.md) for this deployment. Earlier Cisco and EVE-NG results below are historical.

Docker and Containerlab 0.83.0 run in Ubuntu WSL2. The final Python run used the project temp directory and pytest --live. It passed 30 checks in 56.04 seconds, including all five Linux integration cases. Five Cisco-only tests were skipped. The independent Netmiko CLI check passed all three devices in 1,266 ms. The live Edge monitoring case passed, including two Full neighbors, refreshed counters, device filtering and narrow-screen layout. The opt-in Edge job case passed in 42.8 seconds. It created, updated and removed Loopback894 on both routers and checked saved state. Both Edge tests were run separately. A controlled reboot with a pending test change remains unverified.

## Earlier profile notes


## Command line

Run main.py without arguments for the interactive menu. List devices or use the test command first. Select R1, R2, SW1, a space-separated selection, or all. When a change requires different addresses, the interactive CLI asks for one address per selected device. Type APPLY after reviewing exact commands and the prior state.

For argument-driven changes, use change, an operation name, a JSON object with --params, and --devices or --all. Use the addresses object with device names as keys for a multi-device address change. If adding a lab user the CLI prompts for the secret. Run main.py --help and main.py change --help for supported commands.

## Web console

Unlock using the local operator key. Overview and Topology show the configured layout and any timestamped SSH checks. Open Devices to inspect or select an inventory item. Edit devices.yaml locally to change inventory, then refresh the console.

Operations accepts one or more compatible devices. Choose a CRUD category, enter parameters, and preview mutating actions. Choose Review and apply to authorize a change. The per-device results show execution, verification, save, and persistence states. Expand IOS output and before or after records when needed.

Backups supports local searches, a redacted view and download, and unified diffs. Activity shows recent durable job results. Settings controls the SSH timeout, worker ceiling per batch, and job polling interval. The underlying full backups are under .state/backups and require local filesystem access.

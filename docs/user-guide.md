# User guide

## Command line

Run main.py without arguments for the interactive menu. List devices or use the test command first. Select R1, R2, SW1, a space-separated selection, or all. When a change requires different addresses, the interactive CLI asks for one address per selected device. Type APPLY after reviewing exact commands and the prior state.

For argument-driven changes, use change, an operation name, a JSON object with --params, and --devices or --all. Use the addresses object with device names as keys for a multi-device address change. If adding a lab user the CLI prompts for the secret. Run main.py --help and main.py change --help for supported commands.

## Web console

Unlock using the local operator key. Overview and Topology show the configured layout and any timestamped SSH checks. Open Devices to inspect or select an inventory item. Edit devices.yaml locally to change inventory, then refresh the console.

Operations accepts one or more compatible devices. Choose a CRUD category, enter parameters, and preview mutating actions. Choose Review and apply to authorize a change. The per-device results show execution, verification, save, and persistence states. Expand IOS output and before or after records when needed.

Backups supports local searches, a redacted view and download, and unified diffs. Activity shows recent durable job results. Settings controls the SSH timeout, worker ceiling per batch, and job polling interval. The underlying full backups are under .state/backups and require local filesystem access.

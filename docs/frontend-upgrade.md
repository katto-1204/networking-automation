# Frontend upgrade

The console opens in dark mode on a new browser profile. Use the top-bar theme button to switch to light mode. The sidebar can collapse, and Ctrl+K searches pages, device inventory, operation shortcuts, local workflows, and help topics.

## Topology

Open Network Topology for the configured Cloud0 and device links. Click a device to inspect it, double-click to open its detail page, or right-click for supported actions. Drag nodes and select Save layout to keep positions in this browser. Auto-layout arranges the configured nodes. Reset removes the saved position set. Export produces an SVG with the current positions. Dashed links report unknown interface-link status. SSH badges reflect the most recent verified device checks.

The topology reads devices from the existing inventory API. Host, EVE-NG, and Cloud0 are part of the planned lab layout. The application has no EVE-NG provisioning or link-edit endpoint. Adding a physical or EVE-NG link is done in the lab. Visual moves apply only to the browser layout.

## Network operations

The searchable inventory has role and SSH filters, table and card views, device details, and bulk test and backup actions. The Interfaces, VLANs and Routing workspaces read IOS output through the existing API and organize recognized rows into tables. Unrecognized output remains available in the job viewer. The device port panel is generated from interface rows retrieved from that device.

Changes use the same capability-aware operation form and existing preview, confirmation, backup, verification and save rules. Inventory addition, editing and removal use the local devices.yaml workflow. The API currently exposes inventory reads and tests. It has no inventory mutation endpoint.

## Workflows

Automation stores graph definitions in this browser. It uses the live inventory and API operation catalog. Target, test, read, backup, change, condition, merge, start and end steps are available. Each live operation submits one job to the existing API and waits for its per-device results. Configuration changes request a fresh IOS preview for the individual step and require an explicit confirmation. Failed prerequisites skip dependent steps. Condition nodes can route a terminal result to Success or Failure. Workflow definitions never store account secrets.

Verification and saving are part of each confirmed change. The existing API has no separate unrestricted save action. Compare configurations using Backups. Stop skips future steps, including pending confirmations. An already submitted API job may finish. Keep the Automation workspace open to monitor execution. Browser workflows are local because the server has no workflow persistence or scheduling endpoint.

## Output and help

The job drawer exposes IOS output, commands, verification and errors. Activity supports filtering and exporting redacted results. Backups supports device and date filters, redacted downloads, and highlighted unified diffs. Open Help for onboarding, contextual walkthroughs, and the interactive architecture guide.

The supplied attachment contained the written descriptions of four references. The SVG illustrations are original and follow those descriptions. No live telemetry is synthesized. Overview → Check lab setup measures the EVE management TCP port independently of Cisco login. The Automation library now groups steps by task. Search or open a group to add a node. Use the floating toolbar to run or fit the graph.

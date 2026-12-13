# Test results

## Current release · Containerlab and FRRouting

The student reported approval of the Containerlab alternative. Use [the live evidence](live-evidence.md), [technical report](technical-report.md) and [defense guide](DEFENSE.md) for this deployment. Earlier Cisco and EVE-NG results below are historical.

Docker and Containerlab 0.83.0 run in Ubuntu WSL2. The final Python run used the project temp directory and pytest --live. It passed 30 checks in 56.04 seconds, including all five Linux integration cases. Five Cisco-only tests were skipped. The independent Netmiko CLI check passed all three devices in 1,266 ms. The live Edge monitoring case passed, including two Full neighbors, refreshed counters, device filtering and narrow-screen layout. The opt-in Edge job case passed in 42.8 seconds. It created, updated and removed Loopback894 on both routers and checked saved state. Both Edge tests were run separately. A controlled reboot with a pending test change remains unverified.

## Earlier profile notes


13 December 2026 · Windows 11 Pro · Python 3.12.10 · Node 24.13.0

| Check | Result | Evidence |
| --- | --- | --- |
| Dependency resolution | PASS | Pinned Python packages installed in the isolated 3.12 environment. pip check reported no broken requirements. npm ci installed the locked frontend packages. |
| Windows startup and stop | PASS | Setup completed, FastAPI and Vite answered on localhost, Vite proxied the health API, and the stop script released both project ports. |
| Backend tests | PASS | 19 passed. Includes validation, management protections, per-device addresses, config verification, save failure, drift, backups, concurrent job results, and API operator key checks. |
| Frontend build and lint | PASS | TypeScript and ESLint passed. Vite produced production assets. Rollup removed two dependency comment annotations while building. |
| Local Edge tests | PASS | Two tests exercised the running app and API. They covered login, navigation, responsive rendering at 360 px, theme switching, batch address fields, and the missing-SSH-key result. |
| Candidate lab XML | PASS | Parsed as XML with three nodes. This check covered XML syntax and the planned node count. |
| Cisco live tests | BLOCKED | Five tests explicitly gated with --live. No EVE management connection or Cisco SSH sessions were available. |
| Live performance and reload persistence | NOT TESTED | No IOS commands were executed against the target lab. |

Backend unit tests substitute a test SSH connection for isolated command workflow checks. The Edge test exercises real API and SQLite job handling with the missing host key precondition. Actual TCP probes against the four proposed management addresses failed separately.

Run scripts/test.ps1 from Windows PowerShell to repeat the unit, type, lint, and build checks. With the local app running, add -Browser for Edge. Use -Live only on the dedicated lab after configuring verified SSH keys and checking that the reserved test resources are free. The temporary files used by the Windows test script live under .state/test-temp.

[Local console screenshot](console-local.png)

## Frontend redesign verification

The original checks served as the baseline. The upgraded build passed TypeScript and ESLint, 19 backend tests, and 10 Edge browser tests. The five live Cisco tests remained gated by the unavailable lab.

| Browser coverage | Evidence |
| --- | --- |
| App shell and responsive layout | Navigation, login, dark and light modes, and form interaction at 360 px |
| Command palette, device inventory and help | Device search, role filters, card view, help search, onboarding step and resume |
| Topology | Inspector, drag, persisted positions, zoom control and SVG download |
| Workflow | Validation, undo, browser-local save/load, real API job polling, and a real failed SSH job taking the Failure path |
| Interface reads | Actual API precondition and error output, plus an isolated IOS text fixture for port and description parsing |
| Mutation and backup screens | Isolated API fixtures for command review, explicit apply confirmation, partial save result, sanitized diff and download |

The local API answered requests during the tests. A repeat VirtualBox inspection showed nested hardware virtualization unavailable and 2,035 MiB of free host RAM. No VirtualBox guest was running, and EVE-NG and all three target SSH endpoints failed their TCP probes. The isolated successful UI fixtures do not establish Cisco connectivity or persistence.

[Topology screenshot](redesign-topology.png) · [Automation screenshot](redesign-automation.png)

## Latest release verification

PASS. Ran scripts/test.ps1 -Browser after restarting the project services. 21 Python tests passed, along with lint, TypeScript, production build and 12 Edge tests. Added per-device key and credential readiness, authorization, the Overview port check, narrow workflow layout and progress checks. Browser tests cover real lab unavailability and isolated successful fixtures separately.

BLOCKED. Five live Cisco tests were skipped. No real IOS changes, saves, backups or working EVE export are claimed.

## Containerlab preparation

Instructor approval for Containerlab was reported. The Linux alternative uses Netmiko with a restricted SSH endpoint, kernel IP forwarding, Linux bridge VLANs and persistent per-node JSON. Ubuntu WSL2 exposed CONFIG_BRIDGE, CONFIG_DUMMY, CONFIG_BRIDGE_VLAN_FILTERING and CONFIG_VLAN_8021Q. The verified official Containerlab 0.83.0 binary ran its version command. All three shell scripts passed bash syntax checks. The pinned package digest is recorded in containerlab/install.sh.

Local regression results were 25 Python passes, nine live skips, 12 Edge passes on the existing profile, ESLint and a successful production build. No live Containerlab devices were deployed during these checks. See [the deployment guide](containerlab.md). Remaining steps include privileged setup approval, Docker installation, topology deployment, SSH and kernel state tests, live CRUD and evidence.

# Test results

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

# Network Automation

The CLI in main.py and the API in api.py call engine.py. Place IOS operation definitions and verification predicates in crud_operations.py. Use external devices.yaml and preserve strict SSH host key checking. The API must bind to loopback and accept only the local operator key. Preserve host-only lab boundaries and management resource protections.

Use Python 3.12 and the pinned requirements. In PowerShell, run scripts/setup.ps1, scripts/start.ps1, scripts/stop.ps1, and scripts/test.ps1. Run scripts/test.ps1 -Browser with the app running. Run scripts/test.ps1 -Live only against the dedicated lab after SSH and baseline checks. Unit doubles are evidence for orchestration only.

Keep actual credentials, private backups, known_hosts, emulator images, and local state out of Git. Check docs/environment-readiness.md for current storage, RAM, and nested virtualization constraints. Record current evidence in docs/progress.md before reporting completion. Git changes stay local unless the user authorizes a push.

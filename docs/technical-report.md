# Automated Network Management

Networking 2 technical report · 13 December 2026

## Objective

Implement a Python network management tool that performs Create, Read, Update, and Delete operations over SSH across multiple Cisco virtual devices. The target lab consists of two IOSv routers and an IOSvL2 switch connected to EVE-NG Cloud0 under Oracle VirtualBox.

## Implementation

The CLI and FastAPI both call a Python automation engine based on Netmiko. A React and TypeScript console uses the same engine through the API. Python loads a validated YAML inventory. The local inventory stores credentials outside source code, and SSH sessions require pinned device host keys. Pydantic validates operation parameters and the device scope. On the access switch, management VLAN 100 is protected, and VLAN writes require transparent or off VTP mode.

| Category | Supported actions |
| --- | --- |
| Create | Addressed loopbacks, named VLANs, static routes, OSPF network statements, and dedicated local administrators |
| Read | Interface status and descriptions, routes, VLANs, IOS version and uptime, SSH, OSPF, users, running/startup configuration, and timestamped backups |
| Update | Interface address and subnet mask, description, administrative state, VLAN name, and OSPF interface cost |
| Delete | Loopbacks, unprotected VLANs, lab static routes, lab OSPF network statements, and dedicated non-protected local users |

For a mutation the engine previews commands against current configuration. At execution it checks the running state again, takes a backup, runs send_config_set, and checks both IOS command errors and observed state. It calls save_config only after verification and inspects startup-config when IOS renders the affected resource there. A failed save or a partially applied command sequence is visible in the result. Backups use device-specific paths, SHA-256 integrity checks, and a redacted browser view.

ThreadPoolExecutor allows separate device sessions to run concurrently. Same-device work is serialized with a host-keyed lock. FastAPI records per-device outcomes and timing fields in SQLite and uses polling to report progress. The application retrieves network resources from IOS.

## Topology

The [planned topology](../eve-ng/topology.svg) uses Cloud0 for Windows-to-device SSH. A separate 10.0.12.0/30 segment connects the two routers. The remaining links are reserved for VLAN demonstrations. Static management addresses are .21, .22, and .23 on 192.168.56.0/24. They avoid the host's observed DHCP pool beginning at .101. [IP and interface table](network-configuration.md)

## Evidence and blockers

Backend tests cover inventory, command generation, protection, verification before save, concurrency, backup integrity, and HTTP validation. Browser checks use the running local API and frontend. Live cases stay separately gated. [Verification record](test-results.md)

The host diagnostics and lab connection probes returned the following results.

    Processor supports HW virtualization: yes
    Processor supports nested HW virtualization: no
    Memory available: 1926 MByte

    EVE-NG 192.168.56.10:443 TCP unavailable
    R1 192.168.56.21:22 TCP unavailable
    R2 192.168.56.22:22 TCP unavailable
    SW1 192.168.56.23:22 TCP unavailable

The host has insufficient available storage and RAM for the requested VM configuration. The only EVE-related installer located was the Windows client bundle. The EVE-NG CE installer and Cisco images authorized for EVE-NG use were unavailable. The candidate lab file and baseline configurations await import and console validation. This run produced no Cisco console results, live performance measurements, or EVE-NG export.

## Conclusion

The software can be used to prepare the demonstration on a suitable lab host. Full acceptance requires a working VirtualBox EVE-NG lab, successful device boot and SSH checks, Cisco CRUD and save evidence, a verified topology export, and a timed live demonstration.

## Latest lab check, 13 December 2026

Overview → Check lab setup checks the planned EVE management port and each inventory SSH port without logging in. It checks each host entry in known_hosts separately. A listed key still needs identity verification during SSH login. After the ports respond and the verified keys are installed, use Test connections.

BLOCKED. No VirtualBox guest was running. VirtualBox reported no nested hardware virtualization and 2,338 MiB of available RAM. C: had about 35 GiB free. The TEAM disk still had zero partitions. The accessible C: filename search found the EVE-NG Windows Client Pack and candidate lab. The student confirmed no known Cisco image access. No authorized IOSv or IOSvL2 disk is confirmed. A later Community ISO download was initiated. Check the local download status and checksum before use. See [handoff](HANDOFF.md) for platform approval and licensing requirements. All four planned ports were unavailable. No key entries were found for R1, R2 or SW1. No disk, boot or host security changes were made.

Resume with the authorized image locations and a host that meets the lab requirements. Follow installation.md and the live test gate in test-results.md. Retain the actual exported UNL separately from the candidate.

## Containerlab preparation

Instructor approval for Containerlab was reported. The Linux alternative uses Netmiko with a restricted SSH endpoint, kernel IP forwarding, Linux bridge VLANs and persistent per-node JSON. Ubuntu WSL2 exposed CONFIG_BRIDGE, CONFIG_DUMMY, CONFIG_BRIDGE_VLAN_FILTERING and CONFIG_VLAN_8021Q. The verified official Containerlab 0.83.0 binary ran its version command. All three shell scripts passed bash syntax checks. The pinned package digest is recorded in containerlab/install.sh.

Local regression results were 25 Python passes, nine live skips, 12 Edge passes on the existing profile, ESLint and a successful production build. No live Containerlab devices were deployed during these checks. See [the deployment guide](containerlab.md). Remaining steps include privileged setup approval, Docker installation, topology deployment, SSH and kernel state tests, live CRUD and evidence.

# Environment readiness

## Current release · Containerlab and FRRouting

The student reported approval of the Containerlab alternative. Use [the live evidence](live-evidence.md), [technical report](technical-report.md) and [defense guide](DEFENSE.md) for this deployment. Earlier Cisco and EVE-NG results below are historical.

Docker and Containerlab 0.83.0 run in Ubuntu WSL2. The final Python run used the project temp directory and pytest --live. It passed 30 checks in 56.04 seconds, including all five Linux integration cases. Five Cisco-only tests were skipped. The independent Netmiko CLI check passed all three devices in 1,266 ms. The live Edge monitoring case passed, including two Full neighbors, refreshed counters, device filtering and narrow-screen layout. The opt-in Edge job case passed in 42.8 seconds. It created, updated and removed Loopback894 on both routers and checked saved state. Both Edge tests were run separately. A controlled reboot with a pending test change remains unverified.

## Earlier profile notes


Checked on 13 December 2026, Singapore time. This is a readiness assessment of the Windows host.

| Component | Result | Observation |
| --- | --- | --- |
| Windows | PASS | Windows 11 Pro, OS build 26300. VirtualBox reported build 26300.10251. The shell is non-admin. |
| CPU and firmware | PASS | AMD Ryzen 5 3600, 6 cores and 12 logical processors. Windows reports hardware virtualization enabled. |
| Nested virtualization | BLOCKED | VirtualBox 7.2.12r174389 reports hardware virtualization and nested paging available, nested hardware virtualization unavailable. Windows reports a running hypervisor. |
| Windows virtualization features | PASS | WSL and Virtual Machine Platform are enabled. The full Hyper-V and Windows Hypervisor Platform optional features report disabled. Ubuntu is registered as WSL2 and was listed as stopped. |
| VBS and HVCI | PASS | Device Guard reported VBS status 2 and running security service 2, Memory Integrity. |
| Physical RAM | BLOCKED | 16,310 MiB installed and 1,926 MiB available at the VirtualBox reading. An earlier Windows snapshot reported roughly 1,011 MiB free. A separate sample showed vmmemWSL at about 1,668 MiB and several Chrome processes using hundreds of MiB each. |
| System storage | BLOCKED | Kingston GPT disk contains C:. Windows reported 10,848,722,944 bytes available, about 10.10 GiB. The lab target is 60–80 GB of available host storage. |
| Secondary storage | BLOCKED | TEAM T2535T480G is online (480,103,981,056 bytes) and GPT. Windows returned no partitions on disk 0. No filesystem, volume, drive letter, or associated BitLocker volume could be established. The partition query cannot establish whether prior data is recoverable. |
| Host-only network | PASS | VirtualBox reports the adapter up at 192.168.56.1/24. The separate VirtualBox DHCP server at .100 is enabled with leases .101–.254, even though the adapter's own DHCP field is disabled. The static plan uses .10 and .21–.23. Windows' adapter CIM query by exact alias returned no match. |
| Existing VMs | PASS | The registry contains an inaccessible VM and a Windows Server 2012 R2 VM. The inaccessible VM's detailed query returned E_ACCESSDENIED. No EVE-NG VM appeared in the registry. |
| EVE-NG and lab media | BLOCKED | Found EVE-NG-Win-Client-Pack-3.0.exe, which is a Windows client bundle. No EVE-NG ISO/OVA, standalone WinSCP installer, Cisco QCOW2, Cisco refplat ISO, or existing .unl was found in the filename-filtered accessible-drive scan. Packed or inaccessible contents were outside that scan. |
| Language tools | PASS | Reused Python 3.12.10 from the per-user Python312 directory after the Python launcher only listed 3.14. Node 24.13.0, npm 11.13.0, Git 2.55.0 and Windows OpenSSH 9.5p2 are installed. |
| Project dependencies | PASS | Created a local Python 3.12 environment and installed 45 pinned packages. Installed npm dependencies and produced package-lock.json. |
| Lab service checks | BLOCKED | TCP probes to EVE-NG .10:443 and Cisco SSH .21–.23:22 did not connect. An unavailable TCP port does not establish whether an address is unclaimed. |

## Required infrastructure

Use the current workspace for the application source. Use local disk with at least 60–80 GB free for the EVE-NG installation media and a 60 GB dynamically allocated VM disk. The TEAM disk has no healthy Windows partition to mount. Any initialization, partitioning, formatting, or recovery work needs the owner's authorization.

Free enough RAM for a 6 GB EVE-NG guest with 4 vCPUs while retaining host headroom. Recheck VirtualBox's nested hardware virtualization before provisioning. If evaluating a separate boot entry, obtain explicit approval for boot changes and reboot. A hypervisor-off session can prevent WSL2 and hypervisor-backed Docker from running and can suppress VBS and Memory Integrity for that session. Whether this solves nested virtualization on this Windows build still needs measurement. A lab PC that already exposes nested AMD-V to VirtualBox avoids altering this host. EVE-NG lists VirtualBox as unsupported even if the host probes pass. [EVE-NG platform support](https://www.eve-ng.net/index.php/not-supported-systems-or-hw/) · [Microsoft Memory Integrity](https://learn.microsoft.com/en-us/windows/security/hardware-security/enable-virtualization-based-protection-of-code-integrity)

Obtain the lecturer-approved EVE-NG CE OVA required by the rubric, or obtain their approval to use the official CE ISO workflow. EVE's current download page offers Community installation media. The two Cisco QCOW2 images also need explicit authorization for EVE-NG use. Cisco's CML reference-platform license permits use inside CML. An entitlement for use in EVE-NG is a separate requirement. [EVE-NG downloads](https://www.eve-ng.net/index.php/download/) · [Cisco CML installation guide](https://developer.cisco.com/docs/modeling-labs/cml-installation-guide/)

## Latest lab check, 13 December 2026

Overview → Check lab setup checks the planned EVE management port and each inventory SSH port without logging in. It checks each host entry in known_hosts separately. A listed key still needs identity verification during SSH login. After the ports respond and the verified keys are installed, use Test connections.

BLOCKED. No VirtualBox guest was running. VirtualBox reported no nested hardware virtualization and 2,338 MiB of available RAM. C: had about 35 GiB free. The TEAM disk still had zero partitions. The accessible C: filename search found the EVE-NG Windows Client Pack and candidate lab. The student confirmed no known Cisco image access. No authorized IOSv or IOSvL2 disk is confirmed. A later Community ISO download was initiated. Check the local download status and checksum before use. See [handoff](HANDOFF.md) for platform approval and licensing requirements. All four planned ports were unavailable. No key entries were found for R1, R2 or SW1. No disk, boot or host security changes were made.

Resume with the authorized image locations and a host that meets the lab requirements. Follow installation.md and the live test gate in test-results.md. Retain the actual exported UNL separately from the candidate.

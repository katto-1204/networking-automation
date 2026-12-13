# Containerlab defense guide

## Start on this PC

Open PowerShell in the project folder. If the app is already running, open the dashboard and skip the start command.

    powershell -NoProfile -ExecutionPolicy Bypass -File scripts/start.ps1

Open the printed frontend URL, normally http://127.0.0.1:5173/. To unlock it, copy the local operator key in PowerShell and paste into the browser with Ctrl+V.

    Set-Clipboard -Value ((Get-Content -Raw .api-token).Trim())

Clear the clipboard afterwards. The app keeps the Ubuntu session open. Leave WSL running throughout the demonstration. Stop the dashboard and API with the following command.

    powershell -NoProfile -ExecutionPolicy Bypass -File scripts/stop.ps1

Stopping the web services does not explicitly stop Docker or delete containers. After a Windows or WSL shutdown, start the app again. The launcher starts Docker and reattaches missing links for this lab. If an instance is still running, stop the project services once before starting again. Never print the inventory passwords, operator key or node data folders during the defense.

## Before presenting

1. Open Overview, choose Check lab setup and then Test connections. Confirm three successful SSH logins. A port check by itself cannot prove login.
2. Open Live monitoring. Allow two samples for CPU utilization. Confirm both FRRouting peers show Full/- and each has the opposite router's /32. The dash indicates a point-to-point relationship. R1's neighbor is 10.255.0.2 and R2's is 10.255.0.1.
3. Check both data paths, then inspect FRR independently from the dashboard.

       wsl -d Ubuntu -u root -- docker exec clab-netops-R1 ping -c 3 10.0.23.2
       wsl -d Ubuntu -u root -- docker exec clab-netops-R1 ping -I 10.255.0.1 -c 3 10.255.0.2
       wsl -d Ubuntu -u root -- docker exec clab-netops-R2 vtysh -c "show ip ospf neighbor" -c "show ip route ospf"

4. Verify Loopback220, the two demo addresses and VLAN 30 are unused. Make backups. Keep both router consoles visible. Use a dedicated test lab only.

## Ten-minute sequence

| Minutes | Dashboard | Independent evidence |
| --- | --- | --- |
| 0–1 | Open Network Topology and Live monitoring. Identify R1 and R2, SW1 and the management network. | Show both Full neighbors and the two successful pings. |
| 1–2 | Test connections, then back up all nodes. | Run the Python CLI interface read below. |
| 2–4 | Operations → Create → create loopback. Select R1 and R2. Use Loopback220, R1 10.10.22.21/32 and R2 10.10.22.22/32. Preview, review and apply. | Inspect both interfaces. Show the pre-change backups. |
| 4–5 | Interfaces → Refresh. Read routes on both routers. | Compare the two live kernel addresses. |
| 5–6 | Operations → Update → update description. Set Loopback220 to Networking 2 demo on both routers. | Check the aliases on both routers. Show all four result stages. |
| 6–8 | Select only R1. Create OSPF network 10.10.22.21/32, process 1, area 0. Wait for R2 to install the route. Delete the same OSPF statement before deleting the loopback. | Run show ip route ospf on R2 before, during and after. Allow time for convergence. |
| 8–9 | Delete Loopback220 from R1 and R2 in one batch. | Refresh Interfaces. Confirm both interfaces disappeared. |
| 9–10 | Show SW1 VLAN creation, rename and removal with VLAN 30 if time permits. Review Activity and compare backups. | Check bridge vlan show on SW1. |

Close each job result before selecting the next operation. Confirm the selected devices every time.

    .\.venv\Scripts\python.exe main.py read interfaces --devices R1 R2
    .\.venv\Scripts\python.exe main.py read ospf --devices R1 R2
    wsl -d Ubuntu -u root -- docker exec clab-netops-R1 ip -d address show Loopback220
    wsl -d Ubuntu -u root -- docker exec clab-netops-R2 ip -d address show Loopback220
    wsl -d Ubuntu -u root -- docker exec clab-netops-SW1 bridge vlan show

## If a check fails

- SSH unavailable on every device. Check Ubuntu, Docker and the three containers. Stop and restart the project services to restore the configured links. Do not replace host keys with unverified network keys.
- SSH works but OSPF is missing. Inspect eth1 on both routers and the neighbor output. Both ends use area 0, point-to-point mode, 2-second hello and 8-second dead timers. The management and switch networks do not form adjacencies.
- A job shows partial. Read the real state and compare the pre-change backup before retrying. A changed device can return a transport error before verification.
- If the lecturer asks about startup persistence, distinguish saved-file readback from a controlled reboot test. The automated verification reads the saved file. Do not restart the devices during a demonstration without authorization.

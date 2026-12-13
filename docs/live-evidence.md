# Containerlab live evidence

Selected passing jobs from the local SQLite history. Times are UTC. Startup means saved-file readback.

| Completed operation | Device | Start time | Duration (ms) | Verify | Save | Startup |
|---|---|---|---:|---|---|---|
| delete-loopback | R1 | 2026-12-13T13:22:32.337+00:00 | 1200 | passed | passed | passed |
| delete-loopback | R2 | 2026-12-13T13:22:32.338+00:00 | 1320 | passed | passed | passed |
| update-description | R1 | 2026-12-13T13:22:23.046+00:00 | 1181 | passed | passed | passed |
| update-description | R2 | 2026-12-13T13:22:23.046+00:00 | 1252 | passed | passed | passed |
| create-loopback | R2 | 2026-12-13T13:22:09.742+00:00 | 9095 | passed | passed | passed |
| create-loopback | R1 | 2026-12-13T13:22:09.742+00:00 | 9097 | passed | passed | passed |
| ospf | R2 | 2026-12-13T08:49:40.051+00:00 | 547 | — | — | — |
| delete-ospf-network | R1 | 2026-12-13T08:49:38.894+00:00 | 1100 | passed | passed | passed |
| create-ospf-network | R1 | 2026-12-13T08:49:36.409+00:00 | 1165 | passed | passed | passed |
| ospf | R1 | 2026-12-13T08:49:31.904+00:00 | 564 | — | — | — |
| delete-route | R1 | 2026-12-13T08:49:30.829+00:00 | 1038 | passed | passed | passed |
| routes | R1 | 2026-12-13T08:49:29.655+00:00 | 497 | — | — | — |
| create-route | R1 | 2026-12-13T08:49:28.552+00:00 | 1067 | passed | passed | passed |
| delete-vlan | SW1 | 2026-12-13T08:49:27.005+00:00 | 847 | passed | passed | passed |
| vlans | SW1 | 2026-12-13T08:49:25.882+00:00 | 499 | — | — | — |
| update-vlan | SW1 | 2026-12-13T08:49:25.027+00:00 | 825 | passed | passed | passed |
| create-vlan | SW1 | 2026-12-13T08:49:23.545+00:00 | 857 | passed | passed | passed |
| interfaces | R2 | 2026-12-13T08:49:20.068+00:00 | 528 | — | — | — |
| interfaces | R1 | 2026-12-13T08:49:20.068+00:00 | 563 | — | — | — |
| update-state | R2 | 2026-12-13T08:49:18.974+00:00 | 1041 | passed | passed | passed |
| update-state | R1 | 2026-12-13T08:49:18.973+00:00 | 1063 | passed | passed | passed |
| backup | SW1 | 2026-12-13T08:49:11.813+00:00 | 550 | — | — | — |
| backup | R1 | 2026-12-13T08:49:11.812+00:00 | 643 | — | — | — |
| backup | R2 | 2026-12-13T08:49:11.812+00:00 | 661 | — | — | — |
| startup | R2 | 2026-12-13T08:49:11.119+00:00 | 516 | — | — | — |
| startup | R1 | 2026-12-13T08:49:11.119+00:00 | 642 | — | — | — |
| startup | SW1 | 2026-12-13T08:49:11.119+00:00 | 674 | — | — | — |
| running | SW1 | 2026-12-13T08:49:10.326+00:00 | 691 | — | — | — |
| running | R2 | 2026-12-13T08:49:10.325+00:00 | 740 | — | — | — |
| running | R1 | 2026-12-13T08:49:10.325+00:00 | 765 | — | — | — |
| interfaces | SW1 | 2026-12-13T08:49:09.134+00:00 | 1149 | — | — | — |
| test | R2 | 2026-12-13T08:49:07.813+00:00 | 942 | — | — | — |
| test | SW1 | 2026-12-13T08:49:07.814+00:00 | 957 | — | — | — |
| test | R1 | 2026-12-13T08:49:07.812+00:00 | 1297 | — | — | — |

## Observed FRRouting state

| Router | Neighbor | Adjacency | Installed OSPF prefixes |
|---|---|---|---|
| R2 | 10.255.0.1 | Full/- | 10.255.0.1/32 |
| R2 | 10.255.0.1 | Full/- | 10.10.89.31/32, 10.255.0.1/32 |
| R1 | 10.255.0.2 | Full/- | 10.255.0.2/32 |

The extra 10.10.89.31/32 route on R2 was advertised and withdrawn by the dedicated live test. The test checked both states.

[Live telemetry](monitor-live.png)

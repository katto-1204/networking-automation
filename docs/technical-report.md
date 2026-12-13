# Automated Network Management with Containerlab and Netmiko

Networking 2 • Technical report • 13 December 2026

## Objective and scope

The application manages multiple network devices through Python and SSH. The instructor permitted the Containerlab alternative according to the student. Windows hosts the console, CLI and API. Ubuntu on WSL2 runs Docker and Containerlab 0.83.0. Two FRRouting 8.4.4 routers and a VLAN-aware Linux bridge implement the topology. This submission uses the Containerlab YAML and interface diagram in place of an EVE-NG export. The original Cisco profile remains separate.

## Architecture

![Management network and data interfaces](../containerlab/topology.svg)

Each router forwards IPv4 traffic. Their direct interfaces eth1 use 10.0.12.1 and 10.0.12.2 on a /30. Both eth2 interfaces use the 10.0.23.0/24 segment through SW1. OpenSSH listens on each container. Windows connects through localhost ports 2221, 2222 and 2223. The deployment generates per-node credentials and obtains public keys through local provisioning. The CLI and FastAPI read the same external inventory. Secrets, local databases, generated keys and backups are excluded from the source archive.

The Python engine fans work out to a bounded thread pool and serializes changes to each device. Netmiko's Linux driver connects to a restricted command interface. Reads use send_command. Mutations use send_config_set with structured requests. The node validates each request and invokes Linux iproute2, bridge or FRRouting vtysh. Only listed resources are available. No shell command supplied through a web form is executed directly.

## Configuration and persistence

The operator sees commands before approving a change. The application checks the inventory identity and configuration digest to detect drift, creates a timestamped pre-change backup, applies the requested operation, reads observed state, then saves and checks the startup files. FRR runs write memory. The Linux node writes its managed state as JSON and restores it during initialization. An independent comparison checks the stored files. The persistence result in the UI represents this readback. A controlled restart with a temporary change still present has not been tested.

| Category | Live exercise |
|---|---|
| Create | Two router loopbacks, switch VLAN, static route and OSPF statement |
| Read | Device interfaces, routes, VLANs, neighbors, running state, startup state and backups |
| Update | Change descriptions, disable and enable loopbacks, rename VLAN |
| Delete | Remove OSPF advertisement, loopbacks, static route and VLAN |

## Routing verification

The two OSPF routers use area 0, a point-to-point link with matching timers and unique IDs. Only eth1 forms an adjacency. Passive loopback advertisements provide independent reachability tests. Direct and switched pings each returned two of two packets. A ping sourced from 10.255.0.1 to 10.255.0.2 returned all three packets. In the live test, R1 created Loopback893 and advertised 10.10.89.31/32. R2 installed that prefix. The test withdrew it, waited for removal and removed the test interface. The 10.255.0.1/32 baseline remained available.

Observed FRR console excerpt on R2

    Neighbor ID     Pri State   Address      Interface
    10.255.0.1        1 Full/-  10.0.12.1    eth1:10.0.12.2

Observed R2 kernel route

    10.255.0.1 nhid 20 via 10.0.12.1 dev eth1 proto ospf metric 20

## Monitoring and challenges

The Live monitoring page requests new data every five seconds while open. It stores up to 24 readings per node in API memory. CPU is the change in cgroup usage divided by elapsed time, expressed as a percentage of one core. Memory comes from the container cgroup. Interface flags distinguish administrative state from carrier. OSPF data comes from FRR JSON. Slow SSH or a busy host can delay samples.

VirtualBox lacked nested virtualization, prompting the approved platform change. Docker lost data links after WSL went idle. The launcher now keeps Ubuntu open and restores missing virtual cables. An echoed SSH command and trailing prompt initially caused false failure reports after commands had taken effect. The parser now reads the structured response, and the operator can compare the observed configuration with a backup before retrying.

[Measured job results](live-evidence.md) · [Live dashboard](monitor-live.png) · [Demonstration](DEFENSE.md) · [Topology YAML](../containerlab/network.clab.yml)

Technical references include [Containerlab on WSL](https://containerlab.dev/windows/), [Linux containers](https://containerlab.dev/manual/kinds/linux/) and [FRRouting OSPF](https://docs.frrouting.org/en/latest/ospfd.html).

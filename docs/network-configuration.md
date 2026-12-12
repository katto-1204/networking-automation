# Network configuration

## Addressing and interfaces

| Node | Interface | Address | Peer or purpose |
| --- | --- | --- | --- |
| Windows | VirtualBox host-only adapter | 192.168.56.1/24 | Automation host |
| EVE-NG | Primary virtual NIC mapped to pnet0 | 192.168.56.10/24 | Cloud0 and EVE management |
| R1 | GigabitEthernet0/0 | 192.168.56.21/24 | Cloud0 |
| R2 | GigabitEthernet0/0 | 192.168.56.22/24 | Cloud0 |
| SW1 | GigabitEthernet0/0 + Vlan100 | 192.168.56.23/24 | Access port in management VLAN 100 |
| R1 | GigabitEthernet0/1 | 10.0.12.1/30 | R2 GigabitEthernet0/1 |
| R2 | GigabitEthernet0/1 | 10.0.12.2/30 | R1 GigabitEthernet0/1 |
| R1 | GigabitEthernet0/2 | Unassigned and shut | SW1 GigabitEthernet0/1 |
| R2 | GigabitEthernet0/2 | Unassigned and shut | SW1 GigabitEthernet0/2 |
| SW1 | GigabitEthernet0/1 and 0/2 | Unassigned and shut | Dedicated VLAN test links |

Use 10.10.0.0/16 for lab loopbacks, routed test prefixes, and OSPF network tests. Reserve VLAN 100 for management. The switch baseline uses VTP transparent mode. Validate command syntax and interface numbering against actual IOS output before configuring the images. Verify that the management access port is active so Vlan100 reaches up/up.

Each baseline sets hostname, local administrator with privilege 15, enable secret, domain name, RSA 2048-bit keys, SSHv2, VTY local authentication, and SSH-only transport. Verify the VTY ranges supported by your image and apply the same SSH-only policy on every range in use. Verify show version, show ip interface brief, show ip ssh, show running-config, and show startup-config from the device console. Review access and check that an SSH session from Windows reaches enable mode before leaving the console.

The candidate UNL uses image aliases vios-15.9 and viosl2-15.2. Match the node image names to the authorized image folders, and export the imported lab from EVE after documenting device boots and SSH checks. Export clean lab metadata without embedding actual credentials.

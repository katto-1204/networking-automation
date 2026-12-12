# Troubleshooting

| Symptom | Check |
| --- | --- |
| Nested virtualization shows no | Inspect VirtualBox hostinfo, the active Windows hypervisor, VBS, and guest /dev/kvm before provisioning nodes. Consult environment-readiness.md before changing the host. |
| Router or switch does not boot | Confirm exact image directory and filename virtioa.qcow2, file hashes, permission fix, nested KVM availability, and the console boot output. |
| SW1 SSH unavailable | Check the Cloud0 link, active Gi0/0 access port in VLAN 100, up/up Vlan100 interface, management IP, and VTY SSH settings. |
| SSH key mismatch | Check the fingerprint from the device console through a trusted channel. Replace the local pinned key only after verifying an intentional key change. |
| SSH negotiation fails | Inspect the supported algorithms on the exact IOS image and the Python SSH stack. Select an authorized image with compatible algorithms. |
| Verification or save fails | Review Before, After, IOS output, and pre-change backup. Compare actual device state before authorizing another change. |
| Console cannot start | Inspect .state/api.error.log and .state/web.error.log. The start script checks alternate available ports and prints the assigned URLs. |
| Windows launcher cannot see 3.12 | Pass the per-user Python312/python.exe path to setup or use the existing project's .venv/Scripts/python.exe. |

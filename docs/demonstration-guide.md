# Ten-minute live demonstration

Run only after the live test gate passes. Keep two EVE CLI consoles visible for R1 and R2 and another for SW1. Confirm existing configuration is clean and use dedicated, unused demonstration resources. The proposed app-only test evidence is separate from the graded live demonstration.

| Minute | Action | Evidence to show |
| --- | --- | --- |
| 0–1 | Open the imported EVE-NG topology and identify the host-only management path. | EVE lab and management IPs. |
| 1–2 | Run the multi-device connection check for all three devices. | IOS version output and independent EVE console SSH status. |
| 2–4 | Create Loopback220 on R1 and R2 in the same batch. Use 10.10.22.21/32 and 10.10.22.22/32. Review and apply. | Before state in both consoles, exact preview, both device results, and show ip interface brief afterward. |
| 4–5 | Read interface status and routing tables on R1 and R2 in parallel. | Real IOS output and the two per-device durations. |
| 5–7 | Set the two loopback descriptions in the same Update job. | Before and after sections and independent show running-config interface Loopback220 on each console. |
| 7–8 | Remove both loopbacks with one Delete job. | Both running configurations lack Loopback220 after the change. |
| 8–9 | Open backup history and compare timestamps or a redacted diff. | Actual backup metadata and saved startup verification on both routers. |
| 9–10 | Show SW1 VLAN 30 lifecycle and a controlled error, such as requesting protected VLAN 100. | show vlan brief and an explicit rejection. |

Reserve setup time before the demonstration to verify Cisco host keys, app token, credential protection, and clean running state. If VGA access, KVM, or Cisco SSH is unavailable, disclose the blocker and show supported local application evidence without presenting it as a live Cisco result.

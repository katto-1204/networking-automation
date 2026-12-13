import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { Illustration } from './Inventory'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './components/ui/dialog'

export const helpTopics = [
  { title: 'Welcome to Network Automation', page: 'Overview', target: 'connection-test', picture: 'network-topology', body: 'This dashboard controls your virtual lab (R1, R2, and SW1) from one place. The left sidebar groups all tools into Monitor & Map, Network Inventory, Changes & Backups, and Audit & System.' },
  { title: 'Check lab setup first', page: 'Overview', target: 'infrastructure-status', picture: 'infrastructure-isometric', body: 'On Overview, click Check lab setup to confirm the local API, SSH ports (2221–2223), and pinned host keys are ready before making any changes.' },
  { title: 'Test SSH connections', page: 'Devices', target: 'device-inventory', picture: 'ssh-connection', body: 'Click Test connections to verify real SSH login to R1, R2, and SW1 using Netmiko. Wait for all three devices to show Reachable.' },
  { title: 'Explore the Network Topology', page: 'Topology', target: 'topology-canvas', picture: 'network-topology', body: 'Open Network Topology to see R1, R2, and SW1 visually. Click any device to inspect its interfaces, test SSH, or run an operation directly.' },
  { title: 'Reading device information', page: 'Interfaces', target: 'resource-view', picture: 'ethernet-port', body: 'Select devices and refresh interfaces. The table shows live IP addresses, descriptions, and link states parsed from each device.' },
  { title: 'Make safe changes in Operations', page: 'Operations', target: 'operation-view', picture: 'router', body: 'In Operations, select only your target device(s), pick Create/Update/Delete, and click Preview commands. Always review the commands before clicking Apply. Every change backs up the device first.' },
  { title: 'Managing VLANs', page: 'VLANs', target: 'resource-view', picture: 'switch', body: 'Read the VLAN table first. Manage VLANs to create, rename, or remove a permitted VLAN on SW1. Management and reserved VLANs are protected.' },
  { title: 'Updating interfaces', page: 'Interfaces', target: 'resource-view', picture: 'ethernet-cable', body: 'Choose Manage interfaces for address, description, and administrative state changes. The selected interface must be an eligible lab interface.' },
  { title: 'Static routing and OSPF', page: 'Routing', target: 'resource-view', picture: 'router', body: 'Refresh routes on routers. Select Manage routes for the permitted lab routes and OSPF actions. In Containerlab, use process 1 and area 0 for an existing loopback in the 10.10.0.0/16 lab range. Check the peer on Live monitoring.' },
  { title: 'Local users', page: 'Operations', target: 'operation-view', picture: 'ssh-connection', body: 'User changes require the Cisco profile. Test users use the lab- prefix. Protected accounts cannot be removed.' },
  { title: 'Deleting test resources', page: 'Operations', target: 'operation-view', picture: 'connection-error', body: 'Select Delete, choose the test resource, and verify the exact removal commands. Apply only after reviewing your targets.' },
  { title: 'Creating and comparing backups', page: 'Backups', target: 'backup-view', picture: 'configuration-backup', body: 'Back up the chosen devices. Select two backups to compare the sanitized configurations. Full backups are stored locally under the configured backup directory.' },
  { title: 'Building automation workflows', page: 'Automation', target: 'automation-view', picture: 'automation-workflow', body: 'Load a starter template. Connect Start, a target node, an action, and End. Review validation messages. Saved workflows stay in this browser.' },
  { title: 'Understanding verification results', page: 'Activity', target: 'activity-view', picture: 'terminal', body: 'Open a job and inspect device results. Execution reports the command result. Verification checks observed device state. Save and persistence are reported separately.' },
  { title: 'Troubleshooting a connection', page: 'Devices', target: 'device-inventory', picture: 'disconnected-device', body: 'Check WSL Ubuntu and Docker, the device IP and SSH port, the verified host key, then the inventory username and password. An unchecked device has no recorded SSH attempt.' },
  { title: 'Keyboard shortcuts', page: 'Automation', target: 'automation-view', picture: 'terminal', body: 'Ctrl+K opens the command palette. In Automation use Ctrl+S to save, Ctrl+Z to undo, Ctrl+Shift+Z to redo, Ctrl+D to duplicate, Delete to remove a selection, and Escape to clear it.' },
  { title: 'Watch health in Live Monitoring', page: 'Monitor', target: 'telemetry', picture: 'network-topology', body: 'Open Live monitoring to view CPU, memory, interface Admin/Carrier states, and FRRouting OSPF neighbors every 5 seconds. Allow 2 samples (~10s) for CPU % and confirm both peers show Full/-.' },
]
const onboarding = [0, 1, 2, 3, 5, 16, -1]
const priorityKey = 'netops-tour'
export function readTour(): number | undefined {
  const saved = localStorage.getItem(priorityKey)
  if (saved === 'done' || saved === 'skipped') return undefined
  const n = Number(saved || 0)
  return Number.isInteger(n) && n >= 0 && n < onboarding.length ? n : 0
}
export function Tour({ index, step, dismiss, setStep, navigate, test, reachable, currentPage }: {
  index?: number; step?: number; dismiss: (completed: boolean) => void; setStep: (step: number) => void;
  navigate: (page: string) => void; test: () => void; reachable: number; currentPage?: string
}) {
  const full = step !== undefined
  const topicId = full ? onboarding[step] : index
  const topic = topicId === undefined ? undefined : helpTopics[topicId]
  const ready = full && step === onboarding.length - 1
  const [highlight, setHighlight] = useState('')
  useEffect(() => {
    if (!highlight) return
    const target = document.querySelector('[data-tour="' + highlight + '"]')
    if (!target) return
    target.classList.add('tour-target')
    target.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    return () => target.classList.remove('tour-target')
  }, [highlight, topicId])
  if (!topic && !ready) return null
  const text = ready ? reachable ? reachable + ' device' + (reachable === 1 ? ' has' : 's have') + ' a successful SSH check. Review remaining devices on Overview.' :
    'The local app is ready. Device connectivity is still unverified.' : topic?.body
  if (!full) return <aside className="tour-callout card padded stack" aria-label="Contextual walkthrough">
    <div className="toolbar inspector-title"><h2>{topic?.title}</h2><button className="icon-button" aria-label="Close walkthrough" onClick={() => dismiss(false)}><X size={16}/></button></div>
    <p>{text}</p><button className="primary" onClick={() => { if (topic) { navigate(topic.page); setHighlight(topic.target) } }}>Highlight this control</button>
  </aside>
  return <Dialog open onOpenChange={open => { if (!open) dismiss(false) }}><DialogContent className="tour-dialog">
    <div className="tour-head">
      <Illustration name={topic?.picture ?? 'setup-complete'}/>
      <span className="tour-step-badge">Step {step + 1} of {onboarding.length}</span>
    </div>
    <div className="tour-progress" aria-hidden="true"><div style={{ width: ((step + 1) / onboarding.length) * 100 + '%' }}/></div>
    <DialogTitle>{ready ? 'You are ready to begin' : topic?.title}</DialogTitle>
    <DialogDescription>{text}</DialogDescription>
    {(topicId === 2 || (topic && topic.page !== currentPage)) && <div className="tour-quick-actions">
      {topicId === 2 && <button type="button" onClick={test}>Test connections now</button>}
      {topic && topic.page !== currentPage && <button type="button" onClick={() => { navigate(topic.page); dismiss(false) }}>Open {topic.page}</button>}
    </div>}
    <div className="tour-footer">
      <button type="button" className="quiet" onClick={() => dismiss(false)}>Skip tour</button>
      <div className="tour-nav">
        {step > 0 && <button type="button" onClick={() => setStep(step - 1)}>Back</button>}
        <button type="button" className="primary" autoFocus onClick={() => ready ? dismiss(true) : setStep(step + 1)}>{ready ? 'Finish' : 'Next'}</button>
      </div>
    </div>
  </DialogContent></Dialog>
}

export function rememberTour(step: number | 'done' | 'skipped') {
  localStorage.setItem(priorityKey, String(step))
}

import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { Illustration } from './Inventory'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './components/ui/dialog'

export const helpTopics = [
  { title: 'Getting started', page: 'Overview', target: 'connection-test', picture: 'network-topology', body: 'Unlock the console with the operator key. The app reads your active lab inventory from devices.yaml.' },
  { title: 'Infrastructure and lab setup', page: 'Overview', target: 'infrastructure-status', picture: 'infrastructure-isometric', body: 'Start the local API and web app. Start R1, R2 and SW1 on the selected platform. Use Check lab setup to test the management ports before signing in to devices.' },
  { title: 'Connecting devices', page: 'Devices', target: 'device-inventory', picture: 'ssh-connection', body: 'Verify each device’s host key through its console and pin it in known_hosts. Then select devices and run Test SSH.' },
  { title: 'Understanding network topology', page: 'Topology', target: 'topology-canvas', picture: 'network-topology', body: 'Select a node to open its inspector. Drag nodes to rearrange the canvas, then select Save layout. Dashed links show configured paths with unknown link status.' },
  { title: 'Reading device information', page: 'Interfaces', target: 'resource-view', picture: 'ethernet-port', body: 'Select devices and refresh interfaces. The table shows fields parsed from device output. Inspect the job to see the original output and errors.' },
  { title: 'Creating a loopback', page: 'Operations', target: 'operation-view', picture: 'router', body: 'Choose Create and select create loopback. Enter an unused Loopback interface and a distinct address for each router. Review the command preview before applying.' },
  { title: 'Managing VLANs', page: 'VLANs', target: 'resource-view', picture: 'switch', body: 'Read the VLAN table first. Manage VLANs to create, rename, or remove a permitted VLAN. Management and reserved VLANs are protected.' },
  { title: 'Updating interfaces', page: 'Interfaces', target: 'resource-view', picture: 'ethernet-cable', body: 'Choose Manage interfaces for address, description, and administrative state changes. The selected interface must be an eligible lab interface.' },
  { title: 'Static routing and OSPF', page: 'Routing', target: 'resource-view', picture: 'router', body: 'Refresh routes on routers. Select Manage routes for the permitted lab routes and OSPF actions. In Containerlab, use process 1 and area 0 for an existing loopback in the lab range. Check the peer on Live monitoring.' },
  { title: 'Local users', page: 'Operations', target: 'operation-view', picture: 'ssh-connection', body: 'User changes require the Cisco profile. Test users use the lab- prefix. Protected accounts cannot be removed.' },
  { title: 'Deleting test resources', page: 'Operations', target: 'operation-view', picture: 'connection-error', body: 'Select Delete, choose the test resource, and verify the exact removal commands. Apply only after reviewing your targets.' },
  { title: 'Creating and comparing backups', page: 'Backups', target: 'backup-view', picture: 'configuration-backup', body: 'Back up the chosen devices. Select two backups to compare the sanitized configurations. Full backups are stored locally under the configured backup directory.' },
  { title: 'Building automation workflows', page: 'Automation', target: 'automation-view', picture: 'automation-workflow', body: 'Load a starter template. Connect Start, a target node, an action, and End. Review validation messages. Saved workflows stay in this browser.' },
  { title: 'Understanding verification results', page: 'Activity', target: 'activity-view', picture: 'terminal', body: 'Open a job and inspect device results. Execution reports the command result. Verification checks observed device state. Save and persistence are reported separately.' },
  { title: 'Troubleshooting a connection', page: 'Devices', target: 'device-inventory', picture: 'disconnected-device', body: 'Check host-only networking, the device IP and SSH port, the verified host key, then the inventory username and password. An unchecked device has no recorded SSH attempt.' },
  { title: 'Keyboard shortcuts', page: 'Automation', target: 'automation-view', picture: 'terminal', body: 'Ctrl+K opens the command palette. In Automation use Ctrl+S to save, Ctrl+Z to undo, Ctrl+Shift+Z to redo, Ctrl+D to duplicate, Delete to remove a selection, and Escape to clear it.' },
  { title: 'Live monitoring', page: 'Monitor', target: 'telemetry', picture: 'network-topology', body: 'The Containerlab profile reads CPU, memory and interfaces every five seconds. CPU needs two readings. Both FRRouting neighbors should reach Full on eth1. Check the learned prefixes on the opposite router.' },
]
const onboarding = [0, 1, 2, 3, 4, 12, -1]
const priorityKey = 'netops-tour'
export function readTour(): number | undefined {
  const saved = localStorage.getItem(priorityKey)
  if (saved === 'done' || saved === 'skipped') return undefined
  const n = Number(saved || 0)
  return Number.isInteger(n) && n >= 0 && n < onboarding.length ? n : 0
}
export function Tour({ index, step, dismiss, setStep, navigate, test, reachable }: {
  index?: number; step?: number; dismiss: (completed: boolean) => void; setStep: (step: number) => void;
  navigate: (page: string) => void; test: () => void; reachable: number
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
    <Illustration name={topic?.picture ?? 'setup-complete'}/>
    <DialogTitle>{ready ? 'Setup summary' : topic?.title}</DialogTitle><DialogDescription>{text}</DialogDescription>
    <small>Step {step + 1} of {onboarding.length}</small>
    <div className="toolbar">
      {topicId === 2 && <button onClick={test}>Test connections</button>}
      {topic && <button onClick={() => { navigate(topic.page); dismiss(false) }}>Open {topic.page.toLowerCase()}</button>}
    </div>
    <div className="toolbar"><button disabled={step === 0} onClick={() => setStep(step - 1)}>Back</button><button onClick={() => dismiss(false)}>Skip</button>
      <button className="primary" onClick={() => ready ? dismiss(true) : setStep(step + 1)}>{ready ? 'Finish' : 'Next'}</button></div>
  </DialogContent></Dialog>
}

export function rememberTour(step: number | 'done' | 'skipped') {
  localStorage.setItem(priorityKey, String(step))
}

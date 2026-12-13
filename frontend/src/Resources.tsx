import { useEffect, useRef, useState } from 'react'
import { Console, DataTable, Workbench, type Device, type Job } from './panels'
import { Empty, PortPanel } from './Inventory'
import { waitForJob, type Requester } from './api'

export type ResourceKind = 'interfaces' | 'vlans' | 'routes'
const settings: Record<ResourceKind, { label: string; columns: string[]; actions: string[] }> = {
  interfaces: { label: 'interfaces', columns: ['device', 'interface', 'type', 'address', 'description', 'admin', 'protocol'],
    actions: ['create-loopback', 'update-address', 'update-description', 'update-state', 'delete-loopback'] },
  vlans: { label: 'VLANs', columns: ['device', 'vlan', 'name', 'status', 'ports'],
    actions: ['create-vlan', 'update-vlan', 'delete-vlan'] },
  routes: { label: 'routes', columns: ['device', 'network', 'source', 'nextHop', 'distance', 'interface'],
    actions: ['create-route', 'delete-route', 'create-ospf-network', 'delete-ospf-network', 'update-ospf-cost'] },
}
const roleOf = (kind: ResourceKind) => kind === 'vlans' ? 'switch' : kind === 'routes' ? 'router' : ''
const routeNames: Record<string, string> = { S: 'Static', C: 'Connected', L: 'Local', O: 'OSPF', D: 'EIGRP', R: 'RIP', B: 'BGP' }

export function parseOutput(kind: ResourceKind, device: string, output: string, descriptions = ''): Record<string, string>[] {
  const rows: Record<string, string>[] = []
  if (/^[{[]/.test(output.trim())) {
    const data = JSON.parse(output)
    if (kind === 'routes') return data.map((r: Record<string,string>, i: number) => ({
      id: device + i, device, network: r.dst, source: r.protocol ?? 'Static', nextHop: r.gateway ?? '', interface: r.dev ?? '', distance: String(r.metric ?? '') }))
    if (kind === 'vlans') return Object.entries(data as Record<string,{name: string; ports: string[]}>).map(([vlan, r]) => ({
      id: device + vlan, device, vlan, name: r.name, status: 'Configured', ports: r.ports.join(', ') }))
    return Object.entries(data as Record<string,{address:string;enabled:boolean;link:boolean;description:string}>).map(([name, r]) => ({
      id: device + name, device, interface: name, type: name.startsWith('eth') ? 'Ethernet' : name.startsWith('Vlan') ? 'VLAN' : name === 'br0' ? 'Bridge' : 'Loopback',
      address:r.address, admin:r.enabled ? 'Enabled' : 'Down', protocol:r.link ? 'up' : 'down', description:r.description }))
  }
  if (kind === 'interfaces') {
    const notes = new Map<string, string>()
    const shortName = (name: string) => name.replace(/^GigabitEthernet/, 'Gi').replace(/^Loopback/, 'Lo').replace(/^FastEthernet/, 'Fa').toLowerCase()
    for (const line of descriptions.split('\n')) {
      const match = line.match(/^\s*(\S+)\s+(up|down|admin down|administratively down|deleted)\s+(up|down)\s+(.+?)\s*$/i)
      if (match) notes.set(shortName(match[1]), match[4])
    }
    for (const line of output.split('\n')) {
      const match = line.match(/^\s*(\S+)\s+(\d+\.\d+\.\d+\.\d+|unassigned)\s+(?:YES|NO)\s+\S+\s+(administratively down|up|down|reset|deleted)\s+(up|down)\s*$/i)
      if (!match) continue
      const [, name, address, state, protocol] = match
      rows.push({ id: device + ':' + name, device, interface: name, address, admin: state === 'administratively down' ? 'Down' : ['up', 'down'].includes(state) ? 'Enabled' : 'Unknown', protocol,
        type: /^(?:Lo|Loopback)/.test(name) ? 'Loopback' : /^Vlan/i.test(name) ? 'SVI' : /Ethernet|^Gi|^Fa/.test(name) ? 'Ethernet' : '',
        description: notes.get(shortName(name)) ?? '' })
    }
  } else if (kind === 'vlans') {
    for (const line of output.split('\n')) {
      const match = line.match(/^\s*(\d{1,4})\s+(\S+)\s+(active|suspend|act\/unsup|shutdown|inactive|act\/lshut)\s*(.*?)\s*$/i)
      if (match) rows.push({ id: device + ':' + match[1], device, vlan: match[1], name: match[2], status: match[3], ports: match[4] })
      else if (rows.length && /^\s{12,}[\w-]+\d+(?:\/\d+)+/.test(line)) rows[rows.length - 1].ports += ' ' + line.trim()
    }
  } else {
    let previous: Record<string, string> | undefined
    let rangeMask = ''
    for (const line of output.split('\n')) {
      const group = line.match(/^\s*(?:\d+\.){3}\d+\/(\d+)\s+is subnetted,/i)
      if (group) { rangeMask = group[1]; continue }
      if (/is variably subnetted/.test(line)) { rangeMask = ''; continue }
      const route = line.match(/^\s*([A-Z][A-Z0-9* ]{0,7}?)\s+((?:\d+\.){3}\d+(?:\/\d+)?)\s+(.+)$/)
      const continuation = line.match(/^\s+(\[\d+\/\d+\]\s+via\s+.+)$/)
      if (!route && (!continuation || !previous)) continue
      if (route) {
        const prefix = route[2].includes('/') ? route[2] : rangeMask ? route[2] + '/' + rangeMask : route[2]
        previous = { network: prefix, source: routeNames[route[1][0]] ?? route[1].trim() }
      }
      const details = route?.[3] ?? continuation![1]
      const outgoing = details.match(/(?:,\s*)([A-Za-z][-\w.]*(?:\/[\d.]+)*)\s*$/)?.[1] ?? ''
      rows.push({ id: device + ':' + rows.length, device, ...previous, nextHop: details.match(/\bvia\s+((?:\d+\.){3}\d+)/)?.[1] ?? '',
        distance: details.match(/^\[(\d+)\//)?.[1] ?? '', interface: outgoing })
    }
  }
  return rows
}

export default function Resources({ kind, devices, request, onDone, portOnly = false }: {
  kind: ResourceKind; devices: Device[]; request: Requester; onDone: () => void; portOnly?: boolean
}) {
  const [selected, setSelected] = useState<string[]>([])
  const [filter, setFilter] = useState('')
  const [routeType, setRouteType] = useState('')
  const [job, setJob] = useState('')
  const [rows, setRows] = useState<Record<string, string>[]>()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState('')
  const [observed, setObserved] = useState('')
  const requestAbort = useRef<AbortController | null>(null)
  useEffect(() => () => requestAbort.current?.abort(), [])
  const eligible = devices.filter(d => !roleOf(kind) || d.role === roleOf(kind))
  const targets = selected.length ? selected.filter(n => eligible.some(d => d.name === n)) : eligible.map(d => d.name)
  const meta = settings[kind]
  async function read() {
    setLoading(true); setError(''); setRows(undefined); setObserved(''); setJob('')
    const controller = new AbortController()
    requestAbort.current = controller
    try {
      const { id } = await request<{ id: string }>('/read', { devices: targets, resource: kind }, undefined, false, controller.signal)
      setJob(id)
      const result = await waitForJob<Job>(request, id, controller.signal)
      let descriptions: Record<string, string> = {}
      const successful = Object.entries(result.results).filter(([, item]) => item.status === 'passed')
      if (kind === 'interfaces' && successful.length && devices[0]?.device_type !== 'linux') {
        try {
          const second = await request<{ id: string }>('/read', { devices: successful.map(([name]) => name), resource: 'descriptions' }, undefined, false, controller.signal)
          const notes = await waitForJob<Job>(request, second.id, controller.signal)
          descriptions = Object.fromEntries(Object.entries(notes.results).map(([name, item]) => [name, item.output ?? '']))
        } catch (cause) {
          if (controller.signal.aborted) return
          setError('Interface state loaded. Descriptions are unavailable. ' + (cause instanceof Error ? cause.message : ''))
        }
      }
      setRows(successful.flatMap(([name, item]) => parseOutput(kind, name, item.output ?? '', descriptions[name])))
      setObserved(new Date().toLocaleString())
      onDone()
    } catch (cause) { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : String(cause)) }
    finally { if (!controller.signal.aborted) setLoading(false) }
  }
  const view = (rows ?? []).filter(row => (!routeType || row.source === routeType) &&
    Object.values(row).join(' ').toLowerCase().includes(filter.toLowerCase()))
  return <div className="stack">
    <section className="card padded stack">
      <div className="toolbar">
        {eligible.map(d => <label className="check" key={d.name}><input type="checkbox" checked={selected.includes(d.name)} onChange={() => setSelected(selected.includes(d.name) ? selected.filter(n => n !== d.name) : [...selected, d.name])}/>{d.name}</label>)}
        <button className="primary" disabled={!targets.length || loading} onClick={() => void read()}>{loading ? 'Reading devices…' : 'Refresh ' + meta.label}</button>
        {!portOnly && <button onClick={() => setForm(form ? '' : 'new')} disabled={!targets.length}>{form ? 'Close operation' : 'Manage ' + meta.label}</button>}
      </div>
      {observed && <small>Observed {observed}</small>}
      {error && <p role="alert" className="error">{error}</p>}
      {rows !== undefined && <div className="toolbar"><input aria-label={'Search ' + meta.label} placeholder={'Search ' + meta.label} value={filter} onChange={e => setFilter(e.target.value)}/>
        {kind === 'routes' && <select aria-label="Route type" value={routeType} onChange={e => setRouteType(e.target.value)}><option value="">All route types</option>
          {[...new Set(rows.map(row => row.source).filter(Boolean))].map(type => <option key={type}>{type}</option>)}</select>}</div>}
      {kind === 'interfaces' && portOnly && view.length ? <PortPanel rows={view}/> : rows !== undefined ?
        <DataTable rows={view.map(r => ({ ...r, id: r.id }))} fields={meta.columns} empty="No matching rows. Inspect the device job output for details."/> :
        !loading && <Empty picture={kind === 'interfaces' ? 'ethernet-port' : 'network-topology'} title={'Read live ' + meta.label} detail="Select devices or use all compatible devices."/>}
    </section>
    {form && <Workbench key={kind + targets.join(',')} devices={eligible.filter(d => targets.includes(d.name))} request={request}
      focused allowedActions={meta.actions} initialAction={meta.actions[0]} onDone={onDone}/>}
    {job && <Console key={job} jobId={job} request={request} onClose={() => setJob('')}/>}
  </div>
}

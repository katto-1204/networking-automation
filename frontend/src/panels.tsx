import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { useQuery } from '@tanstack/react-query'
import { createColumnHelper, flexRender, getCoreRowModel, useReactTable } from '@tanstack/react-table'
import { Background, Controls, Handle, Position, ReactFlow, type Edge, type Node, type NodeProps } from '@xyflow/react'
import { Archive, Box, Check, Cloud, Copy, Laptop, Network, Router, Terminal, X } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import '@xyflow/react/dist/style.css'
import type { Requester } from './main'

export type Device = {
  name: string
  role: 'router' | 'switch'
  host: string
  port: number
  management_interface: string
  connectivity?: { reachable: boolean; checked_at: string; version?: string }
}
export type Job = {
  id: string
  status: 'queued' | 'running' | 'passed' | 'partial' | 'failed' | 'cancelled'
  total: number
  operation: string
  results: Record<string, DeviceResult>
  confirmation?: string
  updated?: string
  duration_ms?: number
  error?: string
}
type DeviceResult = {
  status: string
  execution: string
  verification: string
  save: string
  persistence: string
  error?: string
  recovery?: string
  commands?: string[]
  output?: string
  before?: string
  after?: string
  duration_ms?: number
}
export type Backup = { id: string; device: string; type: string; updated: string; size: number; filename: string }
type Catalog = { changes: Record<string, { roles: string[]; fields: string[] }>; reads: Record<string, { roles: string[]; command: string }> }

export function DeviceState({ device }: { device: Device }) {
  const state = device.connectivity ? device.connectivity.reachable ? 'reachable' : 'unreachable' : 'unchecked'
  return <span className={'state ' + state}><i/>{state === 'unchecked' ? 'Unchecked' : state === 'reachable' ? 'Reachable' : 'Unreachable'}</span>
}

type MapNode = Node<{ title: string; detail: string; kind: string; device?: Device }, 'lab'>
function NodeCard({ data }: NodeProps<MapNode>) {
  const { title, detail, kind, device } = data
  const Icon = { host: Laptop, vm: Box, cloud: Cloud, router: Router, switch: Network }[kind] ?? Network
  return <div className="network-node">
    <Handle type="target" position={Position.Top}/>
    <span className={'node-icon ' + kind}><Icon size={17}/></span><span><b>{title}</b><small>{detail}</small></span>
    {device && <span aria-label={device.connectivity ? device.connectivity.reachable ? 'Reachable' : 'Unreachable' : 'Unchecked'}
      className={'map-status ' + (device.connectivity ? device.connectivity.reachable ? 'online' : 'offline' : '')}/>}
    <Handle type="source" position={Position.Bottom}/>
    <Handle type="source" id="right" position={Position.Right}/>
    <Handle type="target" id="left" position={Position.Left}/>
  </div>
}

const nodeTypes = { lab: NodeCard }
export function LabMap({ devices, open, compact = false }: { devices: Device[]; open: (name: string) => void; compact?: boolean }) {
  const nodes: MapNode[] = [
    { id: 'host', position: { x: 45, y: 12 }, type: 'lab', data: { title: 'Windows host', detail: '192.168.56.1', kind: 'host' } },
    { id: 'eve', position: { x: 300, y: 12 }, type: 'lab', data: { title: 'EVE-NG', detail: '192.168.56.10', kind: 'vm' } },
    { id: 'cloud', position: { x: 173, y: 115 }, type: 'lab', data: { title: 'Cloud0', detail: 'Host-only segment', kind: 'cloud' } },
    ...devices.map((device, index): MapNode => ({
      id: device.name, type: 'lab', position: { x: index % 3 * 173, y: 236 + Math.floor(index / 3) * 95 },
      data: { title: device.name, detail: device.host, kind: device.role, device },
    })),
  ]
  const edges: Edge[] = [
    { id: 'host-cloud', source: 'host', target: 'cloud', type: 'smoothstep' },
    { id: 'eve-cloud', source: 'eve', target: 'cloud', type: 'smoothstep' },
    ...devices.map(device => ({ id: 'cloud-' + device.name, source: 'cloud', target: device.name, type: 'smoothstep',
      label: compact ? undefined : device.management_interface })),
  ]
  const has = (name: string) => devices.some(device => device.name === name)
  for (const [from, to, label] of [['R1', 'R2', '10.0.12.0/30'], ['R2', 'SW1', 'VLAN lab'], ['R1', 'SW1', 'VLAN lab']]) {
    if (!compact && has(from) && has(to)) edges.push({
      id: from + to, source: from, target: to, sourceHandle: from === 'R1' && to === 'SW1' ? undefined : 'right',
      targetHandle: 'left', type: 'smoothstep', label, style: { strokeDasharray: '5 4', stroke: '#6385b0' },
    })
  }
  return <div className={'flow ' + (compact ? 'compact' : '')}>
    <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} nodesDraggable={false} nodesConnectable={false} fitView
      fitViewOptions={{ padding: compact ? .18 : .3 }} minZoom={.25} maxZoom={2}
      onNodeClick={(_, node) => { if (node.data.device) open(node.id) }}>
      <Background gap={18} size={1} color="var(--dot)"/>{!compact && <Controls showInteractive={false}/>}
    </ReactFlow>
  </div>
}

type Row = { id: string } & Record<string, unknown>
const titles: Record<string, string> = { duration_ms: 'Duration', total: 'Targets', updated: 'Time', size: 'Bytes',
  operation: 'Operation', status: 'Status', device: 'Device', type: 'Type' }
const tableColumn = createColumnHelper<Row>()
export function DataTable({ rows, fields, empty, action, extra }: {
  rows: Row[]; fields: string[]; empty: string; action?: (id: string) => void; extra?: (id: string) => ReactNode
}) {
  const columns = fields.map(field => tableColumn.accessor(row => row[field], {
    id: field,
    header: titles[field] ?? field,
    cell: cell => {
      const value = cell.getValue()
      if (value == null) return '—'
      if (field === 'updated') return new Date(String(value)).toLocaleString()
      if (field === 'status') return <span className={'badge ' + value}>{String(value)}</span>
      if (field === 'duration_ms') return String(value) + ' ms'
      return String(value)
    },
  }))
  const table = useReactTable({ data: rows, columns, getCoreRowModel: getCoreRowModel() })
  if (!rows.length) return <p className="empty">{empty}</p>
  return <div className="table-wrap"><table>
    <thead>{table.getHeaderGroups().map(group => <tr key={group.id}>{group.headers.map(header =>
      <th key={header.id}>{flexRender(header.column.columnDef.header, header.getContext())}</th>)}
      {action && <th>Actions</th>}</tr>)}</thead>
    <tbody>{table.getRowModel().rows.map(row => <tr key={row.original.id}>{row.getVisibleCells().map(cell =>
      <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>)}
      {action && <td><div className="row-actions"><button className="quiet" onClick={() => action(row.original.id)}>View</button>{extra?.(row.original.id)}</div></td>}
    </tr>)}</tbody>
  </table></div>
}

function Output({ title, body }: { title: string; body: string }) {
  const [copy, setCopy] = useState(false)
  return <details className="output-details">
    <summary>{title}</summary><button aria-label={'Copy ' + title} className="quiet copy" onClick={() =>
      navigator.clipboard.writeText(body).then(() => setCopy(true), () => setCopy(false))}>{copy ? <Check size={15}/> : <Copy size={15}/>} {copy ? 'Copied' : 'Copy'}</button>
    <pre className="output">{body}</pre>
  </details>
}

function Result({ name, result, preview }: { name: string; result: DeviceResult; preview: boolean }) {
  return <article className="result">
    <div className="result-title"><h3>{name}</h3><span className={'badge ' + result.status}>{result.status}</span></div>
    {result.error && <p className="error" role="alert">{result.error}</p>}{result.recovery && <p>{result.recovery}</p>}
    {result.commands && <pre className="command-preview">{result.commands.join('\n')}</pre>}
    {!preview && <div className="result-meta">
      <span>Execution <b>{result.execution}</b></span><span>Verification <b>{result.verification}</b></span>
      <span>Save <b>{result.save}</b></span><span>Persistence <b>{result.persistence}</b></span>
    </div>}
    {result.output && <Output title="IOS output" body={result.output}/>}
    {result.before && <Output title="Before" body={result.before}/>}
    {result.after && <Output title="After" body={result.after}/>}
  </article>
}

export function Console({ jobId, request, onClose, onDone, onConfirm, preview = false }: {
  jobId: string; request: Requester; onClose: () => void; onDone?: () => void;
  onConfirm?: (id: string) => void; preview?: boolean
}) {
  const [confirming, ask] = useState(false)
  const [used, setUsed] = useState(false)
  const tuning = useQuery({ queryKey: ['settings'], queryFn: () => request<{ refresh: number }>('/settings') })
  const query = useQuery({
    queryKey: ['job', jobId], queryFn: () => request<Job>('/jobs/' + jobId),
    refetchInterval: current => ['passed', 'failed', 'partial', 'cancelled'].includes(current.state.data?.status ?? '') ? false : tuning.data?.refresh ?? 1200,
  })
  const data = query.data
  const ended = data && ['passed', 'failed', 'partial', 'cancelled'].includes(data.status)
  useEffect(() => {
    if (ended && onDone) onDone()
    // A completed job should refresh its parent once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ended, jobId])
  return <section className="card job" aria-label={preview ? 'Command preview' : 'Job progress'}>
    <div className="section-header"><h2>{preview ? 'Command preview' : data?.operation || 'Job progress'}</h2>
      <button className="icon-button" aria-label="Close job output" disabled={!ended && !query.isError} onClick={onClose}><X size={17}/></button></div>
    <div className="padded stack">
      {query.isError ? <p className="error" role="alert">{query.error.message}</p> : <p role="status">
        {data ? Object.keys(data.results).length + ' / ' + data.total + ' devices · ' + data.status : 'Loading job…'}
      </p>}
      {data?.error && <p className="error" role="alert">{data.error}</p>}
      {Object.entries(data?.results ?? {}).map(([name, result]) => <Result key={name} name={name} result={result} preview={preview}/>)}
      {data?.confirmation && onConfirm && <Dialog open={confirming} onOpenChange={ask}>
        <DialogTrigger asChild><button className="primary" disabled={used}>Review and apply</button></DialogTrigger>
        <DialogContent>
          <DialogTitle>Apply {data.operation}?</DialogTitle>
          <DialogDescription>These commands change {data.total} device{data.total === 1 ? '' : 's'}. Each device is backed up first and saved after verification.</DialogDescription>
          <div className="toolbar"><DialogClose asChild><button>Cancel</button></DialogClose>
            <button className="primary" onClick={() => { if (data.confirmation) { setUsed(true); ask(false); onConfirm(data.confirmation) } }}>Apply change</button></div>
        </DialogContent>
      </Dialog>}
    </div>
  </section>
}

const fieldNames: Record<string, string> = {
  interface: 'Interface', address: 'IPv4 address / prefix', prefix: 'IPv4 network / prefix',
  next_hop: 'Next hop', vlan: 'VLAN ID', name: 'Name', description: 'Description',
  enabled: 'Administrative state', process: 'OSPF process', area: 'OSPF area',
  cost: 'OSPF cost', credential: 'Account secret',
}
const examples: Record<string, string> = { interface: 'Loopback220', address: '10.10.22.1/32',
  prefix: '10.10.80.0/24', next_hop: '10.0.12.2', name: 'LabName', description: 'Networking 2 demo' }
const numeric: Record<string, [number, number]> = { vlan: [2, 4094], process: [1, 65535], area: [0, 4294967295], cost: [1, 65535] }
const fieldValue = z.string().trim().min(1, 'Enter a value')

export function Workbench({ devices, request, onDone, focused = false }: {
  devices: Device[]; request: Requester; onDone: () => void; focused?: boolean
}) {
  const catalog = useQuery({ queryKey: ['catalog'], queryFn: () => request<Catalog>('/catalog') })
  const [selected, setSelected] = useState(() => focused ? devices.map(d => d.name) : [])
  const [category, setCategory] = useState('read')
  const [selectedAction, setAction] = useState('')
  const [job, setJob] = useState<{ id: string; preview: boolean }>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { register, handleSubmit, reset, setError: fieldError, formState } = useForm<Record<string, string>>()
  const values = catalog.data
  const compatibility = (roles: string[]) => devices.filter(device => roles.includes(device.role))
  const options = useMemo(() => {
    const catalogue = category === 'read' ? values?.reads : values?.changes
    return Object.entries(catalogue ?? {}).filter(([name, descriptor]) =>
      (category === 'read' || name.startsWith(category + '-')) &&
      devices.some(device => descriptor.roles.includes(device.role)) &&
      (selected.length === 0 || selected.every(name => devices.some(device => device.name === name && descriptor.roles.includes(device.role))))
    )
  }, [category, values, devices, selected])
  const operation = options.some(([name]) => name === selectedAction) ? selectedAction : options[0]?.[0] ?? ''
  const fields = category === 'read' ? [] : values?.changes[operation]?.fields ?? []
  const compat = compatibility((category === 'read' ? values?.reads[operation] : values?.changes[operation])?.roles ?? ['router', 'switch'])

  async function start(path: string, payload: unknown, preview: boolean) {
    setBusy(true); setError('')
    try {
      const result = await request<{ id: string }>(path, payload)
      setJob({ id: result.id, preview })
    } catch (failure) { setError(String(failure)) }
    finally { setBusy(false) }
  }
  const submit = handleSubmit(async input => {
    if (!selected.length) { setError('Select at least one device.'); return }
    if (!operation) { setError('Select a compatible operation.'); return }
    if (category === 'read') return start('/read', { devices: selected, resource: operation }, false)
    const change: Record<string, unknown> = { operation }
    for (const field of fields) {
      if (field === 'address' && selected.length > 1) {
        change.addresses = Object.fromEntries(selected.map(name => [name, input['address_' + name]?.trim()]))
        continue
      }
      const result = fieldValue.safeParse(input[field] || '')
      if (!result.success) { fieldError(field, { message: 'Enter a value' }); return }
      change[field] = field === 'enabled' ? result.data === 'true' : field in numeric ? Number(result.data) : result.data
    }
    await start('/operations/preview', { devices: selected, change }, true)
    if ('credential' in change) reset({ ...input, credential: '' })
  })
  return <div className="stack">
    <section className="card workbench">
      <div className="section-header"><h2>{focused ? 'Device operations' : 'Run an operation'}</h2><Terminal size={18}/></div>
      <form onSubmit={submit} className="padded stack">
        <fieldset disabled={busy || !!job}>
          <legend>Devices</legend>
          <div className="toolbar">{devices.map(device => <label className="check" key={device.name}>
            <input type="checkbox" checked={selected.includes(device.name)} onChange={event => {
              const next = event.target.checked ? [...selected, device.name] : selected.filter(name => name !== device.name)
              setSelected(next); reset()
            }}/>{device.name}</label>)}
            <button type="button" onClick={() => setSelected(compat.map(device => device.name))}>Select compatible</button>
          </div>
        </fieldset>
        <fieldset disabled={busy || !!job} className="stack"><legend>Operation</legend>
          <div className="toolbar">{['create', 'read', 'update', 'delete'].map(option =>
            <button className={category === option ? 'chosen' : ''} type="button" key={option} onClick={() => {
              setCategory(option); setAction(''); reset()
            }}>{option[0].toUpperCase() + option.slice(1)}</button>)}</div>
          <label>Action<select value={operation} onChange={event => { setAction(event.target.value); reset() }}>
            {!options.length && <option value="">No compatible action</option>}
            {options.map(([name]) => <option key={name} value={name}>{name.replaceAll('-', ' ')}</option>)}</select></label>
          <div className="form-grid">{fields.map(field => field === 'address' && selected.length > 1
            ? selected.map(name => <label key={name}>IPv4 address / prefix for {name}
              <input {...register('address_' + name)} required placeholder={examples.address}/></label>)
            : <label key={operation + field}>{fieldNames[field]}
            {field === 'enabled' ? <select {...register(field)}><option value="true">Enable</option><option value="false">Disable</option></select>
              : <input {...register(field)} required placeholder={examples[field]} autoComplete="off"
                  type={field === 'credential' ? 'password' : field in numeric ? 'number' : 'text'}
                  min={numeric[field]?.[0]} max={numeric[field]?.[1]}/>}
            {formState.errors[field]?.message && <small className="error">{formState.errors[field]?.message}</small>}</label>)}</div>
        </fieldset>
        {(error || catalog.error) && <p role="alert" className="error">{error || catalog.error?.message}</p>}
        <button className="primary" disabled={busy || !!job || !operation || !selected.length}>
          {busy ? 'Submitting…' : category === 'read' ? 'Read live state' : 'Preview commands'}
        </button>
      </form>
    </section>
    {job && <Console key={job.id} jobId={job.id} request={request} preview={job.preview}
      onClose={() => setJob(undefined)} onDone={job.preview ? undefined : onDone}
      onConfirm={confirmation => void start('/operations/execute', { confirmation }, false)}/>}
    {focused && <button className="quiet self-start" disabled={busy || !!job} onClick={() => void start('/backups', { devices: selected }, false)}><Archive size={16}/> Back up selected device</button>}
  </div>
}

import { lazy, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Archive, Download } from 'lucide-react'
import { toast } from 'sonner'
import { Console, DataTable, DeviceState, Workbench, type Backup, type Device, type Job } from './panels'
import { Empty, Illustration } from './Inventory'
import type { ResourceKind } from './Resources'
import { downloadFile, type Requester } from './api'

const Resources = lazy(() => import('./Resources'))

export function DeviceDetail({ device, request, onDone, initialView = 'Overview', test, backup, busy }: {
  device: Device; request: Requester; onDone: () => void; initialView?: string; test: () => void; backup: () => void; busy: boolean
}) {
  const [tab, setTab] = useState(initialView)
  const [job, setJob] = useState<string>()
  const [error, setError] = useState('')
  const [reading, setReading] = useState(false)
  const [change, setChange] = useState(false)
  const tabs = ['Overview', 'Interfaces', device.role === 'router' ? 'Routing' : 'VLANs', ...(device.device_type === 'linux' ? [] : ['Users']), 'Configuration', 'Activity']
  const resource: Record<string, ResourceKind> = { Interfaces: 'interfaces', VLANs: 'vlans', Routing: 'routes' }
  const records = useQuery({ queryKey: ['activity'], queryFn: ({ signal }) => request<Job[]>('/operations', undefined, undefined, false, signal), enabled: tab === 'Activity' })

  async function read(name: string) {
    setReading(true); setError('')
    try {
      setJob((await request<{ id: string }>('/read', { devices: [device.name], resource: name })).id)
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)) }
    finally { setReading(false) }
  }
  return <div className="stack">
    <div className="card padded device-hero"><Illustration name={device.role}/><div><h2>{device.name}</h2>
      <p><code>{device.host}:{device.port}</code> · {device.device_type === 'linux' ? 'Linux ' + device.role : device.role === 'router' ? 'IOSv router' : 'IOSvL2 switch'}</p>
      <div className="toolbar"><DeviceState device={device}/><small>{device.connectivity?.checked_at ? new Date(device.connectivity.checked_at).toLocaleString() : 'Awaiting SSH check'}</small></div></div>
      <div className="toolbar"><button disabled={busy} onClick={test}>Test SSH</button><button disabled={busy} onClick={backup}><Archive size={15}/> Back up</button></div></div>
    <nav className="toolbar device-tabs" aria-label="Device views">{tabs.map(name => <button key={name} className={tab === name ? 'chosen' : ''} aria-current={tab === name ? 'page' : undefined}
      onClick={() => { setTab(name); setError(''); setJob(undefined); setChange(false) }}>{name}</button>)}</nav>
    {tab === 'Overview' && <div className="card padded stack"><h2>Management</h2><div className="result-meta"><span>Interface <b>{device.management_interface}</b></span><span>SSH port <b>{device.port}</b></span>
      <span>OS version <b>{device.connectivity?.version || 'Unknown'}</b></span></div>
      <button onClick={() => setTab('Interfaces')}>Inspect live ports</button></div>}
    {resource[tab] && <Resources key={tab} kind={resource[tab]} devices={[device]} request={request} onDone={onDone} portOnly={tab === 'Interfaces'}/>}
    {tab === 'Configuration' && <div className="toolbar card padded">{['running', 'startup'].map(name => <button key={name} disabled={reading || !!job} onClick={() => void read(name)}>Read {name} configuration</button>)}</div>}
    {tab === 'Users' && <div className="toolbar card padded"><button disabled={reading || !!job} onClick={() => void read('users')}>Read local users</button><button onClick={() => setChange(!change)}>{change ? 'Close user operation' : 'Manage test users'}</button></div>}
    {change && tab === 'Users' && <Workbench devices={[device]} request={request} onDone={onDone} focused allowedActions={['create-user', 'delete-user']} initialAction="create-user"/>}
    {tab === 'Activity' && <section className="card padded">
      {records.error && <p role="alert" className="error">{records.error.message}</p>}
      <DataTable rows={(records.data || []).filter(item => Object.hasOwn(item.results, device.name))} fields={['operation', 'status', 'updated']} empty="No operations recorded for this device." action={setJob}/>
    </section>}
    {error && <p role="alert" className="error">{error}</p>}
    {job && <Console key={job} jobId={job} request={request} onDone={onDone} onClose={() => setJob(undefined)}/>}
  </div>
}
export function ActivityView({ request }: { request: Requester }) {
  const [opened, open] = useState<string>()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const query = useQuery({ queryKey: ['activity'], queryFn: ({ signal }) => request<Job[]>('/operations', undefined, undefined, false, signal) })
  const rows = (query.data ?? []).filter(item => (!status || item.status === status) &&
    (item.operation + ' ' + Object.keys(item.results).join(' ')).toLowerCase().includes(search.toLowerCase()))
    .map(item => ({ ...item, devices: Object.keys(item.results).join(', '),
      verification: [...new Set(Object.values(item.results).map(result => result.verification))].filter(Boolean).join(', '),
      save: [...new Set(Object.values(item.results).map(result => result.save))].filter(Boolean).join(', ') }))
  return <div className="stack"><section className="card padded stack">
    <div className="toolbar"><input aria-label="Search activity" placeholder="Search operations or devices" value={search} onChange={e => setSearch(e.target.value)}/>
      <select aria-label="Activity status" value={status} onChange={e => setStatus(e.target.value)}><option value="">All results</option>{['passed', 'failed', 'partial', 'cancelled', 'running'].map(name => <option key={name}>{name}</option>)}</select>
      <button disabled={!rows.length} onClick={() => downloadFile('operation-report.json', JSON.stringify(rows, null, 2), 'application/json')}><Download size={15}/> Export report</button>
      <button onClick={() => void query.refetch()}>Refresh</button></div>
    {query.error && <p role="alert" className="error">{query.error.message}</p>}
    {rows.length ? <DataTable rows={rows} fields={['operation', 'devices', 'status', 'verification', 'save', 'duration_ms', 'updated']} empty="" action={open}/> :
      <Empty picture="terminal" title={query.isPending ? 'Loading history…' : 'No matching operations'} action={<button onClick={() => { setSearch(''); setStatus('') }}>Clear filters</button>}/>}</section>
    {opened && <Console key={opened} jobId={opened} request={request} onClose={() => open(undefined)}/>}
  </div>
}

export function Backups({ request, devices, run, busy }: { request: Requester; devices: Device[]; run: (names: string[]) => void; busy: boolean }) {
  const [search, setSearch] = useState('')
  const [device, setDevice] = useState('')
  const [day, setDay] = useState('')
  const [picked, pick] = useState<string[]>([])
  const [base, setBase] = useState('')
  const [other, setOther] = useState('')
  const [doc, setDoc] = useState<{ title: string; text: string; diff: boolean }>()
  const [error, setError] = useState('')
  const [fetching, setFetching] = useState(false)
  const list = useQuery({ queryKey: ['backups'], queryFn: ({ signal }) => request<Backup[]>('/backups', undefined, undefined, false, signal) })
  const rows = list.data ?? []
  const shown = rows.filter(row => (!device || device === row.device) && (!day || row.updated.slice(0, 10) === day) &&
    (row.device + ' ' + row.type + ' ' + row.filename).toLowerCase().includes(search.toLowerCase()))
  async function load(first: string, second?: string, download = false) {
    setError(''); setFetching(true)
    try {
      const filename = rows.find(row => row.id === first)?.filename ?? 'configuration.txt'
      const text = await request<string>('/backups/' + first + (second ? '/compare/' + second : download ? '?download=true' : ''), undefined, undefined, true)
      if (download) downloadFile(filename, text)
      else setDoc({ title: second ? 'Configuration diff' : filename, text, diff: Boolean(second) })
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)) }
    finally { setFetching(false) }
  }
  const choices = rows.map(row => <option key={row.id} value={row.id}>{row.device} · {new Date(row.updated).toLocaleString()}</option>)
  return <div className="stack">
    <section className="card padded stack">
      <div className="toolbar"><input aria-label="Filter backups" placeholder="Search backups" value={search} onChange={e => setSearch(e.target.value)}/>
        <select aria-label="Filter backup device" value={device} onChange={e => setDevice(e.target.value)}><option value="">All devices</option>{devices.map(d => <option key={d.name}>{d.name}</option>)}</select>
        <input type="date" aria-label="Filter backup date (UTC)" value={day} onChange={e => setDay(e.target.value)}/><button onClick={() => void list.refetch()}>Refresh</button></div>
      <div className="toolbar">{devices.map(d => <label key={d.name} className="check"><input type="checkbox" checked={picked.includes(d.name)} onChange={() => pick(picked.includes(d.name) ? picked.filter(name => name !== d.name) : [...picked, d.name])}/>{d.name}</label>)}
        <button className="primary" disabled={busy || !devices.length} onClick={() => run(picked.length ? picked : devices.map(d => d.name))}>{picked.length ? 'Back up selected devices' : 'Back up all devices'}</button></div>
      {(error || list.error) && <p role="alert" className="error">{error || list.error?.message}</p>}
      {shown.length ? <DataTable rows={shown} fields={['device', 'type', 'size', 'job', 'updated']} empty="" action={id => void load(id)}
        extra={id => <button disabled={fetching} onClick={() => void load(id, undefined, true)}>Download</button>}/> :
        <Empty picture="configuration-backup" title={list.isPending ? 'Loading backups…' : 'No matching backups'}
          action={<button onClick={() => { setSearch(''); setDevice(''); setDay('') }}>Clear filters</button>}/>}
      {rows.length > 0 && <div className="toolbar"><label>Earlier backup<select value={base} onChange={e => setBase(e.target.value)}><option value="">Select backup</option>{choices}</select></label>
        <label>Later backup<select value={other} onChange={e => setOther(e.target.value)}><option value="">Select backup</option>{choices}</select></label>
        <button disabled={fetching || !base || !other || base === other} onClick={() => void load(base, other)}>Compare</button></div>}
    </section>
    {doc && <section className="card padded stack"><div className="toolbar"><h2>{doc.title}</h2><button onClick={() => void navigator.clipboard.writeText(doc.text).then(() => toast.success('Copied sanitized configuration'), () => toast.error('Clipboard unavailable'))}>Copy</button>
      <button onClick={() => setDoc(undefined)}>Close</button></div>
      <pre className="output diff-output">{doc.text ? doc.text.split('\n').map((line, index) => <span key={index} className={doc.diff ? line.startsWith('+') ? 'diff-add' : line.startsWith('-') ? 'diff-remove' : '' : ''}>{line + '\n'}</span>) : 'No differences.'}</pre></section>}
  </div>
}

export type Settings = { timeout: number; workers: number; refresh: number; backup_directory: string; inventory: string; ssh_keys_ready: boolean }
export function Preferences({ request, theme, switchTheme, restart }: { request: Requester; theme: string; switchTheme: () => void; restart: () => void }) {
  const [message, setMessage] = useState('')
  const [working, setWorking] = useState(false)
  const cache = useQueryClient()
  const query = useQuery({ queryKey: ['settings'], queryFn: ({ signal }) => request<Settings>('/settings', undefined, undefined, false, signal) })
  const value = query.data
  return <div className="preferences-grid">
    <section className="card padded stack"><h2>Appearance</h2><p>{theme === 'dark' ? 'Dark theme' : 'Light theme'}</p><button onClick={switchTheme}>Switch theme</button></section>
    <section className="card padded stack"><h2>Tutorials</h2><p>Resume or restart setup guidance.</p><button onClick={restart}>Restart onboarding</button></section>
    <section className="card padded stack"><h2>Workflow storage</h2><p>Workflow definitions are saved in this browser. Account secrets are cleared after execution and excluded from saved workflows.</p></section>
    <section className="card padded stack"><h2>Local data</h2>
      {value ? <><div><b>Inventory</b><p className="path">{value.inventory}</p></div><div><b>Backup directory</b><p className="path">{value.backup_directory}</p></div><p>SSH host key file · {value.ssh_keys_ready ? 'Present' : 'Missing'}</p></> : <p>Waiting for backend settings.</p>}</section>
    <section className="card padded stack"><h2>Network connectivity</h2>
      {!value ? <p role="status">{query.error?.message || 'Loading settings…'}</p> :
        <form className="stack" onSubmit={async event => {
          event.preventDefault()
          const values = new FormData(event.currentTarget)
          setWorking(true)
          try {
            await request('/settings', Object.fromEntries(['timeout', 'workers', 'refresh'].map(key => [key, Number(values.get(key))])), 'PUT')
            await cache.invalidateQueries({ queryKey: ['settings'] })
            setMessage('Settings saved.'); toast.success('Settings saved')
          } catch (failure) { setMessage(failure instanceof Error ? failure.message : String(failure)) }
          finally { setWorking(false) }
        }}>
          <label>SSH timeout in seconds<input name="timeout" type="number" min="3" max="30" defaultValue={value.timeout} required/></label>
          <label>Workers per job<input name="workers" type="number" min="2" max="5" defaultValue={value.workers} required/></label>
          <label>Job polling interval in milliseconds<input name="refresh" type="number" min="750" max="10000" defaultValue={value.refresh} required/></label>
          <button className="primary" disabled={working}>Save settings</button>{message && <p role="status">{message}</p>}
        </form>}</section>
    <section className="card padded stack"><h2>About</h2><p>Network Automation · Netmiko lab console. The FastAPI service is bound to this computer.</p></section>
  </div>
}

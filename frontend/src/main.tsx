import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { Activity, Archive, ChevronRight, CircleHelp, House, Moon, Network, Router, Server, Settings2, Sun, Terminal, Waypoints } from 'lucide-react'
import { Console, DataTable, DeviceState, LabMap, Workbench, type Backup, type Device, type Job } from './panels'
import './styles.css'

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } })

function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem('operator-key') ?? '')
  const [page, setPage] = useState('Overview')
  const [selected, setSelected] = useState<string>()
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'light')
  const [error, setError] = useState('')
  const [job, setJob] = useState<string>()
  document.documentElement.dataset.theme = theme

  async function request<T>(path: string, data?: unknown, method = 'POST', raw = false): Promise<T> {
    const res = await fetch('/api' + path, {
      method: data === undefined ? 'GET' : method,
      headers: { Authorization: 'Bearer ' + token, ...(data === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: data === undefined ? undefined : JSON.stringify(data),
    })
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Local service unavailable')
    return (raw ? await res.text() : await res.json()) as T
  }

  const snapshot = useQuery({
    queryKey: ['dashboard', token], queryFn: () => request<{ devices: Device[]; operations: Job[]; backups: Backup[] }>('/dashboard'),
    enabled: Boolean(token),
  })
  const data = snapshot.data
  const devices = data?.devices ?? []
  const names = devices.map(device => device.name)
  const own = devices.find(device => device.name === selected)

  function navigate(next: string) {
    setPage(next)
    setError('')
  }
  function openDevice(name: string) {
    setSelected(name)
    navigate('Device')
  }
  async function run(path: string, target: string[]) {
    try {
      setError('')
      const result = await request<{ id: string }>(path, { devices: target })
      setJob(result.id)
    } catch (failure) { setError(String(failure)) }
  }
  function access(value: string) {
    setToken(value)
    if (value) sessionStorage.setItem('operator-key', value)
    else sessionStorage.removeItem('operator-key')
  }

  const navigation = [
    ['Overview', House], ['Topology', Waypoints], ['Devices', Server],
    ['Operations', Terminal], ['Backups', Archive], ['Activity', Activity], ['Settings', Settings2],
  ] as const

  return <div className="shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-icon"><Network size={21}/></span><span>Network<br/>Automation</span></div>
      <nav aria-label="Main navigation">{navigation.map(([name, Icon]) =>
        <button key={name} className={page === name || page === 'Device' && name === 'Devices' ? 'active' : ''}
          onClick={() => navigate(name)}><Icon size={18}/><span>{name}</span></button>)}</nav>
      <div className="sidebar-bottom"><span className="host-dot"/> Host-only lab</div>
    </aside>
    <main>
      <div className="topbar"><span><Router size={17}/> Lab console <ChevronRight size={13}/> {page === 'Device' ? selected : page}</span>
        <div className="top-actions">
          {token && <button className="quiet sign-out" onClick={() => access('')}>Lock console</button>}
          <button className="icon-button" aria-label={theme === 'dark' ? 'Use light mode' : 'Use dark mode'} onClick={() => {
            const next = theme === 'dark' ? 'light' : 'dark'; localStorage.setItem('theme', next); setTheme(next)
          }}>{theme === 'dark' ? <Sun size={18}/> : <Moon size={18}/>}</button>
        </div>
      </div>
      <div className="content">
        {!token || snapshot.isError ? <section className="locked card">
          <span className="lock-mark"><Network size={26}/></span><h1>Unlock the lab console</h1>
          <p>Use the operator key from the local .api-token file.</p>
          {snapshot.isError && <p role="alert" className="error">{snapshot.error.message}</p>}
          <form onSubmit={event => {
            event.preventDefault()
            const value = new FormData(event.currentTarget).get('key')
            if (value) access(String(value).trim())
          }}>
            <label>Operator key<input name="key" type="password" required minLength={32} autoComplete="off"/></label>
            <button className="primary">Unlock</button>
          </form>
        </section> : snapshot.isPending ? <p role="status">Loading inventory…</p> : <>
          <div className="heading"><div><h1>{page === 'Device' ? selected : page}</h1>
            {page === 'Overview' && <p>Cisco IOS lab · 192.168.56.0/24</p>}
          </div>
          {(page === 'Overview' || page === 'Devices') && <button className="primary" disabled={!names.length || !!job}
            onClick={() => void run('/devices/test', names)}><Activity size={16}/> Test connections</button>}
          {page === 'Device' && own && <button onClick={() => void run('/backups', [own.name])} disabled={!!job}><Archive size={16}/> Create backup</button>}
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          {job && <Console jobId={job} request={request} onClose={() => setJob(undefined)} onDone={() => void snapshot.refetch()}/>}
          {page === 'Overview' && <>
            <div className="metrics">{[
              ['Inventory', devices.length, Server], ['Reachable', devices.filter(d => d.connectivity?.reachable).length, Activity],
              ['Unreachable', devices.filter(d => d.connectivity?.reachable === false).length, CircleHelp],
              ['Pending check', devices.filter(d => !d.connectivity).length, Waypoints],
            ].map(([label, count, Icon]) => {
              const Component = Icon as typeof Server
              return <div className="card metric" key={String(label)}><span>{String(label)}</span><Component size={17}/><strong>{String(count)}</strong></div>
            })}</div>
            <div className="overview-grid">
              <section className="card map-card"><div className="section-header"><h2>Management topology</h2><button className="quiet" onClick={() => navigate('Topology')}>Open topology <ChevronRight size={15}/></button></div>
                <LabMap devices={devices} open={openDevice} compact/></section>
              <section className="card inventory-card"><div className="section-header"><h2>Devices</h2><button className="quiet" onClick={() => navigate('Devices')}>View all <ChevronRight size={15}/></button></div>
                <div className="device-mini">{devices.map(device => <button key={device.name} onClick={() => openDevice(device.name)}>
                  {device.role === 'router' ? <Router size={19}/> : <Network size={19}/>}
                  <span><b>{device.name}</b><small>{device.host}</small></span><DeviceState device={device}/>
                </button>)}</div>
              </section>
            </div>
            <div className="overview-grid bottom"><section className="card"><div className="section-header"><h2>Recent activity</h2><button className="quiet" onClick={() => navigate('Activity')}>View all <ChevronRight size={15}/></button></div>
              <div className="padded"><DataTable rows={data?.operations ?? []} fields={['operation', 'status', 'updated']} empty="No operations recorded."/></div></section>
              <section className="card"><div className="section-header"><h2>Latest backups</h2><button className="quiet" onClick={() => navigate('Backups')}>View all <ChevronRight size={15}/></button></div>
              <div className="padded"><DataTable rows={data?.backups ?? []} fields={['device', 'type', 'updated']} empty="No backups recorded."/></div></section></div>
          </>}
          {page === 'Topology' && <section className="card map-card"><div className="section-header"><h2>Configured links</h2><span>Device badges show the last SSH check.</span></div><LabMap devices={devices} open={openDevice}/></section>}
          {page === 'Devices' && <section className="card padded"><div className="table-wrap"><table><thead><tr>
            {['Device', 'Role', 'Management IP', 'Port', 'Connection', 'Last checked', 'IOS version'].map(field => <th key={field}>{field}</th>)}
            </tr></thead><tbody>{devices.map(device => <tr key={device.name}>
              <td><button className="quiet device-link" onClick={() => openDevice(device.name)}>{device.name}</button></td>
              <td>{device.role}</td><td>{device.host}</td><td>{device.port}</td>
              <td><DeviceState device={device}/></td><td>{device.connectivity?.checked_at ? new Date(device.connectivity.checked_at).toLocaleString() : '—'}</td>
              <td>{device.connectivity?.version || '—'}</td>
            </tr>)}</tbody></table></div></section>}
          {page === 'Operations' && <Workbench devices={devices} request={request} onDone={() => void snapshot.refetch()}/>}
          {page === 'Device' && own && <DeviceDetail key={own.name} device={own} request={request}
            onDone={() => void snapshot.refetch()}/>}
          {page === 'Activity' && <ActivityView request={request}/>}
          {page === 'Backups' && <Backups request={request} devices={devices} run={target => run('/backups', target)} busy={!!job}/>}
          {page === 'Settings' && <Preferences request={request}/>}
        </>}
      </div>
    </main>
  </div>
}

export type Requester = <T>(path: string, data?: unknown, method?: string, raw?: boolean) => Promise<T>

function DeviceDetail({ device, request, onDone }: { device: Device; request: Requester; onDone: () => void }) {
  const [tab, setTab] = useState('Overview')
  const [job, setJob] = useState<string>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const operations: Record<string, string[]> = {
    Interfaces: ['interfaces', 'descriptions'],
    [device.role === 'router' ? 'Routing' : 'VLANs']: device.role === 'router' ? ['routes', 'ospf'] : ['vlans'],
    Users: ['users'],
    Configuration: ['running', 'startup'],
  }
  const activity = useQuery({ queryKey: ['activity'], queryFn: () => request<Job[]>('/operations'), enabled: tab === 'Activity' })

  async function read(resource: string) {
    setBusy(true); setError('')
    try {
      const record = await request<{ id: string }>('/read', { devices: [device.name], resource })
      setJob(record.id)
    } catch (failure) { setError(String(failure)) }
    finally { setBusy(false) }
  }

  return <div className="stack">
    <section className="card padded stack">
      <nav className="toolbar" aria-label="Device views">{['Overview', ...Object.keys(operations), 'Activity'].map(name =>
        <button key={name} className={tab === name ? 'chosen' : ''} aria-current={tab === name ? 'page' : undefined}
          onClick={() => { setTab(name); setError(''); setJob(undefined) }}>{name}</button>)}</nav>
      {tab === 'Overview' && <div className="result-meta">
        <DeviceState device={device}/><span>Management <b>{device.host}:{device.port}</b></span>
        <span>Interface <b>{device.management_interface}</b></span><span>Role <b>{device.role}</b></span>
      </div>}
      {operations[tab] && <div className="toolbar">{operations[tab].map(resource =>
        <button className="primary" key={resource} disabled={busy || !!job} onClick={() => void read(resource)}>
          Read {resource === 'running' || resource === 'startup' ? resource + ' config' : resource}
        </button>)}</div>}
      {tab === 'Activity' && <DataTable rows={(activity.data || []).filter(item => Object.hasOwn(item.results, device.name))}
        fields={['operation', 'status', 'updated']} empty="No operations for this device." action={setJob}/>}
      {error && <p role="alert" className="error">{error}</p>}
    </section>
    {job && <Console key={job} jobId={job} request={request} onDone={onDone} onClose={() => setJob(undefined)}/>}
    <Workbench devices={[device]} request={request} onDone={onDone} focused/>
  </div>
}

function ActivityView({ request }: { request: Requester }) {
  const [opened, open] = useState<string>()
  const query = useQuery({ queryKey: ['activity'], queryFn: () => request<Job[]>('/operations') })
  return <div className="stack"><section className="card padded">{query.error && <p role="alert" className="error">{query.error.message}</p>}
    <DataTable rows={query.data ?? []} fields={['operation', 'status', 'total', 'duration_ms', 'updated']} empty="No operations recorded."
      action={id => open(id)}/></section>
    {opened && <Console key={opened} jobId={opened} request={request} onClose={() => open(undefined)}/>}
  </div>
}

function Backups({ request, devices, run, busy }: { request: Requester; devices: Device[]; run: (names: string[]) => void; busy: boolean }) {
  const [search, setSearch] = useState('')
  const [earlier, setEarlier] = useState('')
  const [later, setLater] = useState('')
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const list = useQuery({ queryKey: ['backups'], queryFn: () => request<Backup[]>('/backups'), refetchOnMount: 'always',
    refetchInterval: busy ? 1200 : false })
  const rows = list.data ?? []
  async function show(path: string, filename?: string) {
    try {
      setError('')
      const output = await request<string>(path, undefined, undefined, true)
      if (!filename) { setText(output || 'No differences.'); return }
      const anchor = document.createElement('a')
      anchor.href = URL.createObjectURL(new Blob([output], { type: 'text/plain' }))
      anchor.download = filename; anchor.click(); setTimeout(() => URL.revokeObjectURL(anchor.href), 1000)
    } catch (failure) { setError(String(failure)) }
  }
  return <div className="stack"><section className="card padded stack">
    <div className="toolbar"><input aria-label="Filter backups" placeholder="Filter backups" value={search} onChange={event => setSearch(event.target.value)}/>
      <button className="primary" disabled={busy || !devices.length} onClick={() => run(devices.map(d => d.name))}>Back up all devices</button></div>
    {(error || list.error) && <p role="alert" className="error">{error || list.error?.message}</p>}
    <DataTable rows={rows.filter(row => [row.device, row.type, row.filename].join(' ').toLowerCase().includes(search.toLowerCase()))}
      fields={['device', 'type', 'size', 'updated']} empty="No matching backups."
      action={id => void show('/backups/' + id)} extra={id => <button onClick={() => void show('/backups/' + id + '?download=true', rows.find(row => row.id === id)?.filename)}>Download</button>}/>
    <div className="toolbar"><label>Earlier backup<select value={earlier} onChange={event => setEarlier(event.target.value)}><option value="">Select backup</option>{rows.map(row => <option key={row.id} value={row.id}>{row.device} · {new Date(row.updated).toLocaleString()}</option>)}</select></label>
      <label>Later backup<select value={later} onChange={event => setLater(event.target.value)}><option value="">Select backup</option>{rows.map(row => <option key={row.id} value={row.id}>{row.device} · {new Date(row.updated).toLocaleString()}</option>)}</select></label>
      <button disabled={!earlier || !later || earlier === later} onClick={() => void show('/backups/' + earlier + '/compare/' + later)}>Compare</button></div>
    </section>{text && <pre className="output">{text}</pre>}</div>
}

function Preferences({ request }: { request: Requester }) {
  const [message, setMessage] = useState('')
  const query = useQuery({ queryKey: ['settings'], queryFn: () => request<{ timeout: number; workers: number; refresh: number; backup_directory: string; inventory: string; ssh_keys_ready: boolean }>('/settings') })
  if (!query.data) return <p role="status">{query.error?.message || 'Loading settings…'}</p>
  const value = query.data
  return <form className="card padded stack settings" onSubmit={async event => {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    try {
      await request('/settings', Object.fromEntries(['timeout', 'workers', 'refresh'].map(key => [key, Number(values.get(key))])), 'PUT')
      setMessage('Settings saved.')
    } catch (failure) { setMessage(String(failure)) }
  }}>
    <label>SSH timeout in seconds<input name="timeout" type="number" min="3" max="30" defaultValue={value.timeout} required/></label>
    <label>Workers per job<input name="workers" type="number" min="2" max="5" defaultValue={value.workers} required/></label>
    <label>Job refresh interval in milliseconds<input name="refresh" type="number" min="750" max="10000" defaultValue={value.refresh} required/></label>
    <div><b>Inventory file</b><p className="path">{value.inventory}</p></div>
    <div><b>Backup directory</b><p className="path">{value.backup_directory}</p></div>
    <div><b>SSH host key file</b><p>{value.ssh_keys_ready ? 'Present' : 'Missing'}</p></div>
    <button className="primary">Save settings</button>{message && <p role="status">{message}</p>}
  </form>
}

createRoot(document.getElementById('root')!).render(<StrictMode><QueryClientProvider client={queryClient}><App/></QueryClientProvider></StrictMode>)

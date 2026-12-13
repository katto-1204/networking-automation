import { lazy, StrictMode, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { Activity, Archive, ArrowUpRight, BookOpen, ClipboardList, House, Layers3, Moon, Network, PanelLeftClose, PanelLeftOpen, Radio, Route, Search, Server, Settings2, Sun, Terminal, Waypoints, Workflow } from 'lucide-react'
import { Toaster, toast } from 'sonner'
import { client, ApiError } from './api'
import { Console, DataTable, DeviceState, Workbench, type Backup, type Device, type Job } from './panels'
import { Empty, Illustration, Inventory } from './Inventory'
import { ActivityView, Backups, DeviceDetail, Preferences, type Settings } from './WorkspaceViews'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './components/ui/dialog'
import { readTour, rememberTour, Tour, helpTopics } from './guide'
import { savedWorkflows } from './workflow'
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import './styles.css'
import './workspace.css'
import { Monitor } from './Monitor'

const Topology = lazy(() => import('./Topology'))
const Automation = lazy(() => import('./Automation'))
const Help = lazy(() => import('./Help'))
const Resources = lazy(() => import('./Resources'))
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } })
type NavItem = readonly [string, string, typeof House]
const navGroups: readonly { label: string; items: readonly NavItem[] }[] = [
  {
    label: 'Monitor & Map',
    items: [
      ['Overview', 'Overview', House],
      ['Monitor', 'Live monitoring', Activity],
      ['Topology', 'Network Topology', Waypoints],
    ],
  },
  {
    label: 'Network Inventory',
    items: [
      ['Devices', 'Devices', Server],
      ['Interfaces', 'Interfaces', Radio],
      ['VLANs', 'VLANs', Layers3],
      ['Routing', 'Routing', Route],
    ],
  },
  {
    label: 'Changes & Backups',
    items: [
      ['Operations', 'Operations', Terminal],
      ['Automation', 'Automation', Workflow],
      ['Backups', 'Configuration Backups', Archive],
    ],
  },
  {
    label: 'Audit & System',
    items: [
      ['Activity', 'Activity', ClipboardList],
      ['Help', 'Help', BookOpen],
      ['Settings', 'Settings', Settings2],
    ],
  },
]
const navigation: NavItem[] = navGroups.flatMap(group => [...group.items])
const pageDescriptions: Record<string, string> = {
  Monitor: 'Live CPU, memory, interface states, and OSPF neighbors sampled every 5 seconds.',
  Topology: 'Interactive lab map. Click any router or switch to inspect status or run an action.',
  Devices: 'All managed lab devices. Test SSH login, take backups, or open a device view.',
  Interfaces: 'Read live IP addresses, descriptions, and link states on your devices.',
  VLANs: 'Inspect, create, rename, or remove VLANs on the Linux bridge switch (SW1).',
  Routing: 'View active routing tables and manage static routes or OSPF advertisements.',
  Operations: 'Select devices, preview commands, review carefully, and apply changes safely.',
  Automation: 'Build and run repeatable multi-step workflows across lab devices.',
  Backups: 'Inspect, download, or compare pre-change and manual configuration backups.',
  Activity: 'Complete history of SSH tests, reads, backups, and configuration changes.',
  Help: 'Guided tours, searchable topics, and how all system components connect.',
  Settings: 'Adjust theme, SSH timeout, worker count, and view local inventory paths.',
}
const pageName = (page: string) => navigation.find(item => item[0] === page)?.[1] || page
type Dashboard = { devices: Device[]; operations: Job[]; backups: Backup[] }
type LabCheck = { checked: string; eve: boolean; devices: { name: string; answered: boolean; pinned: boolean | null; configured: boolean }[] }

function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem('operator-key') ?? '')
  const [page, setPage] = useState('Overview')
  const [selected, setSelected] = useState<{ name: string; view?: string }>()
  const [operation, setOperation] = useState<{ action: string; target?: string; seq: number }>()
  const [workflow, setWorkflow] = useState('')
  const [theme, setTheme] = useState<'dark' | 'light'>(() => localStorage.getItem('theme') === 'light' ? 'light' : 'dark')
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('netops-sidebar') === 'collapsed')
  const [error, setError] = useState('')
  const [job, setJob] = useState<string>()
  const [submitting, setSubmitting] = useState(false)
  const [palette, setPalette] = useState(false)
  const [search, setSearch] = useState('')
  const [cursor, setCursor] = useState(0)
  const [tour, setTour] = useState<number>()
  const [resume, setResume] = useState(readTour)
  const [walk, setWalk] = useState<number>()
  const request = useMemo(() => client(token), [token])
  const activeSubmission = useRef(false)
  const shownTourForToken = useRef('')
  const dashboard = useQuery({
    queryKey: ['dashboard', token], queryFn: ({ signal }) => request<Dashboard>('/dashboard', undefined, undefined, false, signal),
    enabled: Boolean(token),
  })
  const health = useQuery({ queryKey: ['health'], queryFn: ({ signal }) => request<{ status: string }>('/health', undefined, undefined, false, signal), staleTime: 30000 })
  const available = Boolean(token && dashboard.data)
  const lab = useQuery({ queryKey: ['lab-check', token], enabled: false,
    queryFn: ({ signal }) => request<LabCheck>('/lab-check', undefined, undefined, false, signal) })
  const report = lab.isError || lab.isFetching ? undefined : lab.data
  const config = useQuery({ queryKey: ['settings'], queryFn: ({ signal }) => request<Settings>('/settings', undefined, undefined, false, signal), enabled: available })
  const data = dashboard.data
  const devices = data?.devices ?? []
  const linux = devices[0]?.device_type === "linux"
  const names = devices.map(device => device.name)
  const own = devices.find(device => device.name === selected?.name)
  const reachable = devices.filter(device => device.connectivity?.reachable).length
  const busy = submitting || Boolean(job)
  useEffect(() => { document.documentElement.dataset.theme = theme }, [theme])
  useEffect(() => {
    if (!available) {
      if (!token) shownTourForToken.current = ''
      return
    }
    if (shownTourForToken.current !== token) {
      shownTourForToken.current = token
      setWalk(undefined)
      setTour(0)
    }
  }, [available, token])
  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && available) {
        event.preventDefault(); setPalette(value => !value); setSearch(''); setCursor(0)
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [available])
  function navigate(next: string) {
    setPage(next); setError('')
    if (next !== 'Operations') setOperation(undefined)
    if (next !== 'Automation') setWorkflow('')
  }
  function openDevice(name: string, view?: string) { setSelected({ name, view }); navigate('Device') }
  function openOperation(action: string, target?: string) { navigate('Operations'); setOperation({ action, target, seq: Date.now() }) }
  function refresh() {
    void dashboard.refetch()
    void queryClient.invalidateQueries({ queryKey: ['activity'] })
    void queryClient.invalidateQueries({ queryKey: ['backups'] })
  }
  async function run(path: string, target: string[]) {
    if (!target.length || activeSubmission.current || job) return
    activeSubmission.current = true
    setSubmitting(true); setError('')
    try {
      const result = await request<{ id: string }>(path, { devices: target })
      setJob(result.id)
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); toast.error('Job could not be submitted') }
    finally { activeSubmission.current = false; setSubmitting(false) }
  }
  function access(value: string) {
    if (value === token && value) { void dashboard.refetch(); return }
    void queryClient.cancelQueries()
    queryClient.clear()
    setJob(undefined); setToken(value)
    if (value) sessionStorage.setItem('operator-key', value)
    else sessionStorage.removeItem('operator-key')
  }
  function switchTheme() {
    const next = theme === 'dark' ? 'light' : 'dark'
    localStorage.setItem('theme', next); setTheme(next)
  }
  function startTour(step: number) { setWalk(undefined); setTour(step); setResume(step); rememberTour(step) }
  const paletteEntries = palette ? [
    ...navigation.map(([key, label]) => ({ label, group: 'Page', action: () => { navigate(key); if (key === 'Operations') setOperation(undefined); if (key === 'Automation') setWorkflow('') } })),
    ...devices.map(device => ({ label: device.name + ' · ' + device.host, group: 'Device', action: () => openDevice(device.name) })),
    { label: 'Test all connections', group: 'Action', action: () => void run('/devices/test', names) },
    { label: 'Create loopback', group: 'Action', action: () => openOperation('create-loopback') },
    { label: 'Create VLAN', group: 'Action', action: () => openOperation('create-vlan') },
    { label: 'Create static route', group: 'Action', action: () => openOperation('create-route') },
    ...savedWorkflows().map(item => ({ label: item.name, group: 'Workflow', action: () => { navigate('Automation'); setWorkflow(item.id) } })),
    ...helpTopics.map((item, index) => ({ label: item.title, group: 'Help topic', action: () => { setWalk(index); navigate(item.page) } })),
  ].filter(entry => (entry.label + ' ' + entry.group).toLowerCase().includes(search.toLowerCase())).slice(0, search ? 16 : 9) : []
  const launch = (action: () => void) => { setPalette(false); action() }
  const rejected = dashboard.error instanceof ApiError && dashboard.error.status === 401
  const title = page === 'Device' ? selected?.name : pageName(page)

  return <><Toaster theme={theme} position="bottom-right" richColors/>
  <div className={'shell' + (collapsed ? ' collapsed' : '')}>
    <aside className="sidebar">
      <div className="brand"><span className="brand-icon"><Network size={20}/></span><span>Network<br/>Automation</span></div>
      <nav aria-label="Main navigation">{navGroups.map(group => <div className="nav-group" key={group.label}>
        <span className="nav-group-label">{group.label}</span>
        {group.items.map(([name, label, Icon]) => <button key={name}
          title={label} aria-label={label} aria-current={page === name || page === 'Device' && name === 'Devices' ? 'page' : undefined}
          className={page === name || page === 'Device' && name === 'Devices' ? 'active' : ''}
          onClick={() => { navigate(name); if (name === 'Operations') setOperation(undefined); if (name === 'Automation') setWorkflow('') }}><Icon size={17}/><span>{label}</span></button>)}
      </div>)}</nav>
      <div className="sidebar-bottom"><span className={'host-dot ' + (health.data?.status === 'ready' ? 'good' : '')}/><span>{health.data?.status === 'ready' ? 'Local API online' : health.isError ? 'Local API unavailable' : 'Checking local API'}</span></div>
      <button className="side-toggle" title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => {
        setCollapsed(!collapsed); localStorage.setItem('netops-sidebar', !collapsed ? 'collapsed' : 'expanded')
      }}>{collapsed ? <PanelLeftOpen size={17}/> : <PanelLeftClose size={17}/>}<span>Collapse</span></button>
    </aside>
    <main>
      <header className="topbar"><span className="workspace-name"><Network size={16}/> <b>{title}</b></span>
        <div className="top-actions">
          {available && <><button className="global-search" aria-label="Search and commands" onClick={() => { setSearch(''); setCursor(0); setPalette(true) }}><Search size={16}/><span>Search</span><kbd>Ctrl K</kbd></button>
            <button className="icon-button top-shortcut" title="Help" aria-label="Open help" onClick={() => navigate('Help')}><BookOpen size={16}/></button>
            <button className="icon-button top-shortcut" title="Settings" aria-label="Open settings" onClick={() => navigate('Settings')}><Settings2 size={16}/></button></>}
          {token && <button className="quiet sign-out" onClick={() => access('')}>Lock console</button>}
          <button className="icon-button" title={theme === 'dark' ? 'Use light mode' : 'Use dark mode'} aria-label={theme === 'dark' ? 'Use light mode' : 'Use dark mode'} onClick={switchTheme}>{theme === 'dark' ? <Sun size={17}/> : <Moon size={17}/>}</button>
        </div>
      </header>
      <div className={'content ' + (page === 'Topology' || page === 'Automation' ? 'canvas-page' : '')}>
        {!token || rejected ? <section className="locked card">
          <Illustration name="ssh-connection"/><h1>Unlock the lab console</h1>
          <p>Paste the operator key from the local <code>.api-token</code> file.</p>
          {rejected && <p role="alert" className="error">The key was rejected. Copy the current key and try again.</p>}
          <form onSubmit={event => { event.preventDefault(); const key = new FormData(event.currentTarget).get('key'); if (key) access(String(key).trim()) }}>
            <label>Operator key<input name="key" type="password" required minLength={32} autoComplete="off"/></label><button className="primary">Unlock</button>
          </form>
        </section> : !data && dashboard.isError ? <Empty picture="connection-error" title="Console unavailable" detail={dashboard.error.message} action={<button onClick={() => { void dashboard.refetch(); void health.refetch() }}>Retry connection</button>}/> :
          !data ? <p role="status">Loading inventory…</p> : <>
          <div className="heading"><div><h1>{title}</h1>{page === 'Overview' ? <p className="page-subtitle">{linux ? 'Containerlab · Linux' : 'Cisco IOS lab'} <span className="quiet-dot">·</span> <code>{linux ? '172.31.56.0/24' : '192.168.56.0/24'}</code> <span className="quiet-dot">·</span> Check lab health, SSH status, and recent changes.</p> : pageDescriptions[page] ? <p className="page-subtitle">{pageDescriptions[page]}</p> : null}</div>
            <div className="toolbar heading-actions">
              {page === 'Overview' && <><button onClick={() => openOperation('create-loopback')}><span>Create resource</span></button><button className="primary" data-tour="connection-test" disabled={!names.length || busy} onClick={() => void run('/devices/test', names)}><Activity size={16}/> Test connections</button></>}
              {page === 'Topology' && <button onClick={() => { setWalk(3); setTour(undefined) }}>Topology guide</button>}
            </div>
          </div>
          {(error || (dashboard.isError && !rejected)) && <p className="error" role="alert">{error || dashboard.error?.message}</p>}
          {job && <Console key={job} jobId={job} request={request} onClose={() => setJob(undefined)} onDone={refresh}/>}
          <Suspense fallback={<p role="status">Loading workspace…</p>}>
          {page === 'Monitor' && (linux ? <Monitor request={request}/> : <p>Start the Containerlab profile for live monitoring.</p>)}
          {page === 'Overview' && <>
            <div className="overview-summary">{[
              ['Devices', devices.length], ['SSH reachable', reachable], ['SSH unreachable', devices.filter(d => d.connectivity?.reachable === false).length],
              ['Unchecked', devices.filter(d => !d.connectivity).length], ['Routers', devices.filter(d => d.role === 'router').length],
              ['Switches', devices.filter(d => d.role === 'switch').length],
            ].map(([label, value]) => <div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
            <div className="overview-grid redesign-grid">
              <section className="card overview-topology"><div className="section-header"><div><h2>Management topology</h2><p>Configured layout · SSH status from last check</p></div>
                <button onClick={() => navigate('Topology')}><ArrowUpRight size={15}/> Expand topology</button></div>
                <Topology devices={devices} open={openDevice} compact/>
              </section>
              <section className="card operations-status" data-tour="infrastructure-status">
                <div className="section-header"><h2>Infrastructure</h2><Illustration name="infrastructure-isometric"/></div>
                <dl><div><dt>Backend API</dt><dd className={health.data?.status === 'ready' ? 'good-text' : ''}>{health.data?.status === 'ready' ? 'Online' : health.isError ? 'Unavailable' : 'Unknown'}</dd></div>
                  <div><dt>Inventory</dt><dd>{devices.length} entries loaded</dd></div>
                  {linux ? <div><dt>Local SSH ports</dt><dd>{report ? report.devices.filter(d => d.answered).length + ' open' : 'Unchecked'}</dd></div> : <div><dt>EVE-NG · TCP 443</dt><dd>{report ? report.eve ? 'Port open' : 'No response' : 'Unchecked'}</dd></div>}
                  <div><dt>Device SSH</dt><dd>{reachable} verified reachable</dd></div>
                  <div><dt>Host keys</dt><dd>{config.data ? config.data.ssh_keys_ready ? 'File present' : 'Missing known_hosts' : 'Unknown'}</dd></div>
                  <div><dt>Backups</dt><dd>{data.backups.length ? new Date(data.backups[0].updated).toLocaleDateString() : 'None recorded'}</dd></div></dl>
                <div className="infra-actions stack">
                  <button disabled={lab.isFetching} onClick={() => void lab.refetch()}><Radio size={15}/>{lab.isFetching ? 'Checking lab…' : 'Check lab setup'}</button>
                  {lab.isError && <p role="alert">{lab.error.message}</p>}
                  {report && <div role="status" className="stack" aria-label="Lab check results">
                    <small>Port check at {new Date(report.checked).toLocaleTimeString()} · No login attempted</small>
                    {report.devices.map(d => <div key={d.name}><b>{d.name}</b> · {d.answered ? 'Port open' : 'No response'} · {d.pinned === null ? 'Check key file' : d.pinned ? 'Key listed' : 'Key missing'}{!d.configured && ' · Credentials missing'}</div>)}
                    <p>{report.devices.some(d => !d.answered) ? linux ? 'Start Containerlab and check WSL forwarding.' : 'Start the lab nodes and check Cloud0, management addresses and SSH.' :
                      report.devices.some(d => !d.configured) ? 'Set the device credentials in devices.yaml.' :
                      report.devices.some(d => !d.pinned) ? 'Compare each key with the device console before adding it to known_hosts.' :
                      'Run the SSH test to verify device identity and login.'}</p>
                  </div>}
                  <button onClick={() => navigate('Automation')}><Workflow size={15}/> Run automation</button>
                  <button disabled={busy || !names.length} onClick={() => void run('/backups', names)}><Archive size={15}/> Back up configurations</button>
                  {resume !== undefined && <button onClick={() => startTour(resume)}><BookOpen size={15}/> {resume ? 'Resume setup guide' : 'Start setup guide'}</button>}</div>
              </section>
            </div>
            <div className="overview-grid bottom redesign-grid">
              <section className="card"><div className="section-header"><h2>Recent activity</h2><button className="quiet" onClick={() => navigate('Activity')}>View history <ArrowUpRight size={15}/></button></div>
                <div className="padded"><DataTable rows={data.operations.map(item => ({ ...item, devices: Object.keys(item.results).join(', '), verification: [...new Set(Object.values(item.results).map(row => row.verification))].join(', ') }))}
                  fields={['operation', 'devices', 'status', 'verification', 'duration_ms', 'updated']} empty="No operations recorded."/></div></section>
              <section className="card"><div className="section-header"><h2>Device status</h2><button className="quiet" onClick={() => navigate('Devices')}>Inventory <ArrowUpRight size={15}/></button></div>
                <div className="device-mini">{devices.map(d => <button key={d.name} onClick={() => openDevice(d.name)}><Illustration name={d.role}/><span><b>{d.name}</b><code>{d.host}</code></span><DeviceState device={d}/></button>)}</div></section>
            </div>
          </>}
          {page === 'Topology' && <section data-tour="topology-canvas"><Topology devices={devices} open={openDevice} test={name => void run('/devices/test', [name])}
            backup={name => void run('/backups', [name])} operation={(name, action) => openOperation(action, name)} busy={busy}/></section>}
          {page === 'Devices' && <section data-tour="device-inventory"><Inventory devices={devices} open={openDevice} test={names => void run('/devices/test', names)}
            backup={names => void run('/backups', names)} refresh={refresh} busy={busy}/></section>}
          {(page === 'Interfaces' || page === 'VLANs' || page === 'Routing') && <section data-tour="resource-view"><Resources key={page} kind={page === 'Interfaces' ? 'interfaces' : page === 'VLANs' ? 'vlans' : 'routes'} devices={devices} request={request} onDone={refresh}/></section>}
          {page === 'Operations' && <section data-tour="operation-view"><Workbench key={operation?.seq} devices={operation?.target ? devices.filter(d => d.name === operation.target) : devices}
            initialAction={operation?.action} focused={Boolean(operation?.target)} request={request} onDone={refresh}/></section>}
          {page === 'Device' && own && <DeviceDetail key={own.name + (selected?.view ?? '')} initialView={selected?.view} device={own} request={request} onDone={refresh}
            test={() => void run('/devices/test', [own.name])} backup={() => void run('/backups', [own.name])} busy={busy}/>}
          {page === 'Automation' && <section data-tour="automation-view"><Automation key={workflow} devices={devices} request={request} onDone={refresh} initialWorkflow={workflow}/></section>}
          {page === 'Activity' && <section data-tour="activity-view"><ActivityView request={request}/></section>}
          {page === 'Backups' && <section data-tour="backup-view"><Backups request={request} devices={devices} run={names => void run('/backups', names)} busy={busy}/></section>}
          {page === 'Help' && <Help navigate={navigate} start={startTour} walk={index => { setTour(undefined); setWalk(index); navigate(helpTopics[index].page) }} reached={resume ?? 0}/>}
          {page === 'Settings' && <Preferences request={request} theme={theme} switchTheme={switchTheme} restart={() => startTour(0)}/>}
          </Suspense>
          <Dialog open={palette} onOpenChange={setPalette}><DialogContent className="command-dialog">
            <DialogTitle>Search and commands</DialogTitle><DialogDescription>Find a page, device, workflow, or help topic.</DialogDescription>
            <input aria-label="Search commands" placeholder="Type a command…" value={search} onChange={event => { setSearch(event.target.value); setCursor(0) }}
              onKeyDown={event => {
                if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setCursor(Math.min(Math.max(0, cursor + (event.key === 'ArrowDown' ? 1 : -1)), Math.max(0, paletteEntries.length - 1))) }
                if (event.key === 'Enter' && paletteEntries[cursor]) { event.preventDefault(); launch(paletteEntries[cursor].action) }
              }}/>
            <div className="palette-results">{paletteEntries.length ? paletteEntries.map((entry, index) => <button key={entry.group + entry.label} className={cursor === index ? 'chosen' : ''}
              onClick={() => launch(entry.action)}><span>{entry.label}</span><small>{entry.group}</small></button>) : <p>No matching commands.</p>}</div>
          </DialogContent></Dialog>
          <Tour index={walk} step={tour} currentPage={page} navigate={navigate} setStep={startTour} dismiss={complete => {
            if (tour !== undefined) { rememberTour(complete ? 'done' : tour); setResume(complete ? undefined : tour); setTour(undefined) }
            setWalk(undefined)
          }} test={() => { setTour(undefined); void run('/devices/test', names) }} reachable={reachable}/>
        </>}
      </div>
    </main>
  </div></>
}

createRoot(document.getElementById('root')!).render(<StrictMode><QueryClientProvider client={queryClient}><App/></QueryClientProvider></StrictMode>)

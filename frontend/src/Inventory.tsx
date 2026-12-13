import { useState } from 'react'
import { ArrowDownUp, LayoutGrid, List, RefreshCw } from 'lucide-react'
import { DataTable, DeviceState, type Device } from './panels'

export function Illustration({ name, label = '', className = '' }: { name: string; label?: string; className?: string }) {
  return <img src={'/illustrations/' + name + '.svg'} alt={label} className={'illustration ' + className} draggable={false}/>
}

export function Empty({ picture, title, detail, action }: { picture: string; title: string; detail?: string; action?: React.ReactNode }) {
  return <div className="empty-state"><Illustration name={picture}/><strong>{title}</strong>{detail && <p>{detail}</p>}{action}</div>
}

export function Inventory({ devices, open, test, backup, refresh, busy }: {
  devices: Device[]; open: (name: string) => void; test: (names: string[]) => void
  backup: (names: string[]) => void; refresh: () => void; busy: boolean
}) {
  const [role, setRole] = useState('')
  const [status, setStatus] = useState('')
  const [filter, setFilter] = useState('')
  const [descending, setDescending] = useState(false)
  const [cards, setCards] = useState(false)
  const [selected, setSelected] = useState<string[]>([])
  const [inventoryHelp, setInventoryHelp] = useState(false)
  const mode = (device: Device) => device.connectivity ? device.connectivity.reachable ? 'reachable' : 'unreachable' : 'unchecked'
  const rows = devices.filter(d => (!role || role === d.role) && (!status || mode(d) === status)
    && (d.name + ' ' + d.host + ' ' + d.role).toLowerCase().includes(filter.trim().toLowerCase()))
    .sort((a, b) => (descending ? -1 : 1) * a.name.localeCompare(b.name, undefined, { numeric: true }))
  const targets = devices.filter(d => selected.includes(d.name)).map(d => d.name)
  const select = (name: string) => setSelected(prev => prev.includes(name) ? prev.filter(item => item !== name) : [...prev, name])
  const clear = () => { setRole(''); setStatus(''); setFilter('') }
  function identity(device: Device) {
    return <button className="quiet equipment-label" onClick={() => open(device.name)}>
      <Illustration name={device.role}/><span><b>{device.name}</b><small>{device.device_type === 'linux' ? 'Linux ' + device.role : device.role === 'router' ? 'IOSv router' : 'IOSvL2 switch'}</small></span></button>
  }
  const choose = (device: Device) => <input type="checkbox" aria-label={'Select ' + device.name} checked={selected.includes(device.name)} onChange={() => select(device.name)}/>
  return <div className="stack">
    <div className="toolbar inventory-toolbar">
      <input aria-label="Search devices" placeholder="Search devices or addresses" value={filter} onChange={event => setFilter(event.target.value)}/>
      <select aria-label="Filter device role" value={role} onChange={event => setRole(event.target.value)}><option value="">All roles</option><option value="router">Routers</option><option value="switch">Switches</option></select>
      <select aria-label="Filter SSH status" value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option><option value="reachable">Reachable</option><option value="unreachable">Unreachable</option><option value="unchecked">Unchecked</option></select>
      <button className="icon-button" title="Reverse device sort" aria-label="Reverse device sort" onClick={() => setDescending(!descending)}><ArrowDownUp size={16}/></button>
      <button className="icon-button" title={cards ? 'Table view' : 'Card view'} aria-label={cards ? 'Table view' : 'Card view'} onClick={() => setCards(!cards)}>{cards ? <List size={16}/> : <LayoutGrid size={16}/>}</button>
      <button className="icon-button" title="Refresh inventory" aria-label="Refresh inventory" onClick={refresh}><RefreshCw size={16}/></button>
      <button onClick={() => setInventoryHelp(!inventoryHelp)}>Inventory file</button>
    </div>
    {inventoryHelp && <p className="padded card">Device entries are maintained in the local <code>devices.yaml</code>. Reload inventory after editing it. Manage nodes on your lab platform.</p>}
    {targets.length > 0 && <div className="toolbar card padded"><b>{targets.length} selected</b><button disabled={busy} onClick={() => test(targets)}>Test selected</button><button disabled={busy} onClick={() => backup(targets)}>Back up selected</button><button className="quiet" onClick={() => setSelected([])}>Clear selection</button></div>}
    {!rows.length ? <Empty picture="empty-network" title="No matching devices" action={<button onClick={clear}>Clear filters</button>}/> :
      cards ? <div className="equipment-grid">{rows.map(d => <article className="card padded stack" key={d.name}>
        <div className="toolbar">{choose(d)}{identity(d)}</div><code>{d.host}:{d.port}</code><DeviceState device={d}/>
        <div className="toolbar"><button disabled={busy} onClick={() => test([d.name])}>Test SSH</button><button disabled={busy} onClick={() => backup([d.name])}>Back up</button></div>
      </article>)}</div> : <div className="card table-wrap"><table className="inventory-table"><thead><tr>
        <th><input type="checkbox" aria-label="Select visible devices" checked={rows.every(d => selected.includes(d.name))} onChange={event => setSelected(prev => event.target.checked ? [...new Set([...prev, ...rows.map(d => d.name)])] : prev.filter(n => !rows.some(d => d.name === n)))}/></th>
        <th>Device</th><th>Management IP</th><th>SSH port</th><th>Status</th><th>Last checked</th><th>Actions</th>
      </tr></thead><tbody>{rows.map(d => <tr key={d.name}><td>{choose(d)}</td><td>{identity(d)}</td><td><code>{d.host}</code></td><td>{d.port}</td>
        <td><DeviceState device={d}/></td><td>{d.connectivity?.checked_at ? new Date(d.connectivity.checked_at).toLocaleString() : '—'}</td>
        <td><div className="toolbar"><button disabled={busy} onClick={() => test([d.name])}>Test SSH</button><button disabled={busy} onClick={() => backup([d.name])}>Back up</button></div></td></tr>)}</tbody></table></div>}
  </div>
}

export function PortPanel({ rows }: { rows: Record<string, string>[] }) {
  const [selected, setSelected] = useState('')
  const port = rows.find(row => row.id === selected)
  return <div className="stack">
    <div className="port-grid" aria-label="Observed ports">{rows.map(row => <button key={row.id} className={row.id === selected ? 'chosen' : ''} onClick={() => setSelected(row.id)}>
      <Illustration name="ethernet-port"/><code>{row.interface}</code><small>{row.admin === 'Down' ? 'Administratively down' : 'Link ' + row.protocol.toLowerCase()}</small></button>)}</div>
    {port && <DataTable rows={[{ ...port, id: port.id }]} fields={['device', 'interface', 'address', 'description', 'admin', 'protocol']} empty="No observed port"/>}
  </div>
}

import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Activity, Pause, Play, RefreshCw } from 'lucide-react'
import type { Requester } from './api'
import { DataTable } from './panels'
import './monitor.css'

type Sample = { checked:string; cpu:number|null; memory:number; limit:number|null }
type Link = { enabled:boolean; link:boolean; address:string; description:string }
type Peer = { state:string; ifaceAddress?:string; ifaceName?:string; address?:string }
type Node = { name:string; error?:string; stats?:never; samples:Sample[]; interfaces?:Record<string, Link>
  ospf?: { neighbors: { neighbors?: Record<string,Peer[]> }; routes: Record<string,unknown> } }
type Snapshot = { checked:string; devices:Node[] }
const mib = (n:number) => (n / 1048576).toFixed(1)
function Graph({ samples, metric }:{samples:Sample[];metric:'cpu'|'memory'}) {
  const points = samples.map(s => s[metric]).filter((n): n is number => n !== null)
  const max = Math.max(1, ...points) * 1.15
  const path = points.map((n,i) => (i ? 'L' : 'M') + (230 - (points.length-1-i)*10) + ',' + (42 - 40*n/max)).join(' ')
  return <svg viewBox="0 0 230 46" preserveAspectRatio="none" className={'spark '+metric} aria-hidden="true">
    {[12,27,42].map(y=><path key={y} d={'M0 '+y+'H230'} stroke="var(--border)" strokeDasharray="2 3"/>)}
    <path d={path} stroke="currentColor" strokeWidth="2" fill="none" vectorEffect="non-scaling-stroke"/>
    {!!points.length && <circle cx="228" cy={42-40*points.at(-1)!/max} r="2" fill="currentColor"/>}
  </svg>
}

export function Monitor({ request }:{request:Requester}) {
  const [live,setLive] = useState(true)
  const [filter,setFilter] = useState('')
  const query = useQuery({ queryKey:['monitor'],queryFn:({signal})=>request<Snapshot>('/monitor',undefined,undefined,false,signal),
    refetchInterval:live ? 5000 : false, enabled:live, staleTime:0 })
  const devices = query.isError ? [] : query.data?.devices ?? []
  const rows = devices.filter(d=>!filter || d.name===filter).flatMap(d=>Object.entries(d.interfaces ?? {}).map(([name,link])=>({
    id:d.name+name, device:d.name, interface:name, address:link.address || '—', admin:link.enabled?'Up':'Down', carrier:link.link?'Up':'Down', description:link.description || '—'
  })))
  return <div className="stack telemetry" data-tour="telemetry">
    <div className="toolbar">
      <Activity size={17}/><b>{!live?'Paused':query.isError?'Unavailable':query.isFetching?'Sampling…':'Live · 5 s'}</b>
      <small>{query.data && 'Last sample '+new Date(query.data.checked).toLocaleTimeString()}</small>
      <button onClick={()=>setLive(!live)}>{live?<Pause size={14}/>:<Play size={14}/>}{live?'Pause':'Resume'}</button>
      <button disabled={query.isFetching} onClick={()=>void query.refetch()}><RefreshCw size={14}/>Refresh</button>
    </div>
    {query.isError && <p role="alert">{query.error.message}</p>}
    {query.isPending && <p role="status">Reading SSH sessions and container counters…</p>}
    <div className="meters">{devices.map(d=>{
      const s = d.samples.at(-1)
      return <section className="card padded stack" key={d.name}>
        <div className="meter-title"><h2>{d.name}</h2><span className={d.error?'error':'good-text'}>{d.error?'Unavailable':'SSH connected'}</span></div>
        {d.error && <p role="alert">{d.error} · Check lab setup on Overview.</p>}
        {s && <><small>{d.ospf?'FRRouting · Linux router':'Linux bridge'} · {d.samples.length} / 24 samples</small>
          <div className="meter-title"><span>CPU · one core</span><b>{s.cpu===null?'Sampling…':s.cpu.toFixed(2)+'%'}</b></div>
          <Graph metric="cpu" samples={d.samples}/>
          <div className="meter-title"><span>Memory</span><b>{mib(s.memory)}{s.limit?' / '+mib(s.limit):''} MiB</b></div>
          <Graph metric="memory" samples={d.samples}/></>}
      </section>
    })}</div>
    <section className="card"><div className="section-header"><h2>OSPF neighbors</h2><small>Area 0 · FRRouting</small></div>
      <div className="peer-grid">{devices.filter(d=>d.name!=='SW1').map(d=>{
        const peers=Object.entries(d.ospf?.neighbors.neighbors ?? {}).flatMap(([id, list])=>list.map(p=>({id,...p})))
        return <div className="padded stack" key={d.name}><b>{d.name}</b>
          {peers.length ? peers.map(p=><div className="meter-title" key={p.id}><code>{p.id}</code><span>{p.ifaceName}</span><b className={p.state.startsWith('Full')?'good-text':'error'}>{p.state}</b></div>) : <span>{d.error?'Unavailable':'No neighbors'}</span>}
          <small>Learned routes · {Object.entries(d.ospf?.routes ?? {}).filter(([,entries])=>Array.isArray(entries) && entries.some(r=>r.installed)).map(([prefix])=>prefix).join(', ') || 'None observed'}</small>
        </div>
      })}</div>
    </section>
    <section className="card"><div className="section-header"><h2>Interface status</h2>
      <select aria-label="Monitor device" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">All devices</option>{devices.map(d=><option key={d.name}>{d.name}</option>)}</select></div>
      <DataTable rows={rows} fields={['device','interface','address','admin','carrier','description']} empty="No current interface data"/>
    </section>
  </div>
}

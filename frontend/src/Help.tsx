import { useState } from 'react'
import { ArrowRight, BookOpen, ChevronRight } from 'lucide-react'
import { Illustration, Empty } from './Inventory'
import { helpTopics } from './guide'

type HelpProps = { navigate: (page: string) => void; start: (step: number) => void; walk: (topic: number) => void; reached: number }
const components = [
  ['Web interface', 'React renders inventory, workflows, and device job results.', 'Local browser ↔ Vite proxy'],
  ['FastAPI backend', 'Validates the operator key and submits approved operations.', 'HTTP on loopback'],
  ['Automation engine', 'Validates resources and coordinates concurrent SSH sessions.', 'Python worker pool'],
  ['Netmiko / SSH', 'Connects to devices using verified host keys and issues allowed commands.', 'SSH to the management subnet'],
  ['Lab management network', 'Connects the Windows host to the lab management segment.', 'Host-only bridge'],
  ['Network devices', 'Supply live interface, VLAN, routing, and configuration state.', 'R1, R2, SW1'],
]
export default function Help({ navigate, start, walk, reached }: HelpProps) {
  const [search, setSearch] = useState('')
  const [component, setComponent] = useState(0)
  const query = search.trim().toLowerCase()
  const results = helpTopics.map((topic, index) => ({ topic, index })).filter(({ topic }) => (topic.title + ' ' + topic.body).toLowerCase().includes(query))
  return <div className="help-grid">
    <section className="card padded stack">
      <div className="toolbar"><input aria-label="Search help" placeholder="Search help" value={search} onChange={e => setSearch(e.target.value)}/>
        <button className="primary" onClick={() => start(0)}><BookOpen size={16}/> Restart onboarding</button>
        {reached > 0 && <button onClick={() => start(reached)}>Resume onboarding</button>}</div>
      {results.length ? results.map(({ topic, index }) => <details className="help-topic" key={topic.title}>
        <summary>{topic.title}</summary><p>{topic.body}</p><div className="toolbar"><button onClick={() => navigate(topic.page)}>Open {topic.page.toLowerCase()} <ArrowRight size={14}/></button>
          <button onClick={() => walk(index)}>Show me</button></div>
      </details>) : <Empty picture="empty-network" title="No matching help topics" action={<button onClick={() => setSearch('')}>Clear search</button>}/>}
    </section>
    <section className="card padded stack architecture">
      <Illustration name="infrastructure-isometric"/><h2>System architecture</h2>
      <div className="stack">{components.map(([title], i) => <button className={i === component ? 'chosen' : ''} key={title} onClick={() => setComponent(i)}>{title}<ChevronRight size={14}/></button>)}</div>
      <div className="architecture-detail"><h3>{components[component][0]}</h3><p>{components[component][1]}</p><code>{components[component][2]}</code>
        <span>{component === 0 || component === 1 ? 'Available in this session' : 'Live state unknown here'}</span></div>
    </section>
  </div>
}

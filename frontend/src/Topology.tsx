import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { Background, BaseEdge, Controls, EdgeLabelRenderer, Handle, MiniMap, Position, ReactFlow, ReactFlowProvider, getBezierPath, getSmoothStepPath, getStraightPath, useNodesState, useReactFlow, type Edge, type EdgeProps, type Node, type NodeProps } from '@xyflow/react'
import { ArrowUpRight, Download, Expand, LocateFixed, RotateCcw, X } from 'lucide-react'
import { downloadFile } from './api'
import { DeviceState, type Device } from './panels'
import { Illustration } from './Inventory'
import '@xyflow/react/dist/style.css'

type MapNode = Node<{ title: string; address: string; icon: string; role: string; detail: boolean; device?: Device }, 'equipment'>
type LineStyle = 'orthogonal' | 'straight' | 'curved'
type Link = Edge<{ from: string; to: string; style: LineStyle; kind: string }, 'network'>
type Pos = { x: number; y: number }
const layoutKey = 'netops-topology-layout-v2'
const fixed: Record<string, Pos> = { host: { x: 123, y: 0 }, eve: { x: 363, y: 0 }, cloud: { x: 243, y: 139 } }
const infrastructure = [
  { id: 'host', title: 'Windows host', address: '192.168.56.1', role: 'Automation host', icon: 'desktop-pc' },
  { id: 'eve', title: 'EVE-NG', address: '192.168.56.10', role: 'Virtualization host', icon: 'server-rack' },
  { id: 'cloud', title: 'Cloud0', address: '192.168.56.0/24', role: 'Management segment', icon: 'cloud' },
]
function defaults(devices: Device[]) {
  const width = Math.min(devices.length, 5) * 180
  return { ...fixed, ...Object.fromEntries(devices.map((d, i) => [d.name, { x: 310 - width / 2 + (i % 5) * 180, y: 292 + Math.floor(i / 5) * 145 }])) }
}
function restore(): Record<string, Pos> {
  try {
    const entries = Object.entries(JSON.parse(localStorage.getItem(layoutKey) || '{}') as Record<string, Pos>)
    return Object.fromEntries(entries.filter(([, point]) => point && Number.isFinite(point.x) && Number.isFinite(point.y)))
  } catch { return {} }
}
const NodeView = memo(function NodeView({ data, selected }: NodeProps<MapNode>) {
  return <div className={'map-equipment ' + (data.detail ? 'expanded ' : '') + (selected ? 'picked' : '')}>
    <Handle type="target" position={Position.Top}/><Handle type="target" id="left" position={Position.Left}/>
    <Illustration name={data.icon}/><b>{data.title}</b><code>{data.address}</code>
    {data.detail && <small>{data.role}{data.device && ' · ' + data.device.management_interface}</small>}
    {data.device && <DeviceState device={data.device}/>}
    <Handle type="source" position={Position.Bottom}/><Handle type="source" id="right" position={Position.Right}/>
  </div>
})
const EdgeView = memo(function EdgeView(props: EdgeProps<Link>) {
  const geometry = props.data?.style === 'straight' ? getStraightPath : props.data?.style === 'curved' ? getBezierPath : getSmoothStepPath
  const [path, x, y] = geometry(props)
  return <><BaseEdge id={props.id} path={path} interactionWidth={24} style={{
    stroke: props.selected ? 'var(--primary)' : 'var(--network-wire)', strokeWidth: props.selected ? 2.6 : 1.6,
    strokeDasharray: props.selected ? undefined : '5 5',
  }}/>{props.selected && <EdgeLabelRenderer><span className="wire-label" style={{ transform: 'translate(-50%, -50%) translate(' + x + 'px,' + y + 'px)' }}>{props.data?.from} ↔ {props.data?.to}</span></EdgeLabelRenderer>}</>
})
const nodesType = { equipment: NodeView }
const edgesType = { network: EdgeView }
function links(devices: Device[], style: LineStyle): Link[] {
  const edge = (source: string, target: string, from: string, to: string, kind: string, transit = false): Link => ({
    id: source + '-' + target, source, target, type: 'network',
    sourceHandle: transit ? 'right' : undefined, targetHandle: transit ? 'left' : undefined,
    data: { from, to, kind, style },
  })
  if (devices[0]?.device_type === 'linux') return [
    edge('host','eve','Localhost','Ubuntu','WSL2 forwarding'),
    edge('eve','cloud','Docker','netops-mgmt','Management bridge'),
    ...devices.map(d => edge('cloud', d.name, String(d.port), 'eth0', 'Management SSH')),
    edge('R1','R2','eth1','eth1','10.0.12.0/30',true),
    edge('R1','SW1','eth2','eth1','10.0.23.0/24',true),
    edge('R2','SW1','eth2','eth2','10.0.23.0/24',true)]
  const present = (name: string) => devices.some(d => d.name === name)
  return [
    edge('host', 'cloud', 'Host-only adapter', 'pnet0', 'Management bridge'),
    edge('eve', 'cloud', 'Primary NIC', 'pnet0', 'Management bridge'),
    ...devices.map(d => edge('cloud', d.name, 'pnet0', d.role === 'switch' && d.name === 'SW1' ? 'Gi0/0 → ' + d.management_interface : d.management_interface, 'Management link')),
    ...(present('R1') && present('R2') ? [edge('R1', 'R2', 'Gi0/1', 'Gi0/1', '10.0.12.0/30', true)] : []),
    ...(present('R1') && present('SW1') ? [edge('R1', 'SW1', 'Gi0/2', 'Gi0/1', 'Isolated lab link', true)] : []),
    ...(present('R2') && present('SW1') ? [edge('R2', 'SW1', 'Gi0/2', 'Gi0/2', 'Isolated lab link', true)] : []),
  ]
}

type Props = { devices: Device[]; open: (name: string, view?: string) => void; compact?: boolean
  test?: (name: string) => void; backup?: (name: string) => void; operation?: (name: string, action: string) => void; busy?: boolean }
function Canvas({ devices, open, compact = false, test, backup, operation, busy }: Props) {
  const initial = useMemo(() => ({ ...defaults(devices), ...restore() }), [devices])
  const build = (positions: Record<string, Pos>, detail: boolean): MapNode[] => [
    ...(devices[0]?.device_type === 'linux' ? [
      { ...infrastructure[0], address:'127.0.0.1' },
      { id:'eve', title:'Containerlab', address:'Ubuntu · WSL2', role:'Container runtime', icon:'server-rack' },
      { id:'cloud', title:'netops-mgmt', address:'172.31.56.0/24', role:'Management network', icon:'cloud' },
    ] : infrastructure).map(({ id, ...data }) => ({ id, position: positions[id] ?? fixed[id], type: 'equipment' as const, data: { ...data, detail } })),
    ...devices.map(d => ({ id: d.name, position: positions[d.name] ?? { x: 0, y: 292 }, type: 'equipment' as const,
      data: { title: d.name, address: d.device_type === 'linux' ? d.host + ':' + d.port : d.host, icon: d.role, role: d.role, detail, device: d } })),
  ]
  const [nodes, setNodes, onNodesChange] = useNodesState(build(initial, false))
  const [detail, setDetail] = useState(false)
  const [style, setStyle] = useState<'orthogonal' | 'straight' | 'curved'>('orthogonal')
  const [selected, select] = useState('')
  const [linkId, chooseLink] = useState('')
  const [menu, setMenu] = useState(false)
  const [message, setMessage] = useState('')
  const shell = useRef<HTMLDivElement>(null)
  const flow = useReactFlow<MapNode, Link>()
  const allLinks = useMemo(() => links(devices, style), [devices, style])
  const shown = compact ? allLinks.filter(edge => edge.source === 'host' || edge.source === 'eve' || edge.source === 'cloud') : allLinks
  const edge = allLinks.find(link => link.id === linkId)
  const selectedNode = nodes.find(node => node.id === selected)
  const device = devices.find(item => item.name === selected)
  useEffect(() => {
    setNodes(current => build({ ...initial, ...Object.fromEntries(current.map(node => [node.id, node.position])) }, detail))
    // Keep local positions when fresh SSH checks update the inventory.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial, detail])
  function align(reset: boolean) {
    if (reset) localStorage.removeItem(layoutKey)
    setNodes(build(defaults(devices), detail))
    requestAnimationFrame(() => void flow.fitView({ duration: 180, padding: .2 }))
    setMessage(reset ? 'Saved layout reset.' : 'Nodes arranged. Save layout to keep their positions.')
  }
  function save() {
    localStorage.setItem(layoutKey, JSON.stringify(Object.fromEntries(nodes.map(node => [node.id, node.position]))))
    setMessage('Layout saved in this browser.')
  }
  async function exportMap() {
    const escape = (value: string) => value.replace(/[<>&"]/g, char => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[char]!)
    const left = Math.min(...nodes.map(n => n.position.x)) - 40
    const top = Math.min(...nodes.map(n => n.position.y)) - 55
    const width = Math.max(...nodes.map(n => n.position.x)) - left + 175
    const height = Math.max(...nodes.map(n => n.position.y)) - top + 170
    const points = new Map(nodes.map(n => [n.id, n.position]))
    const lines = allLinks.map(connection => {
      const from = points.get(connection.source)!, to = points.get(connection.target)!
      const transit = connection.sourceHandle !== undefined
      const x1 = from.x + (transit ? 128 : 64), y1 = from.y + (transit ? 52 : 104)
      const x2 = to.x + (transit ? 0 : 64), y2 = to.y + (transit ? 52 : 0)
      return '<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="#79935f" stroke-width="2" stroke-dasharray="5 5"/>'
    })
    const shapes = await Promise.all(nodes.map(async n => {
      const response = await fetch('/illustrations/' + n.data.icon + '.svg')
      if (!response.ok) throw new Error('The device illustrations could not be loaded.')
      const asset = await response.text()
      const icon = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(asset)
      return '<g transform="translate('+n.position.x+' '+n.position.y+')"><rect width="128" height="104" rx="10" fill="#15181a" stroke="#404842"/><image href="'+icon+'" x="36" y="6" width="56" height="40"/><text x="64" y="62">'+escape(n.data.title)+'</text><text x="64" y="78" font-size="11">'+escape(n.data.address)+'</text><text x="64" y="94" font-size="10" fill="#aab7a4">'+escape(n.data.device?.connectivity ? n.data.device.connectivity.reachable ? 'SSH reachable' : 'SSH unreachable' : 'Configured')+'</text></g>'
    }))
    downloadFile('network-topology.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+[left,top,width,height].join(' ')+'"><rect x="'+left+'" y="'+top+'" width="'+width+'" height="'+height+'" fill="#0d1010"/><text x="'+(left+20)+'" y="'+(top+25)+'" font-family="sans-serif" fill="#edf2e9" font-size="15">Configured network topology · link status unknown</text><g text-anchor="middle" fill="#f1f4ef" font-family="sans-serif" font-size="13">'+lines.join('')+shapes.join('')+'</g></svg>', 'image/svg+xml')
  }

  return <div ref={shell} className={'network-space' + (compact ? ' preview-space' : '')}>
    {!compact && <div className="canvas-toolbar toolbar">
      <button onClick={() => setDetail(!detail)}>{detail ? 'Device view' : 'Detailed view'}</button>
      <select aria-label="Edge shape" value={style} onChange={event => setStyle(event.target.value as typeof style)}><option value="orthogonal">Orthogonal</option><option value="straight">Straight</option><option value="curved">Curved</option></select>
      <button title="Fit view" aria-label="Fit view" onClick={() => void flow.fitView({ padding: .18, duration: 180 })}><LocateFixed size={16}/></button>
      <button onClick={() => align(false)}>Auto-layout</button><button onClick={() => align(true)} title="Reset layout" aria-label="Reset layout"><RotateCcw size={15}/></button>
      <button onClick={save}>Save layout</button><button onClick={() => void exportMap().catch(error => setMessage(error.message))}><Download size={15}/> SVG</button>
      <button title="Toggle fullscreen" aria-label="Toggle fullscreen" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : shell.current?.requestFullscreen())?.catch(() => setMessage('Fullscreen is unavailable.'))}><Expand size={15}/></button>
      {message && <small role="status">{message}</small>}
    </div>}
    <div className="network-frame">
      <ReactFlow nodes={nodes} edges={shown.map(l => ({ ...l, selected: l.id === linkId }))} nodeTypes={nodesType} edgeTypes={edgesType} onNodesChange={onNodesChange}
        nodesDraggable={!compact} nodesConnectable={false} minZoom={.2} maxZoom={2} fitView fitViewOptions={{ padding: .18 }}
        onNodeClick={(_, node) => { if (compact && node.data.device) open(node.id); else { select(node.id); chooseLink(''); setMenu(false) } }}
        onNodeDoubleClick={(_, node) => { if (node.data.device) open(node.id) }}
        onNodeContextMenu={(event, node) => { if (compact || !node.data.device) return; event.preventDefault(); select(node.id); chooseLink(''); setMenu(true) }}
        onEdgeClick={(_, link) => { chooseLink(link.id); select('') }} onPaneClick={() => { select(''); chooseLink(''); setMenu(false) }}
        onEdgeContextMenu={(event, link) => { event.preventDefault(); chooseLink(link.id); select('') }}>
        <Background gap={20} size={1} color="var(--dot)"/>
        {!compact && <><Controls showInteractive={false}/><MiniMap pannable zoomable nodeColor="#62795a" maskColor="var(--minimap-mask)"/></>}
      </ReactFlow>
      {!compact && (selectedNode || edge) && <aside className="canvas-inspector card padded stack" aria-label="Topology inspector">
        <div className="toolbar inspector-title"><h2>{selectedNode?.data.title || 'Configured link'}</h2><button className="icon-button" aria-label="Close inspector" onClick={() => { select(''); chooseLink('') }}><X size={15}/></button></div>
        {edge?.data ? <><p>{edge.data.kind}</p><code>{edge.source} · {edge.data.from}</code><code>{edge.target} · {edge.data.to}</code><span className="state">Link status unknown</span></> :
          <><Illustration name={selectedNode!.data.icon}/><code>{selectedNode!.data.address}</code><p>{selectedNode!.data.role}</p>
          {device && <><DeviceState device={device}/><small>{device.connectivity?.checked_at ? 'Last checked ' + new Date(device.connectivity.checked_at).toLocaleString() : 'SSH has not been verified.'}</small>
            <small>Management {device.management_interface}</small>
            <div className="toolbar"><button onClick={() => open(device.name)}><ArrowUpRight size={15}/> Details</button><button disabled={busy} onClick={() => test?.(device.name)}>Test SSH</button><button disabled={busy} onClick={() => backup?.(device.name)}>Back up</button></div>
            <button className="quiet" onClick={() => setMenu(!menu)}>{menu ? 'Hide actions' : 'Device actions'}</button>
            {menu && <div className="node-actions">
              <button onClick={() => open(device.name, 'Interfaces')}>View interfaces</button>
              <button onClick={() => open(device.name, device.role === 'router' ? 'Routing' : 'VLANs')}>{device.role === 'router' ? 'View routing' : 'Manage VLANs'}</button>
              {device.role === 'router' && <button onClick={() => operation?.(device.name, 'create-loopback')}>Create loopback</button>}
              <button onClick={() => open(device.name, 'Configuration')}>View configuration</button>
              <button onClick={() => open(device.name, 'Activity')}>View activity</button>
              <button onClick={() => setNodes(previous => previous.map(n => n.id === device.name ? { ...n, position: defaults(devices)[device.name] } : n))}>Reset position</button>
            </div>}
          </>}</>}
      </aside>}
    </div>
    {!compact && <div className="canvas-caption"><span className="wire-sample"/> Configured links · live link status unknown <span>Dragging changes the visual layout.</span></div>}
  </div>
}
export default function Topology(props: Props) {
  return <ReactFlowProvider><Canvas {...props}/></ReactFlowProvider>
}

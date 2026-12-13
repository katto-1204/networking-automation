import { memo, useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { addEdge, applyEdgeChanges, applyNodeChanges, Background, Handle, Position, ReactFlow, ReactFlowProvider, useReactFlow,
  type Connection, type Edge, type NodeProps, type OnEdgesChange, type OnNodesChange } from '@xyflow/react'
import { Activity, Archive, ArrowLeft, ChevronRight, FileSearch, GitMerge, Maximize, Minus, Pencil, Search, Server, X, Copy, GitBranch, Play, Plus, Redo2, Save, Square, Terminal, Trash2, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { Console, fieldNames, type Device, type Job } from './panels'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './components/ui/dialog'
import { waitForJob, type Requester } from './api'
import { caption, changeInput, inventoryTargets, numbers, savedWorkflows, step, storageKey, targetFor, template, templates, validate,
  type Catalog, type Graph, type Outcome, type Step, type StepData } from './workflow'
import '@xyflow/react/dist/style.css'

import './studio.css'

const icons = { start: Play, target: Server, test: Activity, backup: Archive, read: FileSearch,
  change: Pencil, condition: GitBranch, merge: GitMerge, end: Square }
const groups = [
  ['Flow', 'Start, branch, merge or finish', GitBranch, ['start','condition','merge','end']],
  ['Devices', 'Choose targets and test SSH', Server, ['target','test']],
  ['Read state', 'Inspect live device configuration', FileSearch, ['read']],
  ['Configure', 'Preview and apply device changes', Pencil, ['change']],
  ['Backup', 'Save device configurations', Archive, ['backup']],
] as const

const StepCard = memo(function StepCard({ data, selected }: NodeProps<Step>) {
  const Icon = icons[data.kind]
  return <div className={'step-card ' + (selected ? 'picked ' : '') + (data.status === 'running' ? 'working' : '')}>
    {data.kind !== 'start' && <Handle type="target" position={Position.Left}/>}
    <div className="step-head"><Icon size={20}/><b>{caption(data.kind, data.action)}</b></div>
    <small>{data.note || (data.kind === 'target' ? data.targetMode === 'role' ? data.role || 'Select a role' : data.targetMode === 'selection' ? (data.targets?.join(', ') || 'Select devices') : 'All compatible devices' :
      Object.values(data.values ?? {}).slice(0, 2).join(' · ') || (data.kind === 'change' ? 'Set parameters' : ''))}</small>
    <span className={'step-state ' + (data.invalid ? 'failed' : data.status || '')}>{data.invalid ? 'Check setup' : data.status || 'Ready'}</span>
    {data.kind === 'condition' ? <><Handle type="source" id="success" position={Position.Right} style={{ top: '32%' }} title="Success"/><Handle type="source" id="failure" position={Position.Right} style={{ top: '72%' }} title="Failure"/><span className="branch-labels">Success<br/>Failure</span></> :
      data.kind !== 'end' && <Handle type="source" position={Position.Right}/>}
  </div>
})
const nodeTypes = { step: StepCard }
const basic: StepData[] = [
  { kind: 'start', action: '' }, { kind: 'target', action: '', targetMode: 'all' }, { kind: 'test', action: '' },
  { kind: 'backup', action: '' }, { kind: 'condition', action: '' }, { kind: 'merge', action: '' }, { kind: 'end', action: '' },
]

type Props = { request: Requester; devices: Device[]; onDone: () => void; initialWorkflow?: string }
function Workspace({ request, devices, onDone, initialWorkflow }: Props) {
  const catalog = useQuery({ queryKey: ['catalog'], queryFn: ({ signal }) => request<Catalog>('/catalog', undefined, undefined, false, signal) })
  const [stored, setStored] = useState(savedWorkflows)
  const [graph, setGraph] = useState(() => savedWorkflows().find(item => item.id === initialWorkflow) ?? template())
  const [selection, setSelection] = useState('')
  const [edgeSelection, setEdge] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [libraryVisible, setLibrary] = useState(true)
  const [status, setStatus] = useState<Record<string, string>>({})
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({})
  const [credentials, setCredentials] = useState<Record<string, string>>({})
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [showPlan, setShowPlan] = useState(false)
  const [openOutput, setOpenOutput] = useState(true)
  const [jobToShow, setJobToShow] = useState('')
  const [confirmation, setConfirmation] = useState<{ title: string; result: Job }>()
  const [running, setRunning] = useState(false)
  const undoStack = useRef<Graph[]>([])
  const redoStack = useRef<Graph[]>([])
  const currentRun = useRef<AbortController | null>(null)
  const stop = useRef(false)
  const answer = useRef<((accepted: boolean) => void) | null>(null)
  const dragged = useRef<string | null>(null)
  const flow = useReactFlow<Step, Edge>()
  const data = catalog.data
  const validation = data ? validate(graph, devices, data, credentials) : undefined
  const selected = graph.nodes.find(node => node.id === selection)
  const selectedNames = selected ? validation?.previous.get(selected.id) ?? [] : []
  const saved = stored.find(item => item.id === graph.id)
  const cleanGraph = (value: Graph): Graph => ({ id: value.id, name: value.name.trim(), nodes: value.nodes.map(node => ({
    id: node.id, type: 'step', position: node.position,
    data: { ...node.data, values: Object.fromEntries(Object.entries(node.data.values ?? {}).filter(([key]) => key !== 'credential')) },
  })), edges: value.edges.map(({ id, source, target, sourceHandle, targetHandle }) => ({ id, source, target, sourceHandle, targetHandle })) })
  const isSaved = Boolean(saved && JSON.stringify(cleanGraph(saved)) === JSON.stringify(cleanGraph(graph)))
  const items = [...basic, ...Object.keys(data?.reads ?? {}).map(action => ({ kind: 'read' as const, action })),
    ...Object.keys(data?.changes ?? {}).map(action => ({ kind: 'change' as const, action }))]

  const matches = items.filter(item => search.trim()
    ? caption(item.kind, item.action).toLowerCase().includes(search.trim().toLowerCase())
    : groups.some(([name,,, kinds]) => name === category && kinds.some(kind => kind === item.kind)))
  const completed = graph.nodes.filter(node => outcomes[node.id]).length
  const failures = graph.nodes.filter(node => node.data.kind !== 'condition' && outcomes[node.id]?.status === 'failed').length
  const inspecting = Boolean(selected || edgeSelection)
  useEffect(() => () => { currentRun.current?.abort(); answer.current?.(false) }, [])
  const change = (next: Graph) => {
    if (running) return
    undoStack.current = [...undoStack.current.slice(-35), graph]
    redoStack.current = []
    setGraph(next); setStatus({}); setOutcomes({}); setJobToShow('')
    setMessage('')
  }
  function undo(redo = false) {
    const source = redo ? redoStack : undoStack
    const target = redo ? undoStack : redoStack
    const value = source.current.pop()
    if (value) { setStatus({}); setOutcomes({}); setJobToShow(''); target.current.push(graph); setGraph(value); setSelection(''); setEdge('') }
  }
  function save() {
    if (!graph.name.trim()) { setError('Enter a workflow name.'); return }
    try {
      const next = [...stored.filter(item => item.id !== graph.id), cleanGraph(graph)]
      localStorage.setItem(storageKey, JSON.stringify(next))
      setStored(next); setError(''); toast.success('Workflow saved on this browser')
    } catch { setError('Browser storage is unavailable or full.') }
  }
  function changeGraph(next: Graph) {
    change(next); setSelection(''); setEdge(''); setCredentials({}); setStatus({}); setOutcomes({}); setError('')
    requestAnimationFrame(() => void flow.fitView({ padding: .24, duration: 180 }))
  }
  function add(nodeData: StepData, position = { x: 120 + graph.nodes.length * 25, y: 300 }) {
    const newNode = step({ ...nodeData }, position)
    change({ ...graph, nodes: [...graph.nodes, newNode] })
    setSelection(newNode.id)
  }
  function remove() {
    const ids = new Set(graph.nodes.filter(node => node.selected || node.id === selection).map(node => node.id))
    change({ ...graph, nodes: graph.nodes.filter(node => !ids.has(node.id)),
      edges: graph.edges.filter(edge => edge.id !== edgeSelection && !edge.selected && !ids.has(edge.source) && !ids.has(edge.target)) })
    setSelection(''); setEdge('')
  }
  function duplicate() {
    const group = graph.nodes.filter(node => node.selected || node.id === selection)
    if (!group.length) return
    const copies = group.map(node => step({ ...node.data }, { x: node.position.x + 45, y: node.position.y + 75 }))
    const idMap = new Map(group.map((node, index) => [node.id, copies[index].id]))
    const links = graph.edges.filter(edge => idMap.has(edge.source) && idMap.has(edge.target))
      .map(edge => ({ ...edge, id: crypto.randomUUID(), source: idMap.get(edge.source)!, target: idMap.get(edge.target)!, selected: false }))
    change({ ...graph, nodes: [...graph.nodes, ...copies], edges: [...graph.edges, ...links] })
    setSelection(copies.at(-1)!.id)
  }
  function clear() {
    setSelection(''); setEdge('')
    setGraph(previous => ({ ...previous, nodes: previous.nodes.map(node => ({ ...node, selected: false })),
      edges: previous.edges.map(edge => ({ ...edge, selected: false })) }))
  }
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (running || (event.target instanceof HTMLElement && event.target.closest('input,textarea,select,[contenteditable=true]'))) return
      const meta = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()
      if (meta && ['s', 'z', 'd'].includes(key)) {
        event.preventDefault()
        if (key === 's') save()
        if (key === 'z') undo(event.shiftKey)
        if (key === 'd') duplicate()
      } else if (key === 'escape') clear()
      else if (key === 'delete') { event.preventDefault(); remove() }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  })
  const nodeChanges: OnNodesChange<Step> = changes => {
    const permitted = changes.filter(item => item.type === 'dimensions' || item.type === 'select' || !running)
    setGraph(previous => ({ ...previous, nodes: applyNodeChanges(permitted, previous.nodes) }))
  }
  const edgeChanges: OnEdgesChange = changes => {
    setGraph(previous => ({ ...previous, edges: applyEdgeChanges(changes.filter(item => !running || item.type === 'select'), previous.edges) }))
  }
  function compatible(connection: Connection | Edge) {
    if (running || connection.source === connection.target) return false
    const from = graph.nodes.find(node => node.id === connection.source)
    const to = graph.nodes.find(node => node.id === connection.target)
    if (!from || !to || from.data.kind === 'end' || to.data.kind === 'start') return false
    if (graph.edges.some(edge => edge.source === from.id && (from.data.kind !== 'condition' || edge.sourceHandle === connection.sourceHandle))) return false
    if (to.data.kind !== 'merge' && graph.edges.some(edge => edge.target === to.id)) return false
    const reachable = new Set([to.id])
    for (const id of reachable) for (const edge of graph.edges) if (edge.source === id) reachable.add(edge.target)
    return !reachable.has(from.id)
  }
  function update(values: Partial<StepData>) {
    change({ ...graph, nodes: graph.nodes.map(node => node.id === selection ? { ...node, data: { ...node.data, ...values } } : node) })
  }
  function decide(decision: boolean) {
    setConfirmation(undefined)
    answer.current?.(decision)
    answer.current = null
  }

  async function run() {
    if (!validation || !data || running || currentRun.current || validation.graphError || Object.keys(validation.problems).length) return
    const controller = new AbortController()
    currentRun.current = controller
    stop.current = false
    setRunning(true); setError(''); setMessage(''); setOpenOutput(true); setOutcomes({}); setJobToShow('')
    setStatus(Object.fromEntries(validation.order.map(node => [node.id, 'queued'])))
    const results = new Map<string, Outcome>()
    const signal = controller.signal
    const executeJob = async (path: string, body: unknown) => {
      const submitted = await request<{ id: string }>(path, body, undefined, false, signal)
      setJobToShow(submitted.id)
      return waitForJob<Job>(request, submitted.id, signal)
    }
    for (const node of validation.order) {
      if (signal.aborted) break
      const inbound = graph.edges.filter(edge => edge.target === node.id)
      const predecessor = inbound.map(edge => ({ source: graph.nodes.find(item => item.id === edge.source), edge, outcome: results.get(edge.source) }))
      const active = predecessor.filter(({ source, edge, outcome }) => {
        if (!outcome || ['skipped', 'cancelled'].includes(outcome.status)) return false
        if (source?.data.kind === 'condition') return edge.sourceHandle === (outcome.status === 'passed' ? 'success' : 'failure')
        return node.data.kind === 'condition' || outcome.status === 'passed'
      })
      const inherited = [...new Set(active.flatMap(({ outcome }) => outcome?.targets ?? []))]
      const names = node.data.kind === 'target' ? inventoryTargets(node.data, devices) : targetFor(node.data, inherited, devices, data)
      let result: Outcome = { status: 'passed', targets: names }
      if (stop.current) result.status = 'cancelled'
      else if (node.data.kind !== 'start' && !active.length) result.status = 'skipped'
      else if (node.data.kind === 'condition') result.status = active[0]?.outcome?.status === 'passed' ? 'passed' : 'failed'
      else if (['test', 'backup', 'read', 'change'].includes(node.data.kind)) {
        setStatus(previous => ({ ...previous, [node.id]: 'running' }))
        try {
          if (!names.length) throw new Error('This path has no compatible target devices.')
          let job: Job
          if (node.data.kind === 'change') {
            const payload = changeInput({ ...node.data, values: { ...node.data.values, credential: credentials[node.id] } as Record<string, string> }, names, data.changes[node.data.action].fields)
            job = await executeJob('/operations/preview', { devices: names, change: payload })
            if (job.status === 'passed' && job.confirmation && !stop.current && !signal.aborted) {
              setConfirmation({ title: caption('change', node.data.action), result: job })
              const confirmed = await new Promise<boolean>(resolve => { answer.current = resolve })
              if (confirmed && !stop.current && !signal.aborted) job = await executeJob('/operations/execute', { confirmation: job.confirmation })
              else result = { ...result, status: 'cancelled', job }
            } else if (job.status === 'passed') result = { ...result, status: 'cancelled', job }
          } else {
            const path = node.data.kind === 'test' ? '/devices/test' : node.data.kind === 'backup' ? '/backups' : '/read'
            job = await executeJob(path, { devices: names, ...(node.data.kind === 'read' ? { resource: node.data.action } : {}) })
          }
          if (result.status !== 'cancelled') result = { ...result, job, status: job.status === 'passed' ? 'passed' : 'failed' }
        } catch (cause) {
          result.status = 'failed'
          if (!signal.aborted) setError(cause instanceof Error ? cause.message : String(cause))
        }
      }
      results.set(node.id, result)
      if (!signal.aborted) {
        setOutcomes(previous => ({ ...previous, [node.id]: result }))
        setStatus(previous => ({ ...previous, [node.id]: result.status }))
      }
    }
    currentRun.current = null
    if (!signal.aborted) {
      setRunning(false); setCredentials({}); onDone()
      const failed = [...results].filter(([id, item]) => item.status === 'failed' && graph.nodes.find(node => node.id === id)?.data.kind !== 'condition').length
      const cancelled = stop.current || [...results.values()].some(item => item.status === 'cancelled')
      if (cancelled) toast.warning('Workflow stopped. Submitted jobs may finish.')
      else if (failed) toast.error(failed + ' workflow step' + (failed === 1 ? '' : 's') + ' failed')
      else toast.success('Workflow finished')
    }
  }

  return <div className="automation stack">
    <div className="canvas-toolbar toolbar">
      <input aria-label="Workflow name" value={graph.name} disabled={running} onChange={event => setGraph({ ...graph, name: event.target.value })}/>
      <small>{isSaved ? 'Saved on this browser' : 'Unsaved changes'}</small>
      <button disabled={running} onClick={save}><Save size={15}/> Save</button>
      <select aria-label="Load workflow" disabled={running} value="" onChange={event => { const item = stored.find(value => value.id === event.target.value); if (item) changeGraph(item) }}><option value="">Load workflow</option>{stored.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select>
      <select aria-label="Starter template" disabled={running} value="" onChange={event => { if (event.target.value) changeGraph(template(event.target.value)) }}><option value="">Starter templates</option>{templates.map(name => <option key={name}>{name}</option>)}</select>
      <button disabled={running} onClick={() => changeGraph(template('Untitled workflow'))}><Plus size={15}/> New</button>
      <button disabled={running} onClick={() => setShowPlan(true)}>Review plan</button>

    </div>
    {(error || catalog.error) && <div className="error padded card" role="alert">{error || catalog.error?.message}</div>}
    {(validation?.graphError || message) && <p className="padded card">{validation?.graphError || message}</p>}
    <div className={'workflow-layout' + (!libraryVisible && !inspecting ? ' library-closed' : '')}>
      {!inspecting && libraryVisible && <aside className="workflow-library card" aria-label="Node library">
        <div className="studio-title"><h2>What happens next?</h2><button aria-label="Close node library" onClick={() => setLibrary(false)}><X size={16}/></button></div>
        <label className="studio-search"><Search size={15}/><input aria-label="Search nodes" placeholder="Search nodes…" value={search} onChange={e => setSearch(e.target.value)}/></label>
        {!search.trim() && category && <button className="quiet" onClick={() => setCategory('')}><ArrowLeft size={14}/>{category}</button>}
        <div className="library-list">
          {!category && !search.trim() ? groups.map(([name, description, Icon]) => <button key={name} onClick={() => setCategory(name)}>
            <Icon size={17}/><span>{name}<small>{description}</small></span><ChevronRight size={14}/>
          </button>) : matches.length ? matches.map(item => {
            const Icon = icons[item.kind]
            return <button key={item.kind + item.action} disabled={running} draggable={!running}
              onDragStart={event => { dragged.current = items.indexOf(item).toString(); event.dataTransfer.effectAllowed = 'copy'; event.dataTransfer.setData('text/plain', dragged.current) }}
              onDragEnd={() => { dragged.current = null }} onClick={() => add(item)}><Icon size={16}/>{caption(item.kind, item.action)}<Plus size={13}/></button>
          }) : <p>No matching nodes</p>}
        </div>
      </aside>}
      <div className="workflow-canvas" onDragOver={event => { if (dragged.current !== null) event.preventDefault() }} onDrop={event => {
        if (dragged.current === null || running) return
        event.preventDefault()
        const item = items[Number(dragged.current)]
        dragged.current = null
        if (item) add(item, flow.screenToFlowPosition({ x: event.clientX, y: event.clientY }))
      }}>
        <ReactFlow nodes={graph.nodes.map(node => ({ ...node, data: { ...node.data, invalid: Boolean(validation?.problems[node.id]), note: validation?.problems[node.id], status: status[node.id] } }))}
          edges={graph.edges.map(edge => ({ ...edge, label: edge.sourceHandle === 'success' ? 'Success' : edge.sourceHandle === 'failure' ? 'Failure' : undefined,
            animated: running && status[edge.target] === 'running',
            style: { stroke: edge.sourceHandle === 'failure' ? 'var(--destructive)' : 'var(--wire)', strokeWidth: edge.selected ? 4 : 1.5 } }))}
          nodeTypes={nodeTypes} onNodesChange={nodeChanges} onEdgesChange={edgeChanges} isValidConnection={compatible}
          onConnect={conn => { if (compatible(conn)) change({ ...graph, edges: addEdge(conn, graph.edges) }) }}
          onNodeDragStart={() => { undoStack.current.push(graph); redoStack.current = [] }} onNodeClick={(_, node) => { setSelection(node.id); setEdge('') }}
          onEdgeClick={(_, edge) => { setEdge(edge.id); setSelection('') }} onPaneClick={() => { setSelection(''); setEdge('') }}
          deleteKeyCode={null} nodesDraggable={!running} nodesConnectable={!running} fitView fitViewOptions={{ padding: .12 }} minZoom={.15}>
          <Background gap={19} size={1} color="var(--dot)"/>
        </ReactFlow>
        {!libraryVisible && !inspecting && <button className="studio-open" onClick={() => setLibrary(true)}><Plus size={16}/> Node library</button>}
        <div className="studio-dock" role="toolbar" aria-label="Workflow controls">
      {running ? <button onClick={() => { stop.current = true; decide(false); setMessage('Stopping after the active job finishes.') }}><Square size={15}/> Stop workflow</button> :
        <button className="primary" disabled={Boolean(!validation || validation.graphError || Object.keys(validation.problems).length)} onClick={() => void run()}><Play size={15}/> Run workflow</button>}
          <button title="Zoom out" aria-label="Zoom out" onClick={() => void flow.zoomOut()}><Minus size={16}/></button>
          <button title="Zoom in" aria-label="Zoom in" onClick={() => void flow.zoomIn()}><Plus size={16}/></button>
          <button title="Fit view" aria-label="Fit view" onClick={() => void flow.fitView({ padding: .12, duration: 200 })}><Maximize size={15}/></button>
      <button title="Undo" aria-label="Undo" disabled={running || !undoStack.current.length} onClick={() => undo()}><Undo2 size={15}/></button>
      <button title="Redo" aria-label="Redo" disabled={running || !redoStack.current.length} onClick={() => undo(true)}><Redo2 size={15}/></button>

        </div>
        {(running || completed > 0) && <div className="studio-progress" role="status">
          <b>{running ? 'Running' : failures ? 'Failed' : Object.values(status).includes('cancelled') ? 'Stopped' : 'Finished'}</b>
          <span>{completed} / {graph.nodes.length} steps</span>
          <progress value={completed} max={graph.nodes.length}/>
        </div>}
      </div>
      {inspecting && <aside className="workflow-inspector card padded stack">
        <div className="studio-title"><button onClick={() => { clear(); setLibrary(true) }}><ArrowLeft size={15}/> Node library</button><button aria-label="Close inspector" onClick={clear}><X size={15}/></button></div>
        <h2>{selected ? caption(selected.data.kind, selected.data.action) : edgeSelection ? 'Selected connection' : 'Node inspector'}</h2>

        {edgeSelection && <button disabled={running} onClick={remove}>Disconnect</button>}
        {selected && <>
          {validation?.problems[selected.id] && <p className="error" role="alert">{validation.problems[selected.id]}</p>}
          {selected.data.kind === 'target' && <><label>Target mode<select disabled={running} value={selected.data.targetMode ?? 'all'} onChange={e => update({ targetMode: e.target.value as StepData['targetMode'] })}><option value="all">All compatible devices</option><option value="selection">Select devices</option><option value="role">Filter by role</option></select></label>
            {selected.data.targetMode === 'role' && <label>Device role<select value={selected.data.role ?? ''} disabled={running} onChange={e => update({ role: e.target.value as StepData['role'] })}><option value="">Choose a role</option><option value="router">Router</option><option value="switch">Switch</option></select></label>}
            {selected.data.targetMode === 'selection' && devices.map(d => <label key={d.name} className="check"><input type="checkbox" disabled={running} checked={selected.data.targets?.includes(d.name) ?? false} onChange={e => update({ targets: e.target.checked ? [...(selected.data.targets ?? []), d.name] : selected.data.targets?.filter(name => name !== d.name) })}/>{d.name}</label>)}</>}
          {selected.data.kind === 'condition' && <p>Connect Success to the green path and Failure to the red path. The previous job determines which path runs.</p>}
          {selectedNames.length > 0 && <div className="status-pill">{selectedNames.join(', ')}</div>}
          {selected.data.kind === 'change' && (data?.changes[selected.data.action]?.fields ?? []).flatMap(field =>
            field === 'address' && selectedNames.length > 1 ? selectedNames.map(name => ({ name: 'address_' + name, field, title: 'IPv4 address / prefix for ' + name })) :
            [{ name: field, field, title: fieldNames[field] ?? field }]).map(({ name, field, title }) =>
              <label key={name}>{title}{field === 'enabled' ? <select disabled={running} value={selected.data.values?.[name] ?? ''} onChange={e => update({ values: { ...selected.data.values, [name]: e.target.value } })}>
                <option value="">Select state</option><option value="true">Enable</option><option value="false">Disable</option></select> :
                <input disabled={running} autoComplete="off" type={field === 'credential' ? 'password' : field in numbers ? 'number' : 'text'}
                  value={field === 'credential' ? credentials[selected.id] ?? '' : selected.data.values?.[name] ?? ''} onChange={e => {
                    if (field === 'credential') setCredentials(previous => ({ ...previous, [selected.id]: e.target.value }))
                    else update({ values: { ...selected.data.values, [name]: e.target.value } })
                  }}/>}</label>)}
          <div className="toolbar"><button disabled={running} onClick={duplicate}><Copy size={15}/> Duplicate</button><button disabled={running} onClick={remove}><Trash2 size={15}/> Remove</button></div>
        </>}
      </aside>}
    </div>
    <section className="card execution-drawer">
      <div className="section-header"><h2><Terminal size={16}/> Execution output</h2><button onClick={() => setOpenOutput(!openOutput)}>{openOutput ? 'Collapse' : 'Expand'}</button></div>
      {openOutput && <div className="padded stack">
        {Object.keys(status).length === 0 ? <p>Run a validated workflow to see its results.</p> : graph.nodes.map(node => status[node.id] && <div className="execution-line" key={node.id}><b>{caption(node.data.kind, node.data.action)}</b><span className={'badge ' + status[node.id]}>{status[node.id]}</span>
          {outcomes[node.id]?.job && <button onClick={() => setJobToShow(outcomes[node.id]!.job!.id)}>View job</button>}</div>)}
        {jobToShow && <Console key={jobToShow} jobId={jobToShow} request={request} onClose={() => setJobToShow('')}/>}
      </div>}
    </section>
    <Dialog open={showPlan} onOpenChange={setShowPlan}><DialogContent>
      <DialogTitle>Workflow plan</DialogTitle><DialogDescription>Changes pause for a device command preview and your confirmation. Dependent steps wait for actual results.</DialogDescription>
      <ol className="plan-list">{validation?.order.map(node => <li key={node.id}><b>{caption(node.data.kind, node.data.action)}</b> {(validation.previous.get(node.id) ?? []).join(', ')}
        {validation.problems[node.id] && <span className="error"> · {validation.problems[node.id]}</span>}</li>)}</ol>
      <button onClick={() => setShowPlan(false)}>Close</button>
    </DialogContent></Dialog>
    <Dialog open={Boolean(confirmation)} onOpenChange={open => { if (!open) decide(false) }}><DialogContent>
      <DialogTitle>{confirmation?.title}</DialogTitle><DialogDescription>Review the commands for each target. The backend backs up each device before changing it.</DialogDescription>
      <div className="preview-results">{Object.entries(confirmation?.result.results ?? {}).map(([name, item]) =>
        <div key={name}><b>{name}</b><pre className="command-preview">{item.commands?.join('\n')}</pre></div>)}</div>
      <div className="toolbar"><button onClick={() => decide(false)}>Skip change</button><button className="primary" onClick={() => decide(true)}>Confirm change</button></div>
    </DialogContent></Dialog>
  </div>
}
export default function Automation(props: Props) {
  return <ReactFlowProvider><Workspace {...props}/></ReactFlowProvider>
}

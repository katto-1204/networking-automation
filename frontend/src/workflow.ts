import type { Edge, Node, XYPosition } from '@xyflow/react'
import type { Device, Job } from './panels'

export type Kind = 'start' | 'end' | 'target' | 'test' | 'backup' | 'read' | 'change' | 'condition' | 'merge'
export type Catalog = { changes: Record<string, { roles: string[]; fields: string[] }>; reads: Record<string, { roles: string[]; command: string }> }
export type StepData = {
  kind: Kind; action: string; targetMode?: 'all' | 'selection' | 'role'; targets?: string[]; role?: 'router' | 'switch'
  values?: Record<string, string>; status?: string; note?: string; invalid?: boolean
}
export type Step = Node<StepData, 'step'>
export type Graph = { id: string; name: string; nodes: Step[]; edges: Edge[] }
export type Outcome = { status: 'passed' | 'failed' | 'skipped' | 'cancelled'; targets: string[]; job?: Job }
export const storageKey = 'netops-workflows-v2'
export const savedWorkflows = (): Graph[] => {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(storageKey) || '[]')
    return Array.isArray(value) ? value.filter(item => item && typeof item.id === 'string' && typeof item.name === 'string' &&
      Array.isArray(item.nodes) && Array.isArray(item.edges)) : []
  } catch { return [] }
}

const captions: Record<string, string> = { start: 'Start', end: 'End', target: 'Select targets', test: 'Test SSH', backup: 'Back up configuration',
  condition: 'Check previous result', merge: 'Merge paths', descriptions: 'Read descriptions', ssh: 'Read SSH capabilities',
}
export function caption(kind: Kind, action = '') {
  return captions[action] ?? captions[kind] ?? ((kind === 'read' ? 'Read ' : '') + action.replaceAll('-', ' '))
}
export function step(data: StepData, position: XYPosition): Step {
  return { id: crypto.randomUUID(), type: 'step', position, data }
}

export function template(name = 'Test Network Connectivity'): Graph {
  const start = step({ kind: 'start', action: '' }, { x: 0, y: 130 })
  const target = step({ kind: 'target', action: '', targetMode: 'all' }, { x: 218, y: 48 })
  const sets: Record<string, StepData[]> = {
    'Test Network Connectivity': [{ kind: 'test', action: '' }],
    'Back Up All Devices': [{ kind: 'backup', action: '' }],
    'Create Loopback on Two Routers': [{ kind: 'change', action: 'create-loopback' }],
    'Update Interface Descriptions': [{ kind: 'change', action: 'update-description' }],
    'Create VLAN': [{ kind: 'change', action: 'create-vlan' }],
    'Delete Test Loopback': [{ kind: 'change', action: 'delete-loopback' }],
    'Verify Network Configuration': [{ kind: 'read', action: 'running' }, { kind: 'read', action: 'startup' }],
    'Complete CRUD Demonstration': [{ kind: 'change', action: 'create-loopback' }, { kind: 'read', action: 'interfaces' },
      { kind: 'change', action: 'update-description' }, { kind: 'change', action: 'delete-loopback' }],
  }
  const middle = sets[name] ?? []
  if (middle.some(item => item.kind === 'change')) {
    target.data.targetMode = 'role'
    target.data.role = name === 'Create VLAN' ? 'switch' : 'router'
  }
  const nodes = [start, target, ...middle.map((data, index) => step(data, { x: 436 + index * 218, y: index % 2 ? 48 : 166 })),
    step({ kind: 'end', action: '' }, { x: 436 + middle.length * 218, y: middle.length % 2 ? 86 : 166 })]
  return { id: crypto.randomUUID(), name, nodes, edges: nodes.slice(1).map((node, i) => ({
    id: nodes[i].id + '-' + node.id, source: nodes[i].id, target: node.id,
  })) }
}
export const templates = ['Test Network Connectivity', 'Back Up All Devices', 'Create Loopback on Two Routers',
  'Update Interface Descriptions', 'Create VLAN', 'Delete Test Loopback', 'Verify Network Configuration', 'Complete CRUD Demonstration']

export function inventoryTargets(data: StepData, inventory: Device[]) {
  return inventory.filter(device => data.targetMode === 'selection' ? data.targets?.includes(device.name) :
    data.targetMode === 'role' ? device.role === data.role : true).map(device => device.name)
}
export function targetFor(data: StepData, previous: string[], inventory: Device[], catalog: Catalog) {
  const spec = data.kind === 'change' ? catalog.changes[data.action] : data.kind === 'read' ? catalog.reads[data.action] : null
  return previous.filter(name => inventory.some(d => d.name === name && (!spec || spec.roles.includes(d.role))))
}
export const numbers: Record<string, [number, number]> = {
  vlan: [2, 4094], process: [1, 65535], area: [0, 4294967295], cost: [1, 65535],
}
const validIPv4 = (text: string) => {
  const parts = text.split('.')
  return parts.length === 4 && parts.every(part => /^(?:0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255)
}
export function errorFor(field: string, value: string) {
  if (!value.trim()) return 'Enter a value.'
  if (field in numbers) {
    const [min, max] = numbers[field]
    if (!/^\d+$/.test(value) || Number(value) < min || Number(value) > max) return 'Use a whole number from ' + min + ' to ' + max + '.'
  }
  if (field === 'address' || field === 'prefix') {
    const [address, prefix, extra] = value.split('/')
    if (extra !== undefined || !validIPv4(address) || !/^(?:[0-9]|[12][0-9]|3[0-2])$/.test(prefix ?? '')) return 'Enter IPv4 address/prefix, for example 10.10.22.1/32.'
  }
  if (field === 'next_hop' && !validIPv4(value)) return 'Enter an IPv4 address.'
  return ''
}
export function changeInput(data: StepData, names: string[], fields: string[]) {
  const payload: Record<string, unknown> = { operation: data.action }
  for (const field of fields) {
    if (field === 'address' && names.length > 1) {
      const entries = names.map(name => [name, data.values?.['address_' + name]?.trim() ?? ''])
      if (entries.some(([, value]) => errorFor('address', value))) throw new Error('Enter an address/prefix for each selected device.')
      if (new Set(entries.map(([, value]) => value.split('/')[0])).size !== entries.length) throw new Error('Use a distinct IP address for each device.')
      payload.addresses = Object.fromEntries(entries)
      continue
    }
    const value = data.values?.[field]?.trim() ?? ''
    const error = errorFor(field, value)
    if (error) throw new Error(field.replaceAll('_', ' ') + ' · ' + error)
    payload[field] = field === 'enabled' ? value === 'true' : field in numbers ? Number(value) : value
  }
  return payload
}

export function validate(graph: Graph, inventory: Device[], catalog: Catalog, credentials: Record<string, string>) {
  const problems: Record<string, string> = {}
  const byId = new Map(graph.nodes.map(node => [node.id, node]))
  const starts = graph.nodes.filter(node => node.data.kind === 'start')
  const order: Step[] = []
  const previous = new Map<string, string[]>()
  let graphError = starts.length !== 1 ? 'Add exactly one Start node.' : ''
  const remaining = new Set(graph.nodes.map(node => node.id))
  if (graph.edges.some(edge => !byId.has(edge.source) || !byId.has(edge.target))) graphError = 'Repair connections to missing nodes.'
  while (remaining.size) {
    const next = [...remaining].find(id => graph.edges.every(edge => edge.target !== id || !remaining.has(edge.source)))
    if (!next) { graphError = 'Remove the cycle before running.'; break }
    remaining.delete(next)
    const node = byId.get(next)!
    order.push(node)
    const inbound = graph.edges.filter(edge => edge.target === next)
    const outbound = graph.edges.filter(edge => edge.source === next)
    const type = node.data.kind
    if (type !== 'start' && !inbound.length) problems[next] = 'Connect this node to a reachable path.'
    if (type === 'start' && inbound.length) problems[next] = 'Start cannot have an incoming connection.'
    if (inbound.length > 1 && type !== 'merge') problems[next] = 'Use Merge before joining paths.'
    if (type === 'end' && outbound.length) problems[next] = 'End cannot have outgoing connections.'
    if (type === 'condition' && (outbound.length !== 2 || new Set(outbound.map(edge => edge.sourceHandle)).size !== 2
      || outbound.some(edge => !['success', 'failure'].includes(edge.sourceHandle ?? '')))) problems[next] = 'Connect one Success and one Failure path.'
    if (outbound.length > 1 && type !== 'condition') problems[next] = 'Use a condition to split paths.'
    if (type === 'merge' && inbound.length < 2) problems[next] = 'Connect two or more paths to Merge.'
    const inherited = [...new Set(inbound.flatMap(edge => previous.get(edge.source) ?? []))]
    const names = type === 'target' ? inventoryTargets(node.data, inventory) :
      targetFor(node.data, inherited, inventory, catalog)
    previous.set(next, names)
    if (['target', 'read', 'change', 'test', 'backup'].includes(type) && !names.length) problems[next] ??= 'Select compatible inventory devices upstream.'
    if (type === 'read' && !catalog.reads[node.data.action]) problems[next] ??= 'This read is unavailable.'
    if (type === 'change') {
      const config = catalog.changes[node.data.action]
      if (!config) problems[next] ??= 'This change is unavailable.'
      else {
        try {
          changeInput({ ...node.data, values: { ...node.data.values, credential: credentials[next] } as Record<string, string> }, names, config.fields)
          const resource = node.data.values?.interface
          if (resource && inventory.some(d => names.includes(d.name) && d.management_interface.toLowerCase() === resource.toLowerCase())) {
            throw new Error('The management interface is protected.')
          }
          if (node.data.values?.vlan && [1, 100, 1002, 1003, 1004, 1005].includes(Number(node.data.values.vlan))) {
            throw new Error('This VLAN is reserved for the lab.')
          }
        } catch (error) { problems[next] ??= error instanceof Error ? error.message : String(error) }
      }
    }
  }
  if (!graph.nodes.some(node => node.data.kind === 'end')) graphError ||= 'Add an End node.'
  return { graphError, problems, order, previous }
}

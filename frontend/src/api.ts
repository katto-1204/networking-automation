import { z } from 'zod'

const statuses = z.enum(['queued', 'running', 'passed', 'partial', 'failed', 'cancelled'])
const job = z.object({ id: z.string(), status: statuses, total: z.number(), operation: z.string(), results: z.record(z.string(), z.object({
  status: z.string(), execution: z.string().optional(), verification: z.string().optional(), save: z.string().optional(),
}).passthrough()) }).passthrough()
const device = z.object({ name: z.string(), host: z.string(), role: z.enum(['router', 'switch']), port: z.number(), management_interface: z.string(), connectivity: z.object({
  reachable: z.boolean(), checked_at: z.string(),
}).passthrough().nullish() }).passthrough()
const backup = z.object({ id: z.string(), filename: z.string(), device: z.string(), type: z.string(), size: z.number(), updated: z.string() }).passthrough()
const started = z.object({ id: z.string() })
const entry = z.object({ roles: z.array(z.string()) })
const contracts: Record<string, z.ZodType> = {
  '/lab-check': z.object({ checked: z.string(), eve: z.boolean(), devices: z.array(z.object({
    name: z.string(), answered: z.boolean(), pinned: z.boolean().nullable(), configured: z.boolean(),
  })) }),
  '/dashboard': z.object({ devices: z.array(device), operations: z.array(job), backups: z.array(backup) }),
  '/catalog': z.object({ reads: z.record(z.string(), entry.extend({ command: z.string() })),
    changes: z.record(z.string(), entry.extend({ fields: z.array(z.string()) })) }),
  '/operations': z.array(job),
  '/backups': z.array(backup),
  '/settings': z.object({ timeout: z.number(), workers: z.number(), refresh: z.number() }).passthrough(),
}

export type Requester = <T>(path: string, data?: unknown, method?: string, raw?: boolean, signal?: AbortSignal) => Promise<T>
export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}

export function client(token: string): Requester {
  return async <T,>(path: string, data?: unknown, method = 'POST', raw = false, signal?: AbortSignal) => {
    const response = await fetch('/api' + path, {
      method: data === undefined ? 'GET' : method, signal,
      headers: { Authorization: 'Bearer ' + token, ...(data === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: data === undefined ? undefined : JSON.stringify(data),
    }).catch(error => {
      if (signal?.aborted) throw error
      throw new ApiError('The local API could not be reached. Check that the services are running.', 0)
    })
    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new ApiError(typeof error.detail === 'string' ? error.detail : 'The local API rejected the request.', response.status)
    }
    if (raw) return await response.text() as T
    const value = await response.json().catch(() => { throw new ApiError('The API returned an unreadable response.', response.status) })
    const schema = path.startsWith('/jobs/') ? job : data !== undefined && path !== '/settings' ? started : contracts[path]
    const checked = schema?.safeParse(value)
    if (checked && !checked.success) throw new ApiError('Unexpected response from ' + path + '.', response.status)
    return value as T
  }
}

export async function waitForJob<T extends { status: string }>(request: Requester, id: string, signal?: AbortSignal): Promise<T> {
  for (;;) {
    const result = await request<T>('/jobs/' + id, undefined, undefined, false, signal)
    if (!['queued', 'running'].includes(result.status)) return result
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        signal?.removeEventListener('abort', interrupt)
        resolve()
      }, 1200)
      function interrupt() {
        window.clearTimeout(timer)
        reject(new DOMException('Stopped waiting for the job', 'AbortError'))
      }
      if (signal?.aborted) interrupt()
      else signal?.addEventListener('abort', interrupt, { once: true })
    })
  }
}

export function downloadFile(name: string, text: string, type = 'text/plain') {
  const address = URL.createObjectURL(new Blob([text], { type }))
  const anchor = document.createElement('a')
  anchor.href = address
  anchor.download = name
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(address), 1000)
}

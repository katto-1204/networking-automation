import { existsSync, readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

async function unlock(page: Page) {
  await page.goto('/')
  await page.getByLabel('Operator key').fill(readFileSync('../.api-token', 'utf8').trim())
  await page.getByRole('button', { name: 'Unlock', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()
}
const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name, exact: true })

test('command palette opens inventory devices, search filters, help and onboarding', async ({ page }) => {
  await unlock(page)
  await page.keyboard.press('Control+k')
  await page.getByRole('textbox', { name: 'Search commands' }).fill('SW1')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'SW1', level: 1 })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Device views' }).getByRole('button', { name: 'VLANs', exact: true })).toBeVisible()
  await nav(page, 'Devices').click()
  await page.getByLabel('Filter device role').selectOption('router')
  await expect(page.getByRole('button', { name: /R1/ }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: /SW1/ })).toHaveCount(0)
  await page.getByLabel('Search devices').fill('no such device')
  await expect(page.getByText('No matching devices')).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await page.getByRole('button', { name: 'Card view' }).click()
  await expect(page.locator('.equipment-grid article')).toHaveCount(3)
  await nav(page, 'Help').click()
  await page.getByLabel('Search help').fill('static routing')
  await expect(page.getByText('Static routing and OSPF', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Restart onboarding' }).click()
  await expect(page.getByRole('dialog')).toContainText('Step 1 of 7')
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('Step 2 of 7')
  await page.getByRole('button', { name: 'Skip', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Resume onboarding' })).toBeVisible()
})

test('topology selects equipment, saves a dragged layout, and exports a real SVG', async ({ page }) => {
  await unlock(page)
  await nav(page, 'Network Topology').click()
  const router = page.locator('.react-flow__node[data-id="R1"]')
  await expect(router).toBeVisible()
  await expect(page.getByRole('button', { name: 'Zoom In' })).toBeVisible()
  const zoomContrast = await page.getByRole('button', { name: 'Zoom In' }).evaluate(button => {
    const style = getComputedStyle(button)
    return style.backgroundColor !== style.color && style.backgroundColor !== 'rgb(254, 254, 254)'
  })
  expect(zoomContrast).toBe(true)
  await router.click()
  await expect(page.getByRole('complementary', { name: 'Topology inspector' })).toContainText(existsSync('../.state/containerlab.active') ? '127.0.0.1' : '192.168.56.21')
  await page.getByRole('button', { name: 'Close inspector' }).click()
  const box = await router.boundingBox()
  if (!box) throw new Error('R1 has no rendered position')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 41, box.y + box.height / 2 - 22, { steps: 7 })
  await page.mouse.up()
  await page.getByRole('button', { name: 'Save layout', exact: true }).click()
  const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem('netops-topology-layout-v2') || '{}').R1)
  expect(persisted.x).not.toBe(40)
  await nav(page, 'Overview').click()
  await nav(page, 'Network Topology').click()
  await expect(router).toBeVisible()
  await page.getByRole('button', { name: 'Save layout', exact: true }).click()
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('netops-topology-layout-v2') || '{}').R1)).toEqual(persisted)
  await page.getByLabel('Edge shape').selectOption('curved')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'SVG', exact: true }).click()
  const exported = await download
  expect(exported.suggestedFilename()).toBe('network-topology.svg')
  const target = await exported.path()
  expect(readFileSync(target!, 'utf8')).toContain(existsSync('../.state/containerlab.active') ? '127.0.0.1' : '192.168.56.21')
  if (process.env.NETOPS_CAPTURE_EVIDENCE) await page.screenshot({ path: '../docs/redesign-topology.png' })
})

test('workflow validates, saves, reloads, and runs the real connectivity job', async ({ page }) => {
  test.skip(existsSync('../.state/containerlab.active') || existsSync('../known_hosts'), 'This test verifies the real missing host-key failure path.')
  await unlock(page)
  await nav(page, 'Automation').click()
  await expect(page.getByRole('button', { name: 'Run workflow' })).toBeEnabled()
  await page.getByRole('button', { name: /^Flow Start/ }).click()
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(page.getByText('Add exactly one Start node.', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Run workflow' })).toBeDisabled()
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await page.getByLabel('Workflow name').fill('Saved connectivity check')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Saved on this browser', { exact: true })).toBeVisible()
  await nav(page, 'Overview').click()
  await nav(page, 'Automation').click()
  await page.getByLabel('Load workflow').selectOption({ label: 'Saved connectivity check' })
  await expect(page.getByLabel('Workflow name')).toHaveValue('Saved connectivity check')
  if (process.env.NETOPS_CAPTURE_EVIDENCE) await page.screenshot({ path: '../docs/redesign-automation.png' })
  await page.getByRole('button', { name: 'Run workflow' }).click()
  await expect(page.getByLabel('Job progress')).toContainText('3 / 3 devices · failed')
  await expect(page.locator('.execution-line').filter({ hasText: 'End' })).toContainText('skipped')
  await expect(page.locator('.studio-progress')).toContainText('Failed')
  await expect(page.locator('.studio-progress progress')).toHaveJSProperty('value', 4)
})

test('workflow library, inspector and dock fit a narrow screen', async ({ page }) => {
  await unlock(page)
  await nav(page, 'Automation').click()
  await page.setViewportSize({ width: 360, height: 800 })
  await page.getByLabel('Search nodes').fill('Test SSH')
  await page.locator('.library-list button').click()
  await expect(page.locator('.workflow-inspector')).toContainText('Test SSH')
  await page.getByRole('button', { name: 'Close inspector' }).click()
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await page.getByRole('button', { name: 'Fit view' }).click()
  for (const selector of ['body', '.workflow-layout', '.studio-dock', '.workflow-library']) {
    expect(await page.locator(selector).evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  }
})

test('refreshes live interfaces through the real API and opens the output error view', async ({ page }) => {
  test.skip(existsSync('../.state/containerlab.active') || existsSync('../known_hosts'), 'This test verifies the real missing host-key failure path.')
  await unlock(page)
  await nav(page, 'Interfaces').click()
  await page.getByRole('button', { name: 'Refresh interfaces' }).click()
  await expect(page.getByLabel('Job progress')).toContainText('3 / 3 devices · failed')
  await page.getByRole('button', { name: 'Errors', exact: true }).click()
  await expect(page.getByLabel('Job progress')).toContainText('verified SSH host key')
  await expect(page.getByText('No matching rows. Inspect the device job output for details.')).toBeVisible()
})

test('isolated API fixture verifies command review, apply confirmation and separate save status', async ({ page }) => {
  await unlock(page)
  await nav(page, 'Operations').click()
  let applied = 0
  const preview = { id: 'isolated-preview', status: 'passed', total: 1, operation: 'create-loopback',
    results: { R1: { status: 'passed', commands: ['interface Loopback220', 'ip address 10.10.22.1 255.255.255.255'] } }, confirmation: 'isolated-proof' }
  const executed = { id: 'isolated-execution', status: 'partial', total: 1, operation: 'create-loopback',
    results: { R1: { status: 'partial', execution: 'passed', verification: 'passed', save: 'failed', persistence: 'pending', error: 'Fixture save failure' } } }
  await page.route('**/api/operations/preview', route => route.fulfill({ json: { id: preview.id } }))
  await page.route('**/api/jobs/' + preview.id, route => route.fulfill({ json: preview }))
  await page.route('**/api/operations/execute', route => {
    expect(route.request().postDataJSON()).toEqual({ confirmation: 'isolated-proof' })
    applied++
    return route.fulfill({ json: { id: executed.id } })
  })
  await page.route('**/api/jobs/' + executed.id, route => route.fulfill({ json: executed }))
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await page.getByLabel('R1', { exact: true }).check()
  await page.getByLabel('Interface', { exact: true }).fill('Loopback220')
  await page.getByLabel('IPv4 address / prefix', { exact: true }).fill('10.10.22.1/32')
  await page.getByRole('button', { name: 'Preview commands' }).click()
  await expect(page.getByLabel('Command preview')).toContainText('interface Loopback220')
  expect(applied).toBe(0)
  await page.getByRole('button', { name: 'Review and apply' }).click()
  await page.getByRole('button', { name: 'Apply change' }).click()
  await expect(page.getByLabel('Job progress')).toContainText('Save failed')
  expect(applied).toBe(1)
})

test('isolated backup fixture renders a sanitized diff and downloads its configuration', async ({ page }) => {
  await unlock(page)
  const backups = [
    { id: 'old', filename: 'prior.txt', device: 'R1', type: 'manual', size: 30, job: 'older-job', updated: '2026-12-12T10:00:00Z' },
    { id: 'new', filename: 'next.txt', device: 'R1', type: 'manual', size: 32, job: 'newer-job', updated: '2026-12-13T10:00:00Z' },
  ]
  await page.route('**/api/backups', route => route.fulfill({ json: backups }))
  await page.route('**/api/backups/old/compare/new', route => route.fulfill({ body: '-hostname prior\n+hostname next\n', contentType: 'text/plain' }))
  await page.route('**/api/backups/new?download=true', route => route.fulfill({ body: 'hostname next\n', contentType: 'text/plain' }))
  await nav(page, 'Configuration Backups').click()
  await page.getByLabel('Filter backup device').selectOption('R1')
  await page.getByLabel('Earlier backup').selectOption('old')
  await page.getByLabel('Later backup').selectOption('new')
  await page.getByRole('button', { name: 'Compare' }).click()
  await expect(page.locator('.diff-add')).toContainText('+hostname next')
  await expect(page.locator('.diff-remove')).toContainText('-hostname prior')
  const saved = page.waitForEvent('download')
  await page.getByRole('row').filter({ hasText: 'newer-job' }).getByRole('button', { name: 'Download' }).click()
  expect((await saved).suggestedFilename()).toBe('next.txt')
})

test('workflow routes a real failed SSH job through the Failure branch', async ({ page }) => {
  test.skip(existsSync('../.state/containerlab.active') || existsSync('../known_hosts'), 'This case requires the absent host-key precondition.')
  await unlock(page)
  await page.evaluate(() => {
    const definitions = [
      ['start', 'start', 0, 130], ['target', 'target', 190, 130], ['test', 'test', 380, 130],
      ['condition', 'condition', 570, 130], ['success-end', 'end', 760, 60], ['failure-end', 'end', 760, 220],
    ] as const
    const paths = [
      ['start', 'target', null], ['target', 'test', null], ['test', 'condition', null],
      ['condition', 'success-end', 'success'], ['condition', 'failure-end', 'failure'],
    ] as const
    localStorage.setItem('netops-workflows-v2', JSON.stringify([{
      id: 'failure-path', name: 'Failure branch check',
      nodes: definitions.map(([id, kind, x, y]) => ({ id, type: 'step', position: { x, y }, data: { kind, action: '', targetMode: 'all' } })),
      edges: paths.map(([source, target, sourceHandle]) => ({ id: source + '-' + target, source, target, sourceHandle })),
    }]))
  })
  await nav(page, 'Automation').click()
  await page.getByLabel('Load workflow').selectOption({ label: 'Failure branch check' })
  await page.getByRole('button', { name: 'Run workflow' }).click()
  await expect(page.locator('.react-flow__node[data-id="success-end"]')).toContainText('skipped')
  await expect(page.locator('.react-flow__node[data-id="failure-end"]')).toContainText('passed')
})

test('isolated IOS fixture parses observed interfaces and renders the actual port diagram', async ({ page }) => {
  await unlock(page)
  await page.route('**/api/read', async route => {
    const body = route.request().postDataJSON()
    await route.fulfill({ json: { id: 'fixture-' + body.resource } })
  })
  const readResult = (resource: string, output: string) => ({
    id: 'fixture-' + resource, operation: resource, total: 1, status: 'passed',
    results: { SW1: { status: 'passed', execution: 'passed', verification: 'read', save: 'pending', persistence: 'pending', output } },
  })
  await page.route('**/api/jobs/fixture-interfaces', route => route.fulfill({ json: readResult('interfaces',
    'Interface              IP-Address      OK? Method Status                Protocol\nGigabitEthernet0/0     unassigned      YES unset  up                    up\nGigabitEthernet0/1     unassigned      YES unset  administratively down down\nVlan100                192.168.56.23   YES manual up                    up') }))
  await page.route('**/api/jobs/fixture-descriptions', route => route.fulfill({ json: readResult('descriptions',
    'Interface                      Status         Protocol Description\nGi0/0                          up             up       Management bridge') }))
  await nav(page, 'Devices').click()
  await page.getByRole('button', { name: /SW1 IOSvL2 switch/ }).click()
  await page.getByRole('navigation', { name: 'Device views' }).getByRole('button', { name: 'Interfaces' }).click()
  await page.getByRole('button', { name: 'Refresh interfaces' }).click()
  const ports = page.getByLabel('Observed ports')
  await expect(ports.getByRole('button')).toHaveCount(3)
  await expect(ports.getByRole('button', { name: /GigabitEthernet0\/1/ })).toContainText('Administratively down')
  await ports.getByRole('button', { name: /GigabitEthernet0\/0/ }).click()
  await expect(page.getByRole('cell', { name: 'Management bridge' })).toBeVisible()
})

test('overview checks lab ports separately from SSH login', async ({ page }) => {
  await unlock(page)
  await page.getByRole('button', { name: 'Check lab setup' }).click()
  const result = page.getByRole('status', { name: 'Lab check results' })
  await expect(result).toContainText('No login attempted', { timeout: 15000 })
  for (const name of ['R1', 'R2', 'SW1']) await expect(result).toContainText(name)
})

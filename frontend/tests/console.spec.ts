import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

test('locks, displays inventory, and navigates all local screens', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Unlock the lab console' })).toBeVisible()
  await page.getByLabel('Operator key').fill(readFileSync('../.api-token', 'utf8').trim())
  await page.getByRole('button', { name: 'Unlock', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()
  const nav = page.getByRole('navigation', { name: 'Main navigation' })
  for (const name of ['Network Topology', 'Devices', 'Interfaces', 'VLANs', 'Routing', 'Operations', 'Automation', 'Configuration Backups', 'Activity', 'Help', 'Settings']) {
    await nav.getByRole('button', { name, exact: true }).click()
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
  }
  await page.getByRole('button', { name: 'Use light mode' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.getByRole('button', { name: 'Use dark mode' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.setViewportSize({ width: 360, height: 720 })
  await nav.getByRole('button', { name: 'Operations', exact: true }).click()
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Preview commands' })).toBeDisabled()
  await page.getByLabel('R1', { exact: true }).check()
  await page.getByLabel('R2', { exact: true }).check()
  await expect(page.getByLabel('IPv4 address / prefix for R1')).toBeVisible()
  await expect(page.getByLabel('IPv4 address / prefix for R2')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})

test('reports the actual missing host key without requesting a change', async ({ page }) => {
  test.skip(existsSync('../.state/containerlab.active') || existsSync('../known_hosts'), 'This case applies before the lab host keys are installed')
  await page.goto('/')
  await page.getByLabel('Operator key').fill(readFileSync('../.api-token', 'utf8').trim())
  await page.getByRole('button', { name: 'Unlock', exact: true }).click()
  await page.getByRole('button', { name: 'Test connections' }).click()
  await expect(page.getByLabel('Job progress')).toContainText('3 / 3 devices · failed')
  await expect(page.getByText('Pin the device\'s verified SSH host key in known_hosts first').first()).toBeVisible()
  await page.getByRole('button', { name: 'Close job output' }).click()
  await expect(page.locator('.device-mini').getByText('Unchecked', { exact: true })).toHaveCount(3)
  await page.getByRole('button', { name: 'Use light mode' }).count().then(count => {
    if (count) return page.getByRole('button', { name: 'Use light mode' }).click()
  })
  if (process.env.NETOPS_CAPTURE_EVIDENCE) {
    await page.screenshot({ path: '../docs/console-local.png', fullPage: true })
  }
})

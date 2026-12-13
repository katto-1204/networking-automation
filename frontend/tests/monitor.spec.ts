import { expect, test } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'

test('live Containerlab telemetry, FRR neighbors and auto refresh', async ({ page }) => {
  test.skip(!existsSync('../.state/containerlab.active'), 'Linux lab only')
  test.setTimeout(60000)
  await page.setViewportSize({width:1440,height:1080})
  await page.goto('/')
  await page.getByLabel('Operator key').fill(readFileSync('../.api-token','utf8').trim())
  await page.getByRole('button',{name:'Unlock', exact:true}).click()
  await page.getByRole('button',{name:'Live monitoring',exact:true}).click()
  await expect(page.getByText('SSH connected')).toHaveCount(3,{timeout:75000})
  await expect(page.getByText('Full/-',{exact:true})).toHaveCount(2)
  const stamp = page.getByText(/^Last sample/)
  const first = await stamp.textContent()
  await expect.poll(()=>stamp.textContent(),{timeout:18000}).not.toBe(first)
  await expect(page.locator('.meters').getByText(/%$/)).toHaveCount(3)
  await expect(page.getByText('eth1',{exact:true}).first()).toBeVisible()
  if (process.env.NETOPS_CAPTURE_EVIDENCE) await page.screenshot({path:'../docs/monitor-live.png',fullPage:true})
  await page.getByRole('button',{name:'Pause', exact:true}).click()
  await page.getByLabel('Monitor device').selectOption('SW1')
  await expect(page.getByText('br0',{exact:true})).toBeVisible()
  await page.setViewportSize({width:360,height:800})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})

test('dedicated Linux lab confirms batch changes through the real API', async ({ page }) => {
  test.skip(!process.env.NETOPS_LIVE_UI || !existsSync('../.state/containerlab.active'), 'Explicit lab run only')
  test.setTimeout(360000)
  await page.goto('/')
  await page.getByLabel('Operator key').fill(readFileSync('../.api-token','utf8').trim())
  await page.getByRole('button',{name:'Unlock',exact:true}).click()
  await page.getByRole('button',{name:'Operations',exact:true}).click()
  await page.getByLabel('R1',{exact:true}).check()
  await page.getByLabel('R2',{exact:true}).check()
  for (const [tab, action] of [['Create','create-loopback'],['Update','update-description'],['Delete','delete-loopback']]) {
    await page.getByRole('button',{name:tab,exact:true}).click()
    await page.locator('.workbench select').first().selectOption(action, {timeout:25000})
    await page.getByLabel('Interface',{exact:true}).fill('Loopback894')
    if (tab === 'Create') {
      await page.getByLabel('IPv4 address / prefix for R1').fill('10.10.89.41/32')
      await page.getByLabel('IPv4 address / prefix for R2').fill('10.10.89.42/32')
    }
    if (tab === 'Update') await page.locator('input[name="description"]').fill('UI validation')
    await page.getByRole('button',{name:'Preview commands'}).click()
    await page.getByRole('button',{name:'Review and apply'}).click({timeout:75000})
    await page.getByRole('button',{name:'Apply change'}).click()
    await expect(page.getByLabel('Job progress')).toContainText('2 / 2 devices · passed',{timeout:75000})
    await expect(page.getByText('Persistence passed',{exact:true})).toHaveCount(2)
    if(tab === 'Update') await page.getByLabel('Job progress').screenshot({path:'../docs/live-apply.png'})
    await page.getByRole('button',{name:'Close job output'}).click()
  }
})

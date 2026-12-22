import { expect, test } from '@playwright/test'

const SLOW = { timeout: 60_000 }
type W = {
  __mech?: {
    stage: { renderer: { info: { render: { calls: number }; memory: { geometries: number } } } }
  }
}
const MECHS = [
  { category: 'home', id: 'air-conditioner', name: 'Air conditioner', steps: 6 },
  { category: 'home', id: 'electric-fan', name: 'Electric fan', steps: 6 },
  { category: 'home', id: 'air-fryer', name: 'Air fryer', steps: 6 },
  { category: 'car', id: 'four-stroke-engine', name: 'Four-stroke engine', steps: 10 },
  { category: 'car', id: 'shock-absorber', name: 'Shock absorber', steps: 6 },
  { category: 'car', id: 'scooter-cvt', name: 'Scooter CVT', steps: 7 },
  { category: 'home', id: 'washing-machine', name: 'Washing machine', steps: 8 },
  { category: 'home', id: 'lock-cylinder', name: 'Lock cylinder', steps: 8 },
  { category: 'home', id: 'rice-cooker', name: 'Rice cooker', steps: 8 },
  { category: 'home', id: 'water-heater', name: 'Water heater', steps: 7 },
  { category: 'home', id: 'hair-dryer', name: 'Hair dryer', steps: 8 },
  { category: 'home', id: 'vacuum-cleaner', name: 'Cyclone vacuum cleaner', steps: 6 },
  { category: 'home', id: 'led-dimmer', name: 'LED bulb and dimmer', steps: 7 },
  { category: 'home', id: 'water-dispenser', name: 'Water dispenser', steps: 6 },
  { category: 'aircraft', id: 'turbofan-engine', name: 'Turbofan jet engine', steps: 7 },
  { category: 'tools', id: 'mechanical-watch', name: 'Mechanical watch', steps: 7 },
  { category: 'tools', id: 'ballpoint-pen', name: 'Click ballpoint pen', steps: 7 },
  { category: 'tools', id: 'blood-pressure-monitor', name: 'Blood pressure monitor', steps: 6 },
]

for (const m of MECHS) {
  test(`${m.id}: loads without errors, stays under 250 draw calls, first and last tour step open`, async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('console', (c) => c.type() === 'error' && errors.push(c.text()))
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(`/en/${m.category}/${m.id}?e2e=1`)
    await page.waitForFunction(() => !!(window as unknown as W).__mech, null, SLOW)
    await page.waitForTimeout(800)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(m.name)
    const calls = await page.evaluate(
      () => (window as unknown as W).__mech!.stage.renderer.info.render.calls,
    )
    expect(calls).toBeGreaterThan(10)
    expect(calls).toBeLessThanOrEqual(250)
    for (const n of [1, m.steps]) {
      await page.goto(`/en/${m.category}/${m.id}?e2e=1#tour-${n}`)
      await expect(page.getByTestId('tour-title')).toBeVisible(SLOW)
    }
    expect(errors.filter((e) => !/fonts\.(googleapis|gstatic)|ERR_|thumbs/.test(e))).toEqual([])
  })
}

test('the home category lists its mechanisms with covers', async ({ page }) => {
  await page.goto('/en/home')
  for (const m of MECHS.filter((x) => x.category === 'home'))
    await expect(page.getByRole('link', { name: new RegExp(m.name) }).first()).toBeVisible()
})

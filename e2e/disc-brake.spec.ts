import { expect, test, type Page } from '@playwright/test'

const SLOW = { timeout: 60_000 }
const URL = '/en/car/disc-brake?e2e=1'

type Mech = {
  state: Record<string, unknown>
  stage: { renderer: { info: { memory: { geometries: number }; render: { calls: number } } } }
  instance: { powerFlow: () => Set<string> }
}
type W = { __mech?: Mech }

const open = async (page: Page, url = URL) => {
  await page.goto(url)
  await page.waitForFunction(() => !!(window as unknown as W).__mech, null, SLOW)
}

const TITLES_EN = [
  'What a brake does',
  'From foot to oil',
  'Squeezing from both sides',
  'Motion becomes heat',
  'When the brake gets too hot',
  'Now you try',
]

test('the disc brake opens from its card and has no console errors', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/en/car')
  await page
    .getByRole('link', { name: /Disc brake/ })
    .first()
    .click()
  await expect(page.getByTestId('mech-canvas')).toBeVisible(SLOW)
  await page.waitForTimeout(1500)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Disc brake')
  expect(errors.filter((e) => !/fonts\.(googleapis|gstatic)|ERR_|thumbs/.test(e))).toEqual([])
})

test('pressing the brake builds pressure, lights the force path and slows the car', async ({
  page,
}) => {
  await open(page)
  const flow = () =>
    page.evaluate(() => [...(window as unknown as W).__mech!.instance.powerFlow()].sort())
  expect(await flow()).toEqual([])
  await page.keyboard.down(' ')
  await expect.poll(flow, SLOW).toEqual(['clamp', 'hyd', 'pedal'])
  await expect(page.getByTestId('readout-pressure')).not.toContainText(/^[^0-9]*0\.0/, SLOW)
  await page.keyboard.up(' ')
  const v = await page.evaluate(() => (window as unknown as W).__mech!.state.speed as number)
  expect(v).toBeLessThan(80 / 3.6)
})

test('every tour step opens from #tour-N', async ({ page }) => {
  for (let n = 1; n <= 6; n++) {
    await open(page, `${URL}#tour-${n}`)
    await expect(page.getByTestId('tour-title')).toHaveText(TITLES_EN[n - 1], SLOW)
  }
})

test('the tour is available in Thai', async ({ page }) => {
  await open(page, '/th/car/disc-brake?e2e=1#tour-5')
  await expect(page.getByTestId('tour-title')).toHaveText('เมื่อเบรกร้อนเกินไป', SLOW)
})

test('draw calls stay at or below 250', async ({ page }) => {
  await open(page)
  await page.waitForTimeout(600)
  const calls = await page.evaluate(
    () => (window as unknown as W).__mech!.stage.renderer.info.render.calls,
  )
  expect(calls).toBeGreaterThan(10)
  expect(calls).toBeLessThanOrEqual(250)
})

test('entering and leaving 5 times frees all GPU memory', async ({ page }) => {
  await open(page)
  for (let i = 0; i < 5; i++) {
    await page.waitForFunction(() => !!(window as unknown as W).__mech, null, SLOW)
    await page.waitForTimeout(300)
    await page.evaluate(
      () =>
        ((window as unknown as { __kept?: Mech['stage'] }).__kept = (
          window as unknown as W
        ).__mech!.stage),
    )
    await page
      .getByRole('link', { name: /Dad, How Does It Work/ })
      .first()
      .click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('wondered')
    const after = await page.evaluate(() => {
      const k = (window as unknown as { __kept: Mech['stage'] }).__kept
      return { gone: (window as unknown as W).__mech === undefined, ...k.renderer.info.memory }
    })
    expect(after.gone).toBe(true)
    expect(after.geometries).toBe(0)
    await page.goBack()
  }
})

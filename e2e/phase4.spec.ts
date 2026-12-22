import { expect, test, type Page } from '@playwright/test'

// Headless Chromium renders in software and runs at a few fps, so simulated time is slow.
const SLOW = { timeout: 60_000 }

type W = {
  __mech?: {
    state: Record<string, unknown>
    instance: {
      parts: {
        id: string
        object: {
          updateWorldMatrix: (a: boolean, b: boolean) => void
          matrixWorld: { elements: number[] }
        }
      }[]
    }
    stage: { post: { outline: { selection: { size: number } } } | null }
    pick: (x: number, y: number) => { id: string } | null
  }
}

const open = async (page: Page, lang = 'en') => {
  await page.goto(`/${lang}/car/manual-gearbox?e2e=1`)
  await page.waitForFunction(() => !!(window as unknown as W).__mech, null, SLOW)
}
/** world translation of a part's origin: an exploded part is offset by exactly the explode vector */
const origin = (page: Page, id: string) =>
  page.evaluate((pid) => {
    const p = (window as unknown as W).__mech!.instance.parts.find((x) => x.id === pid)!
    p.object.updateWorldMatrix(true, false)
    const e = p.object.matrixWorld.elements
    return [e[12], e[13], e[14]]
  }, id)

test('detail mode shows the extra readouts and is remembered', async ({ page }) => {
  await open(page)
  await expect(page.getByTestId('readout-inRpm')).toHaveCount(0)
  await page.getByTestId('detail').check()
  await expect(page.getByTestId('readout-inRpm')).toBeVisible()
  await expect(page.getByTestId('readout-formula')).toBeVisible()
  await page.reload()
  await page.waitForFunction(() => !!(window as unknown as W).__mech, null, SLOW)
  await expect(page.getByTestId('detail')).toBeChecked()
  await expect(page.getByTestId('readout-inRpm')).toBeVisible()
})

test('detail mode: Thai tooltip carries the English name, and the part card shows gear specs', async ({
  page,
}) => {
  await open(page, 'th')
  await page.keyboard.press('p') // a still scene, so the part under the pointer stays the same
  await page.getByTestId('detail').check()
  const pos = await page.evaluate(() => {
    const m = (window as unknown as W).__mech!
    const c = document.querySelector('[data-testid=mech-canvas]')!.getBoundingClientRect()
    for (let i = 0; i < 70; i++)
      for (let j = 0; j < 45; j++) {
        const x = c.left + ((i + 0.5) / 70) * c.width
        const y = c.top + ((j + 0.5) / 45) * c.height
        if (m.pick(x, y)?.id.startsWith('gear-')) return { x, y }
      }
    return null
  })
  expect(pos).not.toBeNull()
  await page.mouse.move(pos!.x, pos!.y)
  await expect(page.getByTestId('tip')).toContainText('Gear (free-running)', SLOW) // English name beside the Thai one
  await page.waitForTimeout(500)
  await page.mouse.click(pos!.x, pos!.y)
  await expect(page.getByTestId('part-card')).toBeVisible(SLOW)
  const specs = page.getByTestId('part-specs')
  await expect(specs).toContainText('จำนวนฟัน', SLOW)
  await expect(specs).toContainText('มุมเฉียง')
  await expect(specs).toContainText('0.091') // module = 2A/57
  expect(
    await page.evaluate(() => (window as unknown as W).__mech!.stage.post!.outline.selection.size),
  ).toBeGreaterThan(0)
})

test('exploded view moves the groups out and puts everything back exactly', async ({ page }) => {
  await open(page)
  const before = {
    cs: await origin(page, 'countershaft'),
    idler: await origin(page, 'idler'),
    case: await origin(page, 'case'),
    sleeve: await origin(page, 'sleeve-12'),
  }
  await page.keyboard.press('e')
  await expect
    .poll(async () => (await origin(page, 'countershaft'))[1] - before.cs[1], SLOW)
    .toBeCloseTo(-1.6, 1)
  expect((await origin(page, 'idler'))[2] - before.idler[2]).toBeCloseTo(1.2, 1)
  expect((await origin(page, 'case'))[2] - before.case[2]).toBeCloseTo(-3.5, 1)
  // the main-shaft sleeve spreads along x, away from x = -0.6 (it sits at -0.6, so it stays put)
  expect(Math.abs((await origin(page, 'sleeve-12'))[0] - before.sleeve[0])).toBeLessThan(0.3)
  await page.keyboard.press('e')
  await expect
    .poll(async () => (await origin(page, 'countershaft'))[1] - before.cs[1], SLOW)
    .toBeCloseTo(0, 4)
  expect((await origin(page, 'idler'))[2] - before.idler[2]).toBeCloseTo(0, 4)
  expect((await origin(page, 'case'))[2] - before.case[2]).toBeCloseTo(0, 4)
})

test('sound is off until asked for, and turning it on does not break the page', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await open(page)
  const btn = page.getByTestId('sound')
  await expect(btn).toHaveAttribute('aria-pressed', 'false')
  await btn.click()
  await expect(btn).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('3')
  await page.waitForTimeout(1500)
  await btn.click()
  await expect(btn).toHaveAttribute('aria-pressed', 'false')
  expect(errors).toEqual([])
})

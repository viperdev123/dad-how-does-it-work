import { expect, test, type Page } from '@playwright/test'

const URL = '/en/car/manual-gearbox?e2e=1'
// Headless Chromium renders in software and runs at a few fps, so simulated time is slow.
const SLOW = { timeout: 60_000 }

type Mech = {
  state: Record<string, unknown>
  stage: {
    renderer: {
      info: { memory: { geometries: number; textures: number }; render: { calls: number } }
    }
    camera: unknown
  }
  instance: {
    parts: { id: string; object: { traverse: (f: (o: unknown) => void) => void } }[]
    powerFlow: () => Set<string>
  }
  pick: (x: number, y: number) => { id: string; z: number } | null
}
declare global {
  interface Window {
    __mech?: Mech
  }
}

const ready = async (page: Page) => {
  await page.goto(URL)
  await page.waitForFunction(() => !!window.__mech, null, SLOW)
}
const gearReadout = (page: Page) => page.getByTestId('readout-gear')

test('loads the gearbox with no console errors and a non-blank canvas', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(e.message))
  await ready(page)
  await page.waitForTimeout(800)
  const distinct = await page.getByTestId('mech-canvas').evaluate((c: HTMLCanvasElement) => {
    const off = document.createElement('canvas')
    off.width = off.height = 64
    const ctx = off.getContext('2d')!
    ctx.drawImage(c, 0, 0, 64, 64)
    const d = ctx.getImageData(0, 0, 64, 64).data
    const seen = new Set<string>()
    for (let i = 0; i < d.length; i += 4) seen.add(`${d[i]},${d[i + 1]},${d[i + 2]}`)
    return seen.size
  })
  expect(distinct).toBeGreaterThan(40)
  expect(errors.filter((e) => !/fonts\.(googleapis|gstatic)|ERR_/.test(e))).toEqual([])
  await expect(gearReadout(page)).toHaveText('N')
})

test('pressing 1 shifts into first gear: readouts follow the model', async ({ page }) => {
  await ready(page)
  await page.keyboard.press('1')
  await expect(gearReadout(page)).toHaveText('1', SLOW)
  await expect(page.getByTestId('readout-ratio')).toHaveText('3.58 : 1')
  await expect(page.getByTestId('readout-torque')).toHaveText('×3.58')
  await page.keyboard.press('r')
  await expect(gearReadout(page)).toHaveText('R', SLOW)
})

test('skipping gears works (3 → 5) and the shifter radiogroup follows', async ({ page }) => {
  await ready(page)
  await page.keyboard.press('3')
  await expect(gearReadout(page)).toHaveText('3', SLOW)
  await page.keyboard.press('5')
  await expect(gearReadout(page)).toHaveText('5', SLOW)
  await expect(page.getByRole('radio', { name: '5' })).toHaveAttribute('aria-checked', 'true')
})

test('the shifter can be driven with the arrow keys and by clicking a number', async ({ page }) => {
  await ready(page)
  await page.getByRole('radio', { name: 'N' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(gearReadout(page)).toHaveText('1', SLOW)
  await page.getByRole('radio', { name: '4' }).click()
  await expect(gearReadout(page)).toHaveText('4', SLOW)
})

test('Space holds the clutch while pressed', async ({ page }) => {
  await ready(page)
  await page.keyboard.down(' ')
  await expect(page.getByTestId('status')).toContainText('Clutch pressed', SLOW)
  await page.keyboard.up(' ')
  await expect(page.getByTestId('status')).not.toContainText('Clutch pressed', SLOW)
})

test('power flow glows the right parts for the engaged gear', async ({ page }) => {
  await ready(page)
  await page.keyboard.press('1')
  await expect(gearReadout(page)).toHaveText('1', SLOW)
  await expect(page.getByTestId('status')).not.toContainText('Clutch pressed', SLOW)
  await page.waitForTimeout(500)
  const lit = await page.evaluate(() => {
    const m = window.__mech!
    const glow = (id: string) => {
      let on = false
      m.instance.parts
        .find((p) => p.id === id)!
        .object.traverse((o) => {
          const mat = (o as { material?: { emissiveIntensity?: number } }).material
          if (mat?.emissiveIntensity && mat.emissiveIntensity > 0) on = true
        })
      return on
    }
    return {
      gear1: glow('gear-1'),
      gear3: glow('gear-3'),
      flywheel: glow('flywheel'),
      idler: glow('idler'),
      flow: [...m.instance.powerFlow()].sort(),
    }
  })
  expect(lit.gear1).toBe(true)
  expect(lit.flywheel).toBe(true)
  expect(lit.gear3).toBe(false)
  expect(lit.idler).toBe(false)
  expect(lit.flow).toEqual(['cs', 'cs1', 'fly', 'g1', 'in', 'out', 'sync12'])
  // flow off: nothing glows
  await page.getByTestId('flow').uncheck()
  await page.waitForTimeout(500)
  expect(
    await page.evaluate(() => {
      let on = false
      window
        .__mech!.instance.parts.find((p) => p.id === 'gear-1')!
        .object.traverse((o) => {
          const mat = (o as { material?: { emissiveIntensity?: number } }).material
          if (mat?.emissiveIntensity) on = true
        })
      return on
    }),
  ).toBe(false)
})

test('draw calls stay at or below 250 in both looks', async ({ page }) => {
  await ready(page)
  await page.waitForTimeout(600)
  const studio = await page.evaluate(() => window.__mech!.stage.renderer.info.render.calls)
  await page.getByRole('button', { name: 'Light blueprint' }).click()
  await page.waitForTimeout(800)
  const blueprint = await page.evaluate(() => window.__mech!.stage.renderer.info.render.calls)
  expect(studio).toBeGreaterThan(20)
  expect(studio).toBeLessThanOrEqual(250)
  expect(blueprint).toBeLessThanOrEqual(250)
})

test('parts can be picked by name, and the cut half of the case never is', async ({ page }) => {
  await ready(page)
  await page.waitForTimeout(800)
  const found = await page.evaluate(() => {
    const m = window.__mech!
    const c = document.querySelector('[data-testid=mech-canvas]')!.getBoundingClientRect()
    const ids = new Set<string>()
    let caseFront = false
    for (let i = 0; i < 70; i++)
      for (let j = 0; j < 45; j++) {
        const h = m.pick(c.left + ((i + 0.5) / 70) * c.width, c.top + ((j + 0.5) / 45) * c.height)
        if (!h) continue
        ids.add(h.id)
        if ((h.id === 'case' || h.id === 'bell-housing') && h.z > 1e-6) caseFront = true
      }
    return { ids: [...ids], caseFront }
  })
  for (const id of ['input-shaft', 'output-shaft', 'countershaft', 'flywheel', 'clutch-disc'])
    expect(found.ids, id).toContain(id)
  expect(found.ids.filter((i) => i.startsWith('gear-')).length).toBeGreaterThanOrEqual(3)
  expect(found.caseFront).toBe(false)
  // hovering a part shows its name
  const pos = await page.evaluate(() => {
    const m = window.__mech!
    const c = document.querySelector('[data-testid=mech-canvas]')!.getBoundingClientRect()
    for (let i = 0; i < 70; i++)
      for (let j = 0; j < 45; j++) {
        const x = c.left + ((i + 0.5) / 70) * c.width
        const y = c.top + ((j + 0.5) / 45) * c.height
        if (m.pick(x, y)?.id === 'output-shaft') return { x, y }
      }
    return null
  })
  expect(pos).not.toBeNull()
  await page.mouse.move(pos!.x, pos!.y)
  await expect(page.getByTestId('tip')).toContainText('Output (main) shaft', SLOW)
})

test('entering and leaving 5 times (SPA) frees all GPU memory', async ({ page }) => {
  await ready(page)
  for (let i = 0; i < 5; i++) {
    await page.waitForFunction(() => !!window.__mech, null, SLOW)
    await page.waitForTimeout(400)
    const live = await page.evaluate(() => window.__mech!.stage.renderer.info.memory.geometries)
    expect(live).toBeGreaterThan(10)
    await page.evaluate(
      () => ((window as unknown as { __kept?: Mech['stage'] }).__kept = window.__mech!.stage),
    )
    await page
      .getByRole('link', { name: /Dad, How Does It Work/ })
      .first()
      .click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('wondered')
    const after = await page.evaluate(() => {
      const k = (window as unknown as { __kept: Mech['stage'] }).__kept
      return { gone: window.__mech === undefined, ...k.renderer.info.memory }
    })
    expect(after.gone).toBe(true)
    expect(after.geometries).toBe(0)
    expect(after.textures).toBe(0)
    await page.goBack()
  }
})

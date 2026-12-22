import { expect, test, type Page } from '@playwright/test'

type StageProbe = { renderer: { info: { memory: { geometries: number; textures: number } } } }
const mem = (page: Page) =>
  page.evaluate(() => {
    const s = (window as unknown as { __stage?: StageProbe }).__stage
    return s ? { ...s.renderer.info.memory } : null
  })

test.describe('/_kit dev page', () => {
  test('renders a non-blank canvas without console errors', async ({ page }) => {
    const errors: string[] = []
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('/_kit?e2e=1')
    const canvas = page.getByTestId('kit-canvas')
    await expect(canvas).toBeVisible()
    await page.waitForTimeout(800)
    const distinct = await canvas.evaluate((c: HTMLCanvasElement) => {
      const off = document.createElement('canvas')
      off.width = 64
      off.height = 64
      const ctx = off.getContext('2d')!
      ctx.drawImage(c, 0, 0, 64, 64)
      const d = ctx.getImageData(0, 0, 64, 64).data
      const seen = new Set<string>()
      for (let i = 0; i < d.length; i += 4) seen.add(`${d[i]},${d[i + 1]},${d[i + 2]},${d[i + 3]}`)
      return seen.size
    })
    expect(distinct).toBeGreaterThan(20)
    expect(errors.filter((e) => !/fonts\.(googleapis|gstatic)|ERR_/.test(e))).toEqual([])
  })

  test('hover and click pick a gear; the cut half of the case is not pickable', async ({
    page,
  }) => {
    await page.goto('/_kit?e2e=1')
    await page.getByRole('button', { name: /หยุด|Pause/ }).click()
    await page.getByRole('button', { name: /ตามแกน|Axial/ }).click()
    await page.waitForTimeout(1500)
    const box = (await page.getByTestId('kit-canvas').boundingBox())!
    // axial view: the drive gear sits just above the middle of the canvas
    const cx = box.x + box.width / 2
    const cy = box.y + box.height / 2
    let hit = ''
    for (const dy of [-120, -90, -60, -30, 0]) {
      await page.mouse.move(cx + 10, cy + dy)
      await page.waitForTimeout(150)
      hit = (await page.getByTestId('hovered').textContent()) ?? ''
      if (/gear|เฟือง/i.test(hit)) break
    }
    expect(hit).toMatch(/gear|เฟือง/i)
    // the clipped half of the case faces the camera; with "cut" it must never be reported
    await page.getByRole('button', { name: /oblique|เฉียง/i }).click()
    await page.waitForTimeout(1500)
    for (let i = 0; i < 12; i++) {
      await page.mouse.move(box.x + 20 + i * 8, box.y + box.height - 24)
      await page.waitForTimeout(60)
      expect(await page.getByTestId('hovered').textContent()).not.toMatch(/case|เสื้อ/i)
    }
  })

  test('entering and leaving 5 times (SPA navigation) frees all GPU memory', async ({ page }) => {
    await page.goto('/_kit')
    for (let i = 0; i < 5; i++) {
      await page.waitForFunction(() => !!(window as unknown as { __stage?: unknown }).__stage)
      await page.waitForTimeout(300)
      const live = await mem(page)
      expect(live!.geometries).toBeGreaterThan(0) // the probe is meaningful
      await page.evaluate(() => {
        const w = window as unknown as { __stage?: StageProbe; __kept?: StageProbe }
        w.__kept = w.__stage
      })
      await page
        .getByRole('link', { name: /^(TH|EN)$/ })
        .first()
        .click() // leave (SPA)
      await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(/dev|ห้องทดลอง/i)
      const after = await page.evaluate(() => {
        const w = window as unknown as { __stage?: StageProbe; __kept?: StageProbe }
        return { gone: w.__stage === undefined, ...w.__kept!.renderer.info.memory }
      })
      expect(after.gone).toBe(true)
      expect(after.geometries).toBe(0)
      expect(after.textures).toBe(0)
      await page.goBack() // re-enter (SPA)
    }
  })
})

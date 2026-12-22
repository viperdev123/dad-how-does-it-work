// Renders each ready mechanism from its own scene into public/thumbs (SPEC §4.2, CLAUDE.md rule 1):
// <id>.webp for the cards and <id>.jpg for Open Graph. Run with `npm run thumbs`.
import { mkdirSync, writeFileSync } from 'node:fs'
import { test } from '@playwright/test'
import { mechanisms } from '../src/mechanisms/registry'

// every ready mechanism in the registry gets a cover: adding a mechanism needs no edit here
const READY = mechanisms
  .filter((m) => m.status === 'ready')
  .map((m) => ({ category: m.category, id: m.id }))
const OUT = 'public/thumbs'

type Hook = {
  stage: { renderer: { domElement: HTMLCanvasElement } }
  instance: {
    tour?: { state?: Record<string, unknown> }[]
    applyTourState?: (p: Record<string, unknown>, instant: boolean) => void
  }
}

for (const { category, id } of READY) {
  test(`thumbnail: ${id}`, async ({ page }) => {
    mkdirSync(OUT, { recursive: true })
    await page.goto(`/en/${category}/${id}?e2e=1`)
    await page.waitForFunction(() => !!(window as unknown as { __mech?: Hook }).__mech, null, {
      timeout: 120_000,
    })
    // fill the viewport with the canvas: no header, no side panel
    await page.addStyleTag({
      content:
        'header{display:none!important}.panel{display:none!important}.mech{grid-template-columns:1fr!important}',
    })
    await page.evaluate(() => {
      const m = (window as unknown as { __mech: Hook }).__mech
      const last = m.instance.tour?.at(-1)?.state // the summary step is the nicest still pose
      if (last) m.instance.applyTourState?.(last, true)
    })
    await page.waitForTimeout(6000)
    const [webp, jpg] = await page.evaluate(async () => {
      const c = (window as unknown as { __mech: Hook }).__mech.stage.renderer.domElement
      await new Promise((r) => requestAnimationFrame(r))
      return [c.toDataURL('image/webp', 0.88), c.toDataURL('image/jpeg', 0.9)]
    })
    const save = (url: string, name: string) =>
      writeFileSync(`${OUT}/${name}`, Buffer.from(url.split(',')[1], 'base64'))
    save(webp, `${id}.webp`)
    save(jpg, `${id}.jpg`)
  })
}

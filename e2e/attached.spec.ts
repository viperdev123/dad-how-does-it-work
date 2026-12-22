import { expect, test } from '@playwright/test'

type W = {
  __mech?: {
    instance: {
      root: unknown
      parts: { id: string; object: { parent: unknown } }[]
    }
  }
}
const MECHS = [
  'car/manual-gearbox',
  'car/disc-brake',
  'car/four-stroke-engine',
  'car/shock-absorber',
  'car/scooter-cvt',
  'home/air-conditioner',
  'home/electric-fan',
  'home/air-fryer',
  'home/washing-machine',
  'home/lock-cylinder',
  'home/rice-cooker',
  'home/water-heater',
  'home/hair-dryer',
  'home/vacuum-cleaner',
  'home/led-dimmer',
  'home/water-dispenser',
  'aircraft/turbofan-engine',
  'tools/mechanical-watch',
  'tools/ballpoint-pen',
  'tools/blood-pressure-monitor',
]

// a part that is never added to the scene exists but is never drawn (the brake caliper was missing once)
for (const path of MECHS)
  test(`${path}: every part is attached to the scene`, async ({ page }) => {
    await page.goto(`/en/${path}?e2e=1`)
    await page.waitForFunction(() => !!(window as unknown as W).__mech, null, { timeout: 60_000 })
    const orphans = await page.evaluate(() => {
      const { instance } = (window as unknown as W).__mech!
      const out: string[] = []
      for (const p of instance.parts) {
        let o = p.object as { parent: unknown } | null
        let ok = false
        while (o) {
          if (o === instance.root) ok = true
          o = o.parent as typeof o
        }
        if (!ok) out.push(p.id)
      }
      return out
    })
    expect(orphans).toEqual([])
  })

import { expect, test, type Page } from '@playwright/test'

// Headless Chromium renders in software and runs at a few fps, so simulated time is slow.
const SLOW = { timeout: 60_000 }

type Mech = {
  state: Record<string, unknown>
  instance: { parts: { id: string; object: { visible: boolean } }[] }
}
type W = { __mech?: Mech }

const open = async (page: Page, lang: string, hash = '') => {
  await page.goto(`/${lang}/car/manual-gearbox?e2e=1${hash}`)
  await page.waitForFunction(() => !!(window as unknown as W).__mech, null, SLOW)
}

const TITLES_EN = [
  'Why a car needs gears',
  'Three shafts',
  'Gears that spin freely',
  'The clutch',
  'Engaging first gear',
  'Inside the synchro',
  'Shifting up, 2 to 5',
  'Reverse',
  'Summary',
]

test('every step opens straight from #tour-N with its own scene', async ({ page }) => {
  for (let n = 1; n <= 9; n++) {
    await open(page, 'en', `#tour-${n}`)
    await expect(page.getByTestId('tour-title')).toHaveText(TITLES_EN[n - 1], SLOW)
    expect(page.url()).toContain(`#tour-${n}`)
  }
})

test('step 6 isolates the 1-2 synchro; leaving restores every part', async ({ page }) => {
  await open(page, 'en', '#tour-6')
  await expect(page.getByTestId('tour-title')).toHaveText('Inside the synchro', SLOW)
  const visible = () =>
    page.evaluate(() =>
      (window as unknown as W)
        .__mech!.instance.parts.filter((p) => p.object.visible)
        .map((p) => p.id),
    )
  const inside = await visible()
  expect(inside).toContain('sleeve-12')
  expect(inside).not.toContain('gear-3')
  expect(inside).not.toContain('flywheel')
  await page.getByTestId('tour-exit').click()
  const after = await visible()
  expect(after).toContain('gear-3')
  expect(after).toContain('flywheel')
  expect(page.url()).not.toContain('#tour')
})

test('plays all nine steps with the buttons, in Thai, then hands over to free play', async ({
  page,
}) => {
  await open(page, 'th')
  await page.getByTestId('tour-start').click()
  await expect(page.getByTestId('tour')).toBeVisible()
  for (let i = 1; i < 9; i++) {
    await page.getByTestId('tour-next').click()
    expect(page.url()).toContain(`#tour-${i + 1}`)
  }
  await expect(page.getByTestId('tour-title')).toHaveText('สรุป')
  await expect(page.getByTestId('tour-next')).toHaveCount(0)
  await page.getByTestId('tour-finish').click()
  await expect(page.getByTestId('tour')).toHaveCount(0)
  await expect(page.getByTestId('tour-start')).toBeVisible()
  // the scene stays as it was last shown: gear 3 from the summary
  expect(await page.evaluate(() => (window as unknown as W).__mech!.state.engaged)).toBe('3')
})

test('arrow keys move through the tour and the clutch step waits for the user', async ({
  page,
}) => {
  await open(page, 'en', '#tour-4')
  await expect(page.getByTestId('tour-hint')).toBeVisible(SLOW)
  await expect(page.getByTestId('tour-next')).toContainText('Skip')
  await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('tour-title')).toHaveText('Engaging first gear')
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByTestId('tour-title')).toHaveText('The clutch')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('tour')).toHaveCount(0)
})

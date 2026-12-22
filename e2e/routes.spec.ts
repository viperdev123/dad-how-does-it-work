import { expect, test } from '@playwright/test'

const routes = [
  '/th',
  '/en',
  '/th/car',
  '/en/car',
  '/th/home',
  '/en/home',
  '/th/car/manual-gearbox',
  '/en/car/manual-gearbox',
  '/th/nope',
  '/xx/car',
]

for (const r of routes) {
  test(`loads ${r} without console errors`, async ({ page }) => {
    const errors: string[] = []
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(r)
    await expect(page.locator('h1')).toBeVisible()
    expect(errors.filter((e) => !/fonts\.(googleapis|gstatic)|ERR_/.test(e))).toEqual([])
  })
}

test('root redirects to a language and html lang follows', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/(th|en)$/)
  await page.goto('/en/car')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
})

test('language switch keeps the page', async ({ page }) => {
  await page.goto('/th/car/manual-gearbox')
  await expect(page.locator('h1')).toBeAttached() // the route has resolved, so the links point at it
  await page.getByRole('link', { name: 'EN' }).click()
  await expect(page).toHaveURL('/en/car/manual-gearbox')
})

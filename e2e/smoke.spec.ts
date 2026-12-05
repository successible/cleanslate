import { type APIRequestContext, expect, type Page, test } from '@playwright/test'

const TOKEN = '22140ebd-0d06-46cd-8d44-aff5cb7e7101'

const modal = (page: Page, name: string) =>
  page.locator(`[id="modal-navbar.${name}"]`)

// !! This deletes data !!
// Use with caution
async function reset(request: APIRequestContext) {
  const query = `mutation RESET {
    delete_logs(where: {}) { affected_rows }
    delete_quick_logs(where: {}) { affected_rows }
    delete_exercise_logs(where: {}) { affected_rows }
    delete_foods(where: { name: { _like: "E2E%" } }) { affected_rows }
    update_profiles(where: {}, _set: {
      calorieTarget: 2000, proteinTarget: 100, countDown: true,
      showCalories: true, showDensities: false, enablePlanning: false,
      hidePWAPrompt: true, startTime: "00:00:00"
    }) { affected_rows }
  }`
  const response = await request.post('/auth/graphql', {
    data: { token: TOKEN, query },
  })
  expect(response.ok()).toBeTruthy()

  const body = await response.json()
  expect(body.update_profiles.affected_rows).toBe(1)
}

async function login(page: Page) {
  await page.goto('/')
  await page.getByLabel('Token').fill(TOKEN)
  await page.locator('#login-button').click()

  await expect(page.locator('#TopBarCalories')).toContainText('2000')
  await expect(page.locator('#TopBarProtein')).toContainText('100')
}

// Profile is cached in localStorage so remove the cache before a reload
// Avoids assertions passing on cached data
async function reloadWithoutCache(page: Page) {
  await page.evaluate(() => localStorage.removeItem('profile'))
  await page.reload()
}

let pageErrors: string[] = []

test.beforeEach(async ({ page, request, baseURL }) => {
  const host = new URL(baseURL as string).hostname
  if (host !== 'localhost') throw new Error(`Refusing to reset data on ${host}`)
  await reset(request)
  pageErrors = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
})

test.afterEach(() => {
  expect(pageErrors).toEqual([])
})

test('rejects a bad token', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Token').fill('not-a-real-token')
  await page.locator('#login-button').click()
  await expect(page.getByText('No matching profile found!')).toBeVisible()
  await expect(page.locator('#app')).toHaveCount(0)
})

test('logs in, keeps the session, and logs out', async ({ page }) => {
  await login(page)
  await expect(page.locator('#Shell')).toBeVisible()

  await page.reload()
  await expect(page.locator('#TopBarCalories')).toContainText('2000')

  await page.locator('#openMenu').click()
  await page.locator('#logout').click()
  await expect(page.locator('#login-button')).toBeVisible()

  await page.reload()
  await expect(page.locator('#login-button')).toBeVisible()
})

test('searches for a food and logs it', async ({ page }) => {
  await login(page)
  await page.locator('#openModal').click()
  await page.locator('#StandardAdderSearchbar').fill('Bananas')
  await page
    .locator('[id^="StandardAdderSearchResult-"]')
    .filter({ has: page.getByText('Bananas', { exact: true }) })
    .click()
  await page.locator('#FractionInputInput').fill('100')
  await page.locator('#Select-GRAM').click()
  await page.locator('#SelectedItem #SubmitButton').click()

  await expect(page.locator('.item-log')).toContainText('Bananas')
  await expect(page.locator('#TopBarCalories')).toContainText('1911')
  await expect(page.locator('#TopBarProtein')).toContainText('99')

  await reloadWithoutCache(page)
  await expect(page.locator('.item-log')).toHaveCount(1)
  await page.locator('.item-log [data-id="delete-button"]').click()
  await expect(page.locator('.item-log')).toHaveCount(0)
  await expect(page.locator('#TopBarCalories')).toContainText('2000')
})

test('validates, adds, and deletes a quick log', async ({ page }) => {
  await login(page)
  await page.locator('#openQuickAddModal').click()
  const form = modal(page, 'quickAddModalVisibility')

  await form.locator('#SubmitButton').click()
  await expect(page.getByText('You must include a value!')).toBeVisible()

  await form.getByPlaceholder('Calories').fill('250')
  await form.getByPlaceholder('Protein').fill('20')
  await form.locator('#SubmitButton').click()

  await expect(page.locator('.item-quick-log')).toHaveCount(1)
  await expect(page.locator('#TopBarCalories')).toContainText('1750')
  await expect(page.locator('#TopBarProtein')).toContainText('80')

  await page.locator('.item-quick-log [data-id="delete-button"]').click()
  await expect(page.locator('.item-quick-log')).toHaveCount(0)
  await expect(page.locator('#TopBarCalories')).toContainText('2000')
})

test('adds custom exercise calories to the budget', async ({ page }) => {
  await login(page)
  await page.locator('#openExerciseModal').click()
  const form = modal(page, 'exerciseModalVisibility')
  await form.getByPlaceholder('100').fill('150')
  await form.getByRole('button', { name: 'Add Exercise' }).click()

  await expect(page.locator('.item-exercise-log')).toHaveCount(1)
  await expect(page.locator('#TopBarCalories')).toContainText('2150')
})

test('updates calorie and protein targets', async ({ page }) => {
  await login(page)
  await page.getByRole('toolbar').click()
  await page.locator('#calorieTarget').fill('1800')
  await page.locator('#proteinTarget').fill('130')
  await page.locator('#Update').click()

  await expect(page.locator('#TopBarCalories')).toContainText('1800')
  await reloadWithoutCache(page)
  await expect(page.locator('#TopBarCalories')).toContainText('1800')
  await expect(page.locator('#TopBarProtein')).toContainText('130')
})

test('creates a custom food', async ({ page }) => {
  const name = `E2E ${Date.now() % 100000}`
  await login(page)
  await page.locator('#openMenu').click()
  await page.locator('#openFoodModal').click()
  await page.locator('#openFoodFormModal').click()
  const form = modal(page, 'foodFormModalVisibility')
  await form.locator('#name').fill(name)
  await form.locator('#caloriesPerCount').fill('120')
  await form.locator('#proteinPerCount').fill('20')
  await form.locator('#submitCustomFoodForm').click()

  await expect(page.locator('.item-food').filter({ hasText: name })).toBeVisible()
})

test('hides calorie controls when "Show calories" is off', async ({ page }) => {
  await login(page)
  await page.locator('#openMenu').click()
  await page.locator('#openSettingsModal').click()

  // using click() since the box changes only after the server replies
  await page.locator('#showCalories').click()


  // "Settings updated!" toast shows before the save completes
  await expect(page.locator('#openQuickAddModal')).toHaveCount(0)

  await reloadWithoutCache(page)
  await expect(page.locator('#openModal')).toBeVisible()
  await expect(page.locator('#openQuickAddModal')).toHaveCount(0)
})

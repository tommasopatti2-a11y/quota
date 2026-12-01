import { expect, test } from '@playwright/test'
import { login, mockSupabase, trip, type MockState } from './mock'

test('elenco, attivazione e ripristino in caso di errore', async ({ page }) => {
  const state: MockState = {
    trips: [trip({ id: 't1', name: 'Estate Scozia' }), trip({ id: 't2', name: 'Natale New York', active: false, origin: 'MXP', destination: 'JFK' })],
  }
  await mockSupabase(page, state)
  await login(page)
  await expect(page.locator('.trip-card')).toHaveCount(2)

  await page.click('[aria-label="Attiva Natale New York"]')
  await expect(page.locator('[aria-label="Disattiva Natale New York"]')).toHaveAttribute('aria-checked', 'true')
  expect(state.trips.find((t) => t.id === 't2')!.active).toBe(true)

  state.failNextPatch = true
  await page.click('[aria-label="Disattiva Estate Scozia"]')
  await expect(page.getByText('Operazione non riuscita')).toBeVisible()
  await expect(page.locator('[aria-label*="Estate Scozia"][role=switch]')).toHaveAttribute('aria-checked', 'true')
})

test('creazione con validazioni e scelta di una città', async ({ page }) => {
  const state: MockState = { trips: [trip({ id: 't1', name: 'Estate Scozia' })] }
  await mockSupabase(page, state)
  await login(page)
  await page.click('.fab')

  await page.click('button:has-text("Crea viaggio")')
  await expect(page.getByText('Inserisci un nome.')).toBeVisible()

  await page.fill('input[placeholder="Es. Estate Sydney"]', 'estate scozia')
  await expect(page.getByText('Esiste già un viaggio con questo nome.')).toBeVisible()
  await page.fill('input[placeholder="Es. Estate Sydney"]', 'Londra maggio')

  const aeroporti = page.locator('.airport input')
  await aeroporti.nth(0).fill('roma')
  await expect(page.locator('.airport__list button').first()).toContainText('tutti gli aeroporti')
  await page.locator('.airport__list button').first().click()
  await aeroporti.nth(1).fill('londra')
  await page.locator('.airport__list button').first().click()

  await page.locator('input[type=date]').nth(0).fill('2099-05-14')
  await page.locator('input[type=date]').nth(1).fill('2099-05-10')
  await page.click('button:has-text("Crea viaggio")')
  await expect(page.getByText('Deve essere successiva all’andata.')).toBeVisible()
  await page.locator('input[type=date]').nth(1).fill('2099-05-18')

  await page.click('button:has-text("Crea viaggio")')
  await expect(page.getByText('Viaggio creato')).toBeVisible()
  expect(state.posted![0]).toMatchObject({ name: 'Londra maggio', origin: 'ROM', destination: 'LON', active: true })
})

test('duplicazione e gruppi', async ({ page }) => {
  const state: MockState = {
    trips: [
      trip({ id: 't1', name: 'Scozia EDI', destination: 'EDI', group_name: 'Scozia' }),
      trip({ id: 't2', name: 'Lisbona', destination: 'LIS' }),
    ],
  }
  await mockSupabase(page, state)
  await login(page)
  await expect(page.locator('button.section__toggle', { hasText: 'Scozia' })).toBeVisible()
  await expect(page.locator('button.section__toggle', { hasText: 'Senza gruppo' })).toBeVisible()

  await page.click('[aria-label="Duplica Scozia EDI"]')
  await expect(page.locator('input[placeholder="Es. Estate Sydney"]')).toHaveValue('Scozia EDI (copia)')
  await expect(page.locator('input[list=trip-groups]')).toHaveValue('Scozia')
  await page.click('button:has-text("Crea viaggio")')
  await expect(page.getByText('Viaggio creato')).toBeVisible()
  expect(state.posted![0]).toMatchObject({ name: 'Scozia EDI (copia)', group_name: 'Scozia', destination: 'EDI' })
})

test('eliminazione solo dopo conferma esplicita', async ({ page }) => {
  const state: MockState = { trips: [trip({ id: 't1', name: 'Londra maggio' })] }
  await mockSupabase(page, state)
  await login(page)
  await page.click('[aria-label="Modifica Londra maggio"]')
  await page.click('button:has-text("Elimina viaggio")')

  const conferma = page.locator('dialog .btn--danger-solid')
  await expect(conferma).toBeDisabled()
  await page.check('.ack input')
  await expect(conferma).toBeEnabled()
  await conferma.click()
  await expect(page.getByText('Viaggio eliminato')).toBeVisible()
  expect(state.deleted).toEqual(['t1'])
})

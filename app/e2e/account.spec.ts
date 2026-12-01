import { expect, test } from '@playwright/test'
import { login, mockSupabase, trip } from './mock'

test('registro delle rilevazioni apribile e richiudibile', async ({ page }) => {
  const ora = Date.now()
  await mockSupabase(page, {
    trips: [trip({ id: 't1', name: 'Londra maggio' })],
    runLog: [
      { run_at: new Date(ora - 3 * 3_600_000).toISOString(), trips: 1, searches: 10, ok: 10, empty: 0, error: 0, found: 120, saved: 90 },
      { run_at: new Date(ora - 14 * 3_600_000).toISOString(), trips: 1, searches: 10, ok: 9, empty: 0, error: 1, found: 100, saved: 80 },
    ],
    searches: [
      { trip_id: 't1', direction: 'outbound', flight_date: '2099-05-14', status: 'error', found_count: 0 },
      { trip_id: 't1', direction: 'outbound', flight_date: '2099-05-15', status: 'ok', found_count: 12 },
    ],
  })
  await login(page)
  await page.click('a.tabbar__item:has-text("Account")')

  const righe = page.locator('.runlog__row')
  await expect(righe).toHaveCount(2)
  await expect(righe.nth(1)).toContainText('1 non lette')
  await righe.nth(1).click()
  await expect(page.locator('.runlog__details')).toContainText('non letta')

  await page.click('.runlog__head')
  await expect(righe).toHaveCount(1)
  await page.reload()
  await expect(page.locator('.runlog__row')).toHaveCount(1) // scelta ricordata
})

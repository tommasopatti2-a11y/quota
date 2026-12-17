import { expect, test } from '@playwright/test'
import { login, mockSupabase, trip } from './mock'

test('registro delle rilevazioni apribile e richiudibile', async ({ page }) => {
  const ora = Date.now()
  await mockSupabase(page, {
    trips: [trip({ id: 't1', name: 'Londra maggio' })],
    runLog: [
      { run_at: new Date(ora - 10 * 60_000).toISOString(), trips: 1, searches: 4, ok: 4, empty: 0, error: 0, found: 40, saved: 30, run_status: 'running', planned_trips: 3 },
      { run_at: new Date(ora - 3 * 3_600_000).toISOString(), trips: 1, searches: 10, ok: 10, empty: 0, error: 0, found: 120, saved: 90, run_status: 'done', planned_trips: 1 },
      { run_at: new Date(ora - 14 * 3_600_000).toISOString(), trips: 1, searches: 10, ok: 9, empty: 0, error: 1, found: 100, saved: 80, run_status: null, planned_trips: null },
      { run_at: new Date(ora - 20 * 3_600_000).toISOString(), trips: 1, searches: 10, ok: 0, empty: 0, error: 10, found: 0, saved: 0, run_status: 'blocked', planned_trips: 1 },
    ],
    searches: [
      { trip_id: 't1', direction: 'outbound', flight_date: '2099-05-14', status: 'error', found_count: 0 },
      { trip_id: 't1', direction: 'outbound', flight_date: '2099-05-15', status: 'ok', found_count: 12 },
    ],
  })
  await login(page)
  await page.click('a.tabbar__item:has-text("Account")')

  const righe = page.locator('.runlog__row')
  await expect(righe).toHaveCount(4)
  await expect(righe.nth(0)).toContainText('In corso · 1/3 viaggi · 4/4 date finora')
  await expect(righe.nth(3)).toContainText('Bloccata da Google')
  await expect(righe.nth(2)).toContainText('1 non lette')
  await righe.nth(2).click()
  await expect(page.locator('.runlog__details')).toContainText('non letta')

  await page.click('.runlog__head')
  await expect(righe).toHaveCount(1)
  await page.reload()
  await expect(page.locator('.runlog__row')).toHaveCount(1) // scelta ricordata
})

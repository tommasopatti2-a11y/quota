import { expect, test } from '@playwright/test'
import { login, mockSupabase, trip } from './mock'

const F = (id: number, dir: string, pp: number, dur: number, o: string, d: string, al: string) => ({
  id, direction: dir, flight_date: dir === 'outbound' ? '2099-05-14' : '2099-05-18', rank: id, pp,
  score: pp + (20 * dur) / 60, airlines: [al], departure_time: '06:40', arrival_time: '08:30', arrival_day_offset: 0,
  duration_min: dur, flight_min: dur, stops: 0, via: [], link: 'https://www.google.com/travel/flights',
  origin_airport: o, destination_airport: d,
})

const dashboard = {
  priority: 'equilibrio',
  weights: { hour: 20, stop: 30 },
  runs: [['2099-01-01T06:00:00Z', 2, 2, 0, 0], ['2099-01-01T17:00:00Z', 2, 2, 0, 0]],
  series: [
    [0, 'outbound', '2099-05-14', 55, 55, 111, 100, 150, 55],
    [0, 'return', '2099-05-18', 50, 50, 105, 95, 150, 50],
    [1, 'outbound', '2099-05-14', 50, 50, 106, 98, 155, 50],
    [1, 'return', '2099-05-18', 48, 48, 103, 92, 150, 48],
  ],
  latest: [
    F(1, 'outbound', 50, 170, 'FCO', 'LTN', 'Wizz Air'),
    F(2, 'outbound', 57, 160, 'CIA', 'STN', 'Ryanair'),
    F(3, 'outbound', 98, 155, 'FCO', 'LHR', 'British Airways'),
    F(4, 'return', 48, 165, 'STN', 'CIA', 'Ryanair'),
  ],
  latest_searches: [],
  by_airline: [],
  by_stops: [['outbound', 0, 50, 70, 3]],
  by_route: [['outbound', 'FCO-LTN', 50, 52, 2], ['outbound', 'CIA-STN', 57, 60, 2], ['outbound', 'FCO-LHR', 98, 100, 2]],
}

test('dashboard di un viaggio tra città', async ({ page }) => {
  await mockSupabase(page, { trips: [trip({ id: 't1', name: 'Londra maggio', origin: 'ROM', destination: 'LON', window_days: 0 })], dashboard })
  await login(page)
  await page.click('[aria-label="Dashboard di Londra maggio"]')

  const consigliato = page.locator('.opt').first()
  await expect(consigliato).toContainText('Consigliato')
  await expect(consigliato).toContainText('98 €') // 50 + 48
  await expect(page.locator('.opt-table tbody tr')).toHaveCount(1)

  const voli = page.locator('.flight')
  await expect(voli).toHaveCount(3)
  await expect(voli.first()).toContainText('FCO → LTN')
  await page.click('.chip:has-text("CIA → STN")')
  await expect(voli).toHaveCount(1)
  await expect(voli.first()).toContainText('Ryanair')

  await expect(page.locator('.stat-list').first()).toContainText('CIA → STN')
})

test('viaggio senza rilevazioni', async ({ page }) => {
  await mockSupabase(page, { trips: [trip({ id: 't1', name: 'Nuovo' })] })
  await login(page)
  await page.click('[aria-label="Dashboard di Nuovo"]')
  await expect(page.getByText('Nessuna rilevazione ancora')).toBeVisible()
})

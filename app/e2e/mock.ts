import type { Page, Route } from '@playwright/test'

export const UID = '11111111-1111-1111-1111-111111111111'

export interface Trip {
  id: string
  name: string
  active: boolean
  origin: string
  destination: string
  outbound_date: string
  return_date: string
  window_days: number
  passengers: number
  priority: string
  group_name: string | null
  created_at: string
  updated_at: string
}

export const trip = (over: Partial<Trip> & Pick<Trip, 'id' | 'name'>): Trip => ({
  active: true,
  origin: 'FCO',
  destination: 'GLA',
  outbound_date: '2099-08-10',
  return_date: '2099-08-23',
  window_days: 2,
  passengers: 1,
  priority: 'equilibrio',
  group_name: null,
  created_at: '',
  updated_at: '',
  ...over,
})

export interface MockState {
  trips: Trip[]
  dashboard?: unknown
  runLog?: unknown[]
  searches?: unknown[]
  /** La prossima PATCH su trips risponde con un errore 500. */
  failNextPatch?: boolean
  posted?: Record<string, unknown>[]
  deleted?: string[]
}

export const EMPTY_DASHBOARD = {
  priority: 'equilibrio', weights: { hour: 20, stop: 30 }, runs: [], series: [], latest: [],
  latest_searches: [], by_airline: [], by_stops: [], by_route: [],
}

/** Intercetta tutte le chiamate a Supabase e risponde con lo stato in memoria. */
export async function mockSupabase(page: Page, state: MockState) {
  state.posted ??= []
  state.deleted ??= []
  await page.route('http://mock.supabase.co/**', async (route: Route) => {
    const req = route.request()
    const url = new URL(req.url())
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    const id = url.searchParams.get('id')?.replace('eq.', '')

    switch (url.pathname) {
      case '/auth/v1/token':
        return json({
          access_token: 'a.b.c', token_type: 'bearer', expires_in: 3600,
          expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r',
          user: { id: UID, email: 'io@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' },
        })
      case '/rest/v1/allowed_users':
        return json({ user_id: UID })
      case '/rest/v1/trips': {
        const m = req.method()
        if (m === 'GET') return json(state.trips)
        if (m === 'POST') {
          const body = req.postDataJSON()
          if (state.trips.some((t) => t.name.toLowerCase() === String(body.name).toLowerCase()))
            return json({ code: '23505', message: 'duplicate' }, 409)
          const t = { ...trip({ id: `n${state.trips.length + 1}`, name: body.name }), ...body }
          state.trips.push(t)
          state.posted!.push(body)
          return json(t, 201)
        }
        if (m === 'PATCH') {
          if (state.failNextPatch) {
            state.failNextPatch = false
            return json({ code: 'XX', message: 'errore' }, 500)
          }
          state.trips = state.trips.map((t) => (t.id === id ? { ...t, ...req.postDataJSON() } : t))
          return json(state.trips.find((t) => t.id === id))
        }
        if (m === 'DELETE') {
          state.trips = state.trips.filter((t) => t.id !== id)
          state.deleted!.push(id!)
          return route.fulfill({ status: 204 })
        }
        break
      }
      case '/rest/v1/rpc/trip_dashboard':
        return json(state.dashboard ?? EMPTY_DASHBOARD)
      case '/rest/v1/run_log':
        return json(state.runLog ?? [])
      case '/rest/v1/searches':
        return json(state.searches ?? [])
      case '/rest/v1/results':
        return json([])
    }
    return json({}, 404)
  })
}

export async function login(page: Page) {
  await page.goto('/')
  await page.fill('input[type=email]', 'io@example.com')
  await page.fill('input[type=password]', 'password')
  await page.click('button:has-text("Accedi")')
}

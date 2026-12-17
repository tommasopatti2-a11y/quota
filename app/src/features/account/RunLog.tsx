import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ErrorState, Spinner } from '../../components/States'
import { formatDayWeek } from '../../lib/format'
import { supabase } from '../../lib/supabase'
import type { Direction, SearchStatus } from '../../lib/types'
import { tripErrorMessage, useTrips } from '../trips/api'

interface RunRow {
  run_at: string
  trips: number
  searches: number
  ok: number
  empty: number
  error: number
  found: number
  saved: number
  run_status: 'running' | 'done' | 'blocked' | null
  planned_trips: number | null
}

interface SearchRow {
  trip_id: string
  direction: Direction
  flight_date: string
  status: SearchStatus
  found_count: number | null
}

const MAX_RUNS = 20
const ORE_SENZA_RILEVAZIONI = 14
// Oltre questo tempo una rilevazione ancora "running" è stata interrotta da GitHub (limite 150 min).
const MINUTI_MAX_RILEVAZIONE = 160

const when = new Intl.DateTimeFormat('it-IT', { weekday: 'short', day: 'numeric', month: 'short' })
const hour = new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit' })
const nf = new Intl.NumberFormat('it-IT', { useGrouping: 'always' } as Intl.NumberFormatOptions)

type Tono = 'ok' | 'warn' | 'bad' | 'run'

function esito(r: RunRow): { icon: string; tone: Tono; text: string } {
  const lette = r.ok + r.empty
  const viaggi = r.planned_trips ? `${r.trips}/${r.planned_trips} viaggi` : null
  if (r.run_status === 'running') {
    const minuti = (Date.now() - new Date(r.run_at).getTime()) / 60_000
    if (minuti < MINUTI_MAX_RILEVAZIONE) {
      return { icon: '…', tone: 'run', text: `In corso · ${viaggi ?? `${r.trips} viaggi`} · ${lette}/${r.searches} date finora` }
    }
    return { icon: '✕', tone: 'bad', text: `Interrotta prima della fine · ${lette}/${r.searches} date` }
  }
  if (r.run_status === 'blocked') return { icon: '✕', tone: 'bad', text: `Bloccata da Google · ${lette}/${r.searches} date` }
  if (r.ok === 0) return { icon: '✕', tone: 'bad', text: 'Nessun volo trovato' }
  if (r.error || r.empty) {
    const parti = [r.error && `${r.error} non lette`, r.empty && `${r.empty} senza voli`].filter(Boolean)
    return { icon: '!', tone: 'warn', text: `${lette}/${r.searches} date · ${parti.join(', ')}` }
  }
  return { icon: '✓', tone: 'ok', text: `${r.searches}/${r.searches} date` }
}

function RunDetails({ runAt }: { runAt: string }) {
  const trips = useTrips().data ?? []
  const q = useQuery({
    queryKey: ['run-details', runAt],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('searches')
        .select('trip_id,direction,flight_date,status,found_count')
        .eq('run_at', runAt)
        .order('flight_date')
      if (error) throw error
      return data as SearchRow[]
    },
  })
  if (q.isPending) return <Spinner label="Carico il dettaglio…" />
  if (q.isError) return <ErrorState message={tripErrorMessage(q.error)} onRetry={() => q.refetch()} />

  const perViaggio = new Map<string, SearchRow[]>()
  for (const s of q.data) perViaggio.set(s.trip_id, [...(perViaggio.get(s.trip_id) ?? []), s])
  const righe = [...perViaggio].map(([id, xs]) => ({
    id,
    nome: trips.find((t) => t.id === id)?.name ?? 'Viaggio eliminato',
    ok: xs.filter((s) => s.status === 'ok').length,
    totale: xs.length,
    voli: xs.reduce((a, s) => a + (s.found_count ?? 0), 0),
    mancanti: xs.filter((s) => s.status !== 'ok'),
  }))
  righe.sort((a, b) => a.ok / a.totale - b.ok / b.totale || a.nome.localeCompare(b.nome))

  return (
    <ul className="runlog__details">
      {righe.map((r) => (
        <li key={r.id}>
          <div className="row-between">
            <span className="runlog__trip">{r.nome}</span>
            <span className={`small ${r.ok === r.totale ? 'muted' : 'warn-text'}`}>
              {r.ok}/{r.totale} date · {nf.format(r.voli)} voli
            </span>
          </div>
          {r.mancanti.length > 0 && (
            <p className="faint small">
              {r.mancanti
                .map((s) => `${s.direction === 'outbound' ? 'andata' : 'ritorno'} ${formatDayWeek(s.flight_date)} (${s.status === 'error' ? 'non letta' : 'nessun volo'})`)
                .join(' · ')}
            </p>
          )}
        </li>
      ))}
    </ul>
  )
}

/** Registro compatto delle ultime rilevazioni dello scraper. */
const CHIAVE_ESPANSA = 'quota-rilevazioni-espansa'
const leggiEspansa = () => {
  try {
    return localStorage.getItem(CHIAVE_ESPANSA) !== '0'
  } catch {
    return true
  }
}

export function RunLog() {
  const [aperta, setAperta] = useState<string | null>(null)
  const [espansa, setEspansa] = useState(leggiEspansa)
  const cambiaEspansa = () =>
    setEspansa((v) => {
      try {
        localStorage.setItem(CHIAVE_ESPANSA, v ? '0' : '1')
      } catch {
        /* ignora */
      }
      return !v
    })
  const q = useQuery({
    queryKey: ['run-log'],
    queryFn: async () => {
      const { data, error } = await supabase.from('run_log').select('*').order('run_at', { ascending: false }).limit(MAX_RUNS)
      if (error) throw error
      return data as RunRow[]
    },
    // Mentre una rilevazione è in corso il registro si aggiorna da solo ogni minuto.
    refetchInterval: (query) => (query.state.data?.some((r) => r.run_status === 'running') ? 60_000 : false),
  })

  return (
    <section className="card stack">
      <button className="runlog__head" onClick={cambiaEspansa} aria-expanded={espansa}>
        <span>
          <h2>Rilevazioni</h2>
          <span className="faint small">
            {espansa ? `Ultime ${MAX_RUNS} esecuzioni · tocca una riga per il dettaglio` : 'Tocca per vedere le ultime esecuzioni'}
          </span>
        </span>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" className={`runlog__chev${espansa ? ' is-open' : ''}`}>
          <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {q.isPending ? (
        <Spinner />
      ) : q.isError ? (
        <ErrorState message={tripErrorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : q.data.length === 0 ? (
        <p className="muted small">Nessuna rilevazione ancora.</p>
      ) : (
        <>
          {Date.now() - new Date(q.data[0].run_at).getTime() > ORE_SENZA_RILEVAZIONI * 3_600_000 && (
            <p className="banner banner--warn runlog__stale">
              Nessuna rilevazione da più di {ORE_SENZA_RILEVAZIONI} ore: controlla il workflow su GitHub Actions.
            </p>
          )}
          <ul className="runlog">
            {(espansa ? q.data : q.data.slice(0, 1)).map((r) => {
              const e = esito(r)
              const d = new Date(r.run_at)
              const open = aperta === r.run_at
              return (
                <li key={r.run_at}>
                  <button
                    className="runlog__row"
                    onClick={() => (espansa ? setAperta(open ? null : r.run_at) : cambiaEspansa())}
                    aria-expanded={espansa && open}
                  >
                    <span className={`runlog__icon runlog__icon--${e.tone}`} aria-hidden="true">
                      {e.icon}
                    </span>
                    <span className="runlog__main">
                      <span>
                        {when.format(d)}, {hour.format(d)}
                      </span>
                      <span className="faint small">
                        {e.tone === 'run' ? e.text : `${e.text} · ${r.trips} ${r.trips === 1 ? 'viaggio' : 'viaggi'}`}
                      </span>
                    </span>
                    <span className="runlog__found">
                      <strong>{nf.format(r.found)}</strong>
                      <span className="faint small">voli</span>
                    </span>
                  </button>
                  {open && espansa && <RunDetails runAt={r.run_at} />}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}

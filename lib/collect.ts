import 'server-only'
import { CITIES, type City } from './cities'
import { db } from './db'

/** Readings older than this are deleted by each collection. */
const KEEP_DAYS = 400
const TIMEOUT_MS = 10_000

type Owm = {
  dt: number
  main: { temp: number; feels_like?: number; temp_min?: number; temp_max?: number; pressure?: number; humidity?: number }
  wind?: { speed?: number; deg?: number; gust?: number }
  clouds?: { all?: number }
  visibility?: number
  rain?: { '1h'?: number }
  snow?: { '1h'?: number }
  weather?: { main?: string; description?: string; icon?: string }[]
}

export type Collected = { city: string; ok: boolean; temp?: number; error?: string }

async function fetchCity(c: City, key: string): Promise<Owm> {
  const url = new URL('https://api.openweathermap.org/data/2.5/weather')
  url.searchParams.set('lat', String(c.lat))
  url.searchParams.set('lon', String(c.lon))
  url.searchParams.set('units', 'metric')
  url.searchParams.set('appid', key)
  const res = await fetch(url, {
    cache: 'no-store',
    headers: { 'User-Agent': 'basekick-weather/1' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!res.ok) {
    // Never echo the URL: it carries the key.
    throw new Error(res.status === 401 ? 'OpenWeatherMap refused the key (401)' : `OpenWeatherMap answered ${res.status}`)
  }
  const body = (await res.json()) as Owm
  if (typeof body?.main?.temp !== 'number' || typeof body.dt !== 'number') throw new Error('unexpected response shape')
  return body
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const int = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null)
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : null)

/** Fetches every city and stores what came back; one city's failure doesn't stop the others. */
export async function collect(now = new Date()): Promise<Collected[]> {
  const key = process.env.OPENWEATHER_API_KEY
  if (!key) return CITIES.map((c) => ({ city: c.slug, ok: false, error: 'OPENWEATHER_API_KEY is not set' }))
  // The 10-minute slot this run fills: a retried run overwrites nothing.
  const slot = new Date(Math.floor(now.getTime() / 600_000) * 600_000)
  const pool = await db()
  const results = await Promise.all(
    CITIES.map(async (c): Promise<Collected> => {
      try {
        const w = await fetchCity(c, key)
        const cond = w.weather?.[0] ?? {}
        await pool.query(
          `INSERT INTO readings (city, at, observed_at, temp, feels_like, temp_min, temp_max, humidity, pressure,
                                 wind_speed, wind_deg, wind_gust, clouds, visibility, rain_1h, snow_1h,
                                 condition, description, icon)
           VALUES ($1, $2, to_timestamp($3), $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
           ON CONFLICT (city, at) DO NOTHING`,
          [
            c.slug,
            slot,
            w.dt,
            w.main.temp,
            num(w.main.feels_like),
            num(w.main.temp_min),
            num(w.main.temp_max),
            int(w.main.humidity),
            int(w.main.pressure),
            num(w.wind?.speed),
            int(w.wind?.deg),
            num(w.wind?.gust),
            int(w.clouds?.all),
            int(w.visibility),
            num(w.rain?.['1h']),
            num(w.snow?.['1h']),
            str(cond.main, 40),
            str(cond.description, 80),
            str(cond.icon, 8),
          ],
        )
        return { city: c.slug, ok: true, temp: w.main.temp }
      } catch (err) {
        return { city: c.slug, ok: false, error: (err as Error).message.slice(0, 120) }
      }
    }),
  )
  await pool.query(`DELETE FROM readings WHERE at < now() - make_interval(days => $1)`, [KEEP_DAYS])
  return results
}

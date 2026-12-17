import 'server-only'
import { CITIES, type City } from './cities'
import { arcQuery, arcWrite, hasArc, line, MEASUREMENT } from './arc'
import { db, hasDatabase } from './db'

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

/** One reading, as both stores take it. */
type Reading = {
  city: string
  slot: Date
  observedAt: number // epoch seconds
  temp: number
  feelsLike: number | null
  tempMin: number | null
  tempMax: number | null
  humidity: number | null
  pressure: number | null
  windSpeed: number | null
  windDeg: number | null
  windGust: number | null
  clouds: number | null
  visibility: number | null
  rain1h: number | null
  snow1h: number | null
  condition: string | null
  description: string | null
  icon: string | null
}

function toLine(r: Reading): string {
  return line(
    { city: r.city },
    {
      temp: r.temp,
      feels_like: r.feelsLike,
      temp_min: r.tempMin,
      temp_max: r.tempMax,
      humidity: { int: r.humidity },
      pressure: { int: r.pressure },
      wind_speed: r.windSpeed,
      wind_deg: { int: r.windDeg },
      wind_gust: r.windGust,
      clouds: { int: r.clouds },
      visibility: { int: r.visibility },
      rain_1h: r.rain1h ?? 0,
      snow_1h: r.snow1h ?? 0,
      observed_at: { int: r.observedAt },
      condition: r.condition,
      description: r.description,
      icon: r.icon,
    },
    r.slot.getTime(),
  )
}

/**
 * Arc doesn't upsert, so a retried run must not write its slot twice: skip
 * when the slot already has rows. On the first run against an empty Arc, copy
 * the Postgres history over (the move from Postgres, 2026-12-17).
 */
async function writeArc(readings: Reading[], slot: Date): Promise<string> {
  let count = 0
  try {
    const { rows } = await arcQuery(`SELECT count(*) AS n FROM ${MEASUREMENT}`)
    count = Number(rows[0]?.n ?? 0)
  } catch {
    count = 0 // the measurement doesn't exist before the first write
  }
  let note = ''
  if (count === 0 && hasDatabase()) {
    const { rows } = await (await db()).query(
      `SELECT city, at, extract(epoch FROM observed_at)::bigint AS obs, temp, feels_like, temp_min, temp_max, humidity,
              pressure, wind_speed, wind_deg, wind_gust, clouds, visibility, rain_1h, snow_1h, condition, description, icon
         FROM readings WHERE at < $1 ORDER BY at`,
      [slot],
    )
    const lines = rows.map((p) =>
      toLine({
        city: p.city,
        slot: new Date(p.at),
        observedAt: Number(p.obs),
        temp: Number(p.temp),
        feelsLike: p.feels_like,
        tempMin: p.temp_min,
        tempMax: p.temp_max,
        humidity: p.humidity,
        pressure: p.pressure,
        windSpeed: p.wind_speed,
        windDeg: p.wind_deg,
        windGust: p.wind_gust,
        clouds: p.clouds,
        visibility: p.visibility,
        rain1h: p.rain_1h,
        snow1h: p.snow_1h,
        condition: p.condition,
        description: p.description,
        icon: p.icon,
      }),
    )
    for (let i = 0; i < lines.length; i += 1000) await arcWrite(lines.slice(i, i + 1000))
    note = `copied ${lines.length} readings from Postgres; `
  } else if (count > 0) {
    const iso = slot.toISOString()
    const { rows } = await arcQuery(`SELECT count(*) AS n FROM ${MEASUREMENT} WHERE time = '${iso}'`)
    if (Number(rows[0]?.n ?? 0) > 0) return 'arc: slot already written'
  }
  if (readings.length) await arcWrite(readings.map(toLine))
  return `arc: ${note}wrote ${readings.length}`
}

async function writePostgres(readings: Reading[]): Promise<void> {
  const pool = await db()
  for (const r of readings) {
    await pool.query(
      `INSERT INTO readings (city, at, observed_at, temp, feels_like, temp_min, temp_max, humidity, pressure,
                             wind_speed, wind_deg, wind_gust, clouds, visibility, rain_1h, snow_1h,
                             condition, description, icon)
       VALUES ($1, $2, to_timestamp($3), $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
       ON CONFLICT (city, at) DO NOTHING`,
      [
        r.city, r.slot, r.observedAt, r.temp, r.feelsLike, r.tempMin, r.tempMax, r.humidity, r.pressure,
        r.windSpeed, r.windDeg, r.windGust, r.clouds, r.visibility, r.rain1h, r.snow1h, r.condition, r.description, r.icon,
      ],
    )
  }
  await pool.query(`DELETE FROM readings WHERE at < now() - make_interval(days => $1)`, [KEEP_DAYS])
}

/**
 * Fetches every city, then stores the readings: in Arc when ARC_URL is set,
 * and in Postgres while DATABASE_URL is still attached (the move's overlap).
 * One city's failure doesn't stop the others.
 */
export async function collect(now = new Date()): Promise<{ results: Collected[]; stores: string[] }> {
  const key = process.env.OPENWEATHER_API_KEY
  if (!key) return { results: CITIES.map((c) => ({ city: c.slug, ok: false, error: 'OPENWEATHER_API_KEY is not set' })), stores: [] }
  // The 10-minute slot this run fills.
  const slot = new Date(Math.floor(now.getTime() / 600_000) * 600_000)
  const readings: Reading[] = []
  const results = await Promise.all(
    CITIES.map(async (c): Promise<Collected> => {
      try {
        const w = await fetchCity(c, key)
        const cond = w.weather?.[0] ?? {}
        readings.push({
          city: c.slug,
          slot,
          observedAt: w.dt,
          temp: w.main.temp,
          feelsLike: num(w.main.feels_like),
          tempMin: num(w.main.temp_min),
          tempMax: num(w.main.temp_max),
          humidity: int(w.main.humidity),
          pressure: int(w.main.pressure),
          windSpeed: num(w.wind?.speed),
          windDeg: int(w.wind?.deg),
          windGust: num(w.wind?.gust),
          clouds: int(w.clouds?.all),
          visibility: int(w.visibility),
          rain1h: num(w.rain?.['1h']),
          snow1h: num(w.snow?.['1h']),
          condition: str(cond.main, 40),
          description: str(cond.description, 80),
          icon: str(cond.icon, 8),
        })
        return { city: c.slug, ok: true, temp: w.main.temp }
      } catch (err) {
        return { city: c.slug, ok: false, error: (err as Error).message.slice(0, 120) }
      }
    }),
  )
  const stores: string[] = []
  if (hasArc()) stores.push(await writeArc(readings, slot))
  if (hasDatabase()) {
    await writePostgres(readings)
    stores.push(`postgres: wrote ${readings.length}`)
  }
  return { results, stores }
}

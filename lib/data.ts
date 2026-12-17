import 'server-only'
import { CITIES, type City } from './cities'
import { db, hasDatabase } from './db'

/** An observation older than this is "No recent data" (OpenWeather observes about every 10 minutes). */
export const STALE_MS = 45 * 60_000

export type Current = {
  city: City
  at: string | null
  temp: number | null
  feelsLike: number | null
  humidity: number | null
  pressure: number | null
  windSpeed: number | null
  windDeg: number | null
  clouds: number | null
  condition: string | null
  description: string | null
  icon: string | null
  hi24: number | null
  lo24: number | null
  /** Hourly average temperature over the last 24 hours, oldest first. */
  spark: { t: string; v: number }[]
  stale: boolean
}

export type Point = {
  t: string
  temp: number
  tempMin: number
  tempMax: number
  humidity: number | null
  windSpeed: number | null
  pressure: number | null
  /** Average rain rate, mm/h. */
  rain: number | null
}

export type Range = '24h' | '7d' | '30d'

/** Each range's window and the bucket its points are averaged into. */
export const RANGES: Record<Range, { label: string; window: string; bucket: string }> = {
  '24h': { label: '24 hours', window: '24 hours', bucket: '10 minutes' },
  '7d': { label: '7 days', window: '7 days', bucket: '1 hour' },
  '30d': { label: '30 days', window: '30 days', bucket: '6 hours' },
}

const n = (v: unknown) => (v === null || v === undefined ? null : Number(v))

export async function overview(now = new Date()): Promise<{ cities: Current[]; unavailable: boolean }> {
  const empty = (c: City): Current => ({
    city: c,
    at: null,
    temp: null,
    feelsLike: null,
    humidity: null,
    pressure: null,
    windSpeed: null,
    windDeg: null,
    clouds: null,
    condition: null,
    description: null,
    icon: null,
    hi24: null,
    lo24: null,
    spark: [],
    stale: true,
  })
  if (!hasDatabase()) return { cities: CITIES.map(empty), unavailable: true }
  try {
    const pool = await db()
    const [latest, day, spark] = await Promise.all([
      pool.query(
        `SELECT DISTINCT ON (city) city, at, observed_at, temp, feels_like, humidity, pressure, wind_speed, wind_deg, clouds,
                condition, description, icon
           FROM readings WHERE at > now() - interval '1 day'
          ORDER BY city, at DESC`,
      ),
      pool.query(
        `SELECT city, max(temp) AS hi, min(temp) AS lo FROM readings
          WHERE at > now() - interval '24 hours' GROUP BY city`,
      ),
      pool.query(
        `SELECT city, date_trunc('hour', at) AS t, avg(temp) AS v FROM readings
          WHERE at > now() - interval '24 hours' GROUP BY 1, 2 ORDER BY 2`,
      ),
    ])
    const cities = CITIES.map((c): Current => {
      const l = latest.rows.find((r) => r.city === c.slug)
      const d = day.rows.find((r) => r.city === c.slug)
      if (!l) return empty(c)
      // Shown and judged by when OpenWeather observed it, not the slot it was stored in.
      const at = new Date(l.observed_at)
      return {
        city: c,
        at: at.toISOString(),
        temp: n(l.temp),
        feelsLike: n(l.feels_like),
        humidity: n(l.humidity),
        pressure: n(l.pressure),
        windSpeed: n(l.wind_speed),
        windDeg: n(l.wind_deg),
        clouds: n(l.clouds),
        condition: l.condition,
        description: l.description,
        icon: l.icon,
        hi24: d ? n(d.hi) : null,
        lo24: d ? n(d.lo) : null,
        spark: spark.rows.filter((r) => r.city === c.slug).map((r) => ({ t: new Date(r.t).toISOString(), v: Number(r.v) })),
        stale: now.getTime() - at.getTime() > STALE_MS,
      }
    })
    return { cities, unavailable: false }
  } catch (err) {
    console.error('weather: reading the overview failed:', (err as Error).message)
    return { cities: CITIES.map(empty), unavailable: true }
  }
}

export async function history(city: City, range: Range): Promise<{ points: Point[]; queryMs: number; sql: string }> {
  const r = RANGES[range]
  const sql = `SELECT date_bin('${r.bucket}', at, '2000-01-01') AS t,
       avg(temp) AS temp, min(temp) AS temp_min, max(temp) AS temp_max,
       avg(humidity) AS humidity, avg(wind_speed) AS wind_speed,
       avg(pressure) AS pressure, avg(coalesce(rain_1h, 0)) AS rain
  FROM readings
 WHERE city = $1 AND at > now() - interval '${r.window}'
 GROUP BY 1 ORDER BY 1`
  const started = performance.now()
  const { rows } = await (await db()).query(sql, [city.slug])
  const queryMs = Math.round((performance.now() - started) * 10) / 10
  return {
    queryMs,
    sql: sql.replace('$1', `'${city.slug}'`),
    points: rows.map((p) => ({
      t: new Date(p.t).toISOString(),
      temp: Number(p.temp),
      tempMin: Number(p.temp_min),
      tempMax: Number(p.temp_max),
      humidity: n(p.humidity),
      windSpeed: n(p.wind_speed),
      pressure: n(p.pressure),
      rain: n(p.rain),
    })),
  }
}

export async function stats(): Promise<{ rows: number; since: string | null }> {
  const { rows } = await (await db()).query(`SELECT count(*) AS n, min(at) AS since FROM readings`)
  return { rows: Number(rows[0].n), since: rows[0].since ? new Date(rows[0].since).toISOString() : null }
}

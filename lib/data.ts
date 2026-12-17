import 'server-only'
import { CITIES, type City } from './cities'
import { arcQuery, hasArc, MEASUREMENT } from './arc'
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
  if (!hasArc() && !hasDatabase()) return { cities: CITIES.map(empty), unavailable: true }
  try {
    const [latest, day, spark] = hasArc() ? await arcOverview() : await pgOverview()
    return { cities: build(latest, day, spark), unavailable: false }
  } catch (err) {
    console.error('weather: reading the overview failed:', (err as Error).message)
    return { cities: CITIES.map(empty), unavailable: true }
  }

  function build(latest: Row[], day: Row[], spark: Row[]): Current[] {
    return CITIES.map((c): Current => {
      const l = latest.find((r) => r.city === c.slug)
      const d = day.find((r) => r.city === c.slug)
      if (!l) return empty(c)
      // Shown and judged by when OpenWeather observed it, not the slot it was stored in.
      const at = new Date(typeof l.observed_at === 'number' ? l.observed_at * 1000 : (l.observed_at as string))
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
        condition: (l.condition as string) ?? null,
        description: (l.description as string) ?? null,
        icon: (l.icon as string) ?? null,
        hi24: d ? n(d.hi) : null,
        lo24: d ? n(d.lo) : null,
        spark: spark.filter((r) => r.city === c.slug).map((r) => ({ t: new Date(r.t as string).toISOString(), v: Number(r.v) })),
        stale: now.getTime() - at.getTime() > STALE_MS,
      }
    })
  }
}

type Row = Record<string, unknown>

async function arcOverview(): Promise<[Row[], Row[], Row[]]> {
  const [latest, day, spark] = await Promise.all([
    arcQuery(
      `SELECT city, time, observed_at, temp, feels_like, humidity, pressure, wind_speed, wind_deg, clouds, condition, description, icon
         FROM ${MEASUREMENT} WHERE time > now() - INTERVAL '1 day'
       QUALIFY row_number() OVER (PARTITION BY city ORDER BY time DESC) = 1`,
    ),
    arcQuery(`SELECT city, max(temp) AS hi, min(temp) AS lo FROM ${MEASUREMENT} WHERE time > now() - INTERVAL '24 hours' GROUP BY city`),
    arcQuery(
      `SELECT city, time_bucket(INTERVAL '1 hour', time) AS t, avg(temp) AS v FROM ${MEASUREMENT}
        WHERE time > now() - INTERVAL '24 hours' GROUP BY 1, 2 ORDER BY 2`,
    ),
  ])
  return [latest.rows, day.rows, spark.rows]
}

async function pgOverview(): Promise<[Row[], Row[], Row[]]> {
  {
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
    return [
      latest.rows.map((r) => ({ ...r, observed_at: new Date(r.observed_at).toISOString() })),
      day.rows,
      spark.rows.map((r) => ({ ...r, t: new Date(r.t).toISOString() })),
    ]
  }
}

export type Engine = 'arc' | 'postgres'

/** The engine the reads use: Arc once it's configured, Postgres before. */
export function engine(): Engine {
  return hasArc() ? 'arc' : 'postgres'
}

function toPoint(p: Row): Point {
  return {
    t: new Date(p.t as string).toISOString(),
    temp: Number(p.temp),
    tempMin: Number(p.temp_min),
    tempMax: Number(p.temp_max),
    humidity: n(p.humidity),
    windSpeed: n(p.wind_speed),
    pressure: n(p.pressure),
    rain: n(p.rain),
  }
}

/**
 * A city's buckets over a range. queryMs is the database's own time when it
 * reports one (Arc does), else the round trip measured here.
 */
export async function history(city: City, range: Range): Promise<{ points: Point[]; queryMs: number; sql: string; engine: Engine }> {
  const r = RANGES[range]
  if (hasArc()) {
    // The slug comes from CITIES, never from the request, so it can sit in the SQL.
    const sql = `SELECT time_bucket(INTERVAL '${r.bucket}', time) AS t,
       avg(temp) AS temp, min(temp) AS temp_min, max(temp) AS temp_max,
       avg(humidity) AS humidity, avg(wind_speed) AS wind_speed,
       avg(pressure) AS pressure, avg(rain_1h) AS rain
  FROM ${MEASUREMENT}
 WHERE city = '${city.slug}' AND time > now() - INTERVAL '${r.window}'
 GROUP BY 1 ORDER BY 1`
    const { rows, ms } = await arcQuery(sql)
    return { queryMs: ms, sql, engine: 'arc', points: rows.map(toPoint) }
  }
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
  return { queryMs, sql: sql.replace('$1', `'${city.slug}'`), engine: 'postgres', points: rows.map(toPoint) }
}

export async function stats(): Promise<{ rows: number; since: string | null }> {
  if (hasArc()) {
    const { rows } = await arcQuery(`SELECT count(*) AS n, min(time) AS since FROM ${MEASUREMENT}`).catch(() => ({ rows: [] as Row[] }))
    const r = rows[0]
    return { rows: Number(r?.n ?? 0), since: r?.since ? new Date(r.since as string).toISOString() : null }
  }
  const { rows } = await (await db()).query(`SELECT count(*) AS n, min(at) AS since FROM readings`)
  return { rows: Number(rows[0].n), since: rows[0].since ? new Date(rows[0].since).toISOString() : null }
}

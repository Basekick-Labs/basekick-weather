import 'server-only'
import { Pool } from 'pg'

/**
 * Postgres: one row per city per collection (every 10 minutes), metric
 * units as OpenWeatherMap returns them. The table is made on first use.
 */

let pool: Pool | null = null
let ready: Promise<void> | null = null

const SCHEMA = `
CREATE TABLE IF NOT EXISTS readings (
  city        text        NOT NULL,
  at          timestamptz NOT NULL,  -- the collection's 10-minute slot
  observed_at timestamptz NOT NULL,  -- OpenWeatherMap's own observation time
  temp        real        NOT NULL,  -- °C
  feels_like  real,
  temp_min    real,
  temp_max    real,
  humidity    smallint,              -- %
  pressure    smallint,              -- hPa
  wind_speed  real,                  -- m/s
  wind_deg    smallint,
  wind_gust   real,
  clouds      smallint,              -- %
  visibility  integer,               -- m
  rain_1h     real,                  -- mm
  snow_1h     real,                  -- mm
  condition   text,
  description text,
  icon        text,
  PRIMARY KEY (city, at)
);
CREATE INDEX IF NOT EXISTS readings_at ON readings (at);
`

export function hasDatabase(): boolean {
  return Boolean(process.env.DATABASE_URL)
}

export async function db(): Promise<Pool> {
  if (!pool) {
    // The attached URL carries sslmode and the CA (db attach).
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 6, idleTimeoutMillis: 30_000 })
    pool.on('error', (err) => console.error('pg pool:', err.message))
  }
  if (!ready) {
    ready = pool.query(SCHEMA).then(
      () => undefined,
      (err) => {
        ready = null
        throw err
      },
    )
  }
  await ready
  return pool
}

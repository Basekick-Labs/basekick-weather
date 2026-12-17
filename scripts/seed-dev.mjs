// Local development only: fills a local Postgres with 30 days of invented
// readings so the charts have something to draw. Never run it against a
// Basekick database: it refuses any URL that isn't localhost.
import pg from 'pg'

const url = process.env.DATABASE_URL ?? ''
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(url)) {
  console.error('seed-dev: DATABASE_URL must point at localhost')
  process.exit(1)
}
const base = { 'st-louis': 4, 'new-york': 3, 'san-francisco': 12, london: 8, madrid: 10, 'buenos-aires': 24 }
const icons = ['01d', '02d', '03d', '04d', '10d', '01n', '04n']
const c = new pg.Client({ connectionString: url })
await c.connect()
await c.query('TRUNCATE readings')
const now = Math.floor(Date.now() / 600_000) * 600_000
for (const [city, t0] of Object.entries(base)) {
  const rows = []
  for (let i = 30 * 144; i >= 1; i--) {
    const at = new Date(now - i * 600_000)
    const day = Math.sin(((at.getUTCHours() + at.getUTCMinutes() / 60 - 9) / 24) * 2 * Math.PI)
    const drift = 3 * Math.sin(i / 700) + 1.5 * Math.sin(i / 97)
    const temp = t0 + 4 * day + drift
    rows.push([city, at, temp, temp - 1.5, Math.round(65 - 15 * day + 5 * Math.sin(i / 50)), Math.round(1015 + 6 * Math.sin(i / 300)), Math.max(0, 4 + 3 * Math.sin(i / 40)), icons[Math.abs(Math.round(drift * 2)) % icons.length]])
  }
  for (let k = 0; k < rows.length; k += 500) {
    const chunk = rows.slice(k, k + 500)
    const vals = chunk.map((_, j) => `($${j * 8 + 1}, $${j * 8 + 2}, $${j * 8 + 2}, $${j * 8 + 3}, $${j * 8 + 4}, $${j * 8 + 5}, $${j * 8 + 6}, $${j * 8 + 7}, 'Clouds', 'scattered clouds', $${j * 8 + 8})`).join(',')
    await c.query(`INSERT INTO readings (city, at, observed_at, temp, feels_like, humidity, pressure, wind_speed, condition, description, icon) VALUES ${vals}`, chunk.flat())
  }
}
const { rows } = await c.query('SELECT count(*) FROM readings')
console.log('seed-dev: readings', rows[0].count)
await c.end()

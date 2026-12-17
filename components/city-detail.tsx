'use client'

import Link from 'next/link'
import type { Current, Point, Range } from '@/lib/data'
import { LineChart } from './charts'
import { useUnits } from './units'
import { WeatherIcon } from './weather-icon'

const LABELS: Record<Range, string> = { '24h': '24 hours', '7d': '7 days', '30d': '30 days' }
const SPAN_MS: Record<Range, number> = { '24h': 86_400_000, '7d': 7 * 86_400_000, '30d': 30 * 86_400_000 }

export function CityDetail({
  current,
  points,
  range,
  sql,
  queryMs,
  rows,
  now,
  engine,
}: {
  current: Current
  points: Point[]
  range: Range
  sql: string
  queryMs: number
  rows: number
  /** When the server read the data: the charts' time axis ends here. */
  now: string
  engine: 'arc' | 'postgres'
}) {
  const u = useUnits()
  const tz = current.city.tz
  const end = new Date(now).getTime()
  const domain: [number, number] = [end - SPAN_MS[range], end]
  const timeFormat = (d: Date) =>
    new Intl.DateTimeFormat(
      'en-US',
      range === '24h' ? { hour: 'numeric', timeZone: tz } : { month: 'short', day: 'numeric', timeZone: tz },
    ).format(d)

  return (
    <div className="space-y-6">
      <div className="card flex flex-wrap items-center gap-x-8 gap-y-4 p-6">
        <div className="flex items-center gap-4">
          <WeatherIcon code={current.icon} className="h-16 w-16" />
          <div>
            <p className="font-mono text-5xl font-semibold tabular-nums tracking-[-0.04em] text-ink">{u.fmtTemp(current.temp)}</p>
            <p className="text-sm capitalize text-body">{current.description ?? 'No readings yet'}</p>
          </div>
        </div>
        <dl className="grid flex-1 grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
          {[
            ['Feels like', u.fmtTemp(current.feelsLike)],
            ['Humidity', current.humidity === null ? '—' : `${current.humidity}%`],
            ['Wind', u.fmtWind(current.windSpeed)],
            ['Pressure', u.fmtPressure(current.pressure)],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-muted">{k}</dt>
              <dd className="font-mono text-ink">{v}</dd>
            </div>
          ))}
        </dl>
      </div>

      <nav aria-label="Range" className="flex gap-2">
        {(Object.keys(LABELS) as Range[]).map((r) => (
          <Link
            key={r}
            href={`/city/${current.city.slug}?range=${r}`}
            aria-current={r === range ? 'page' : undefined}
            className={`rounded-full px-4 py-1.5 text-sm transition-colors ${
              r === range ? 'bg-ink text-white' : 'border border-line-strong bg-white/70 text-body hover:text-ink'
            }`}
          >
            {LABELS[r]}
          </Link>
        ))}
      </nav>

      <section className="card p-5" aria-labelledby="t">
        <h2 id="t" className="mb-3 flex items-baseline justify-between font-semibold text-ink">
          Temperature <span className="font-mono text-xs font-normal text-muted">{range === '24h' ? 'every 10 minutes' : 'average, with min–max band'} ({u.tempUnit})</span>
        </h2>
        <LineChart
          label={`Temperature in ${current.city.name} over the last ${LABELS[range]}`}
          series={points.map((p) => ({ t: p.t, v: u.temp(p.temp), lo: u.temp(p.tempMin), hi: u.temp(p.tempMax) }))}
          band={range !== '24h'}
          domain={domain}
          minSpan={4}
          unit={u.tempUnit}
          format={(v) => v.toFixed(0)}
          timeFormat={timeFormat}
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5" aria-labelledby="h">
          <h2 id="h" className="mb-3 flex items-baseline justify-between font-semibold text-ink">
            Humidity <span className="font-mono text-xs font-normal text-muted">%</span>
          </h2>
          <LineChart
            label={`Humidity in ${current.city.name}`}
            series={points.map((p) => ({ t: p.t, v: p.humidity }))}
            unit="%"
            color="#5E86B8"
            domain={domain}
            minSpan={10}
            height={200}
            width={420}
            timeFormat={timeFormat}
          />
        </section>
        <section className="card p-5" aria-labelledby="w">
          <h2 id="w" className="mb-3 flex items-baseline justify-between font-semibold text-ink">
            Wind <span className="font-mono text-xs font-normal text-muted">{u.windUnit}</span>
          </h2>
          <LineChart
            label={`Wind speed in ${current.city.name}`}
            series={points.map((p) => ({ t: p.t, v: p.windSpeed === null ? null : u.wind(p.windSpeed) }))}
            unit={u.windUnit}
            color="#3a6a3a"
            domain={domain}
            minSpan={4}
            height={200}
            width={420}
            timeFormat={timeFormat}
          />
        </section>
      </div>

      <details className="card group p-5">
        <summary className="flex cursor-pointer items-center justify-between text-sm font-medium text-ink">
          How this chart is read from {engine === 'arc' ? 'Arc' : 'Postgres'}
          <span className="font-mono text-xs font-normal text-muted">
            {engine === 'arc' ? `Arc ran it in ${queryMs} ms` : `${queryMs} ms`} · {points.length} point{points.length === 1 ? '' : 's'} · {rows.toLocaleString('en-US')} readings stored
          </span>
        </summary>
        <pre className="mt-4 overflow-x-auto rounded-xl bg-[#0c1f15] p-4 font-mono text-xs leading-relaxed text-[#d7e6d8]">
          {sql}
        </pre>
      </details>
    </div>
  )
}

'use client'

import Link from 'next/link'
import type { Current } from '@/lib/data'
import { Sparkline } from './charts'
import { useUnits } from './units'
import { WeatherIcon } from './weather-icon'

function localTime(tz: string) {
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: tz }).format(new Date())
}

function ago(iso: string) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000)
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`
}

export function CityCards({ cities }: { cities: Current[] }) {
  const u = useUnits()
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {cities.map((c) => (
        <li key={c.city.slug}>
          <Link
            href={`/city/${c.city.slug}`}
            className="card group flex h-full flex-col p-5 transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-[var(--shadow-card-hover)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold tracking-[-0.01em] text-ink">{c.city.name}</h2>
                <p className="font-mono text-xs text-muted" suppressHydrationWarning>
                  {c.city.country} · {localTime(c.city.tz)}
                </p>
              </div>
              <WeatherIcon code={c.icon} className="h-12 w-12 shrink-0" />
            </div>

            {c.temp === null ? (
              <p className="mt-6 text-sm text-muted">No readings yet. The first arrive within 10 minutes.</p>
            ) : (
              <>
                <div className="mt-3 flex items-end gap-3">
                  <span className="font-mono text-5xl font-semibold tabular-nums tracking-[-0.04em] text-ink">
                    {u.fmtTemp(c.temp)}
                  </span>
                  <span className="pb-1.5 text-sm capitalize text-body">{c.description ?? c.condition}</span>
                </div>
                <p className="mt-1 font-mono text-xs text-muted">
                  H {u.fmtTemp(c.hi24)} · L {u.fmtTemp(c.lo24)} · feels {u.fmtTemp(c.feelsLike)}
                </p>
                {c.spark.length >= 2 ? (
                  <Sparkline values={c.spark.map((s) => s.v)} className="mt-4 h-10 w-full" />
                ) : (
                  <p className="mt-4 flex h-10 items-center text-xs text-muted">The 24-hour line fills in as readings arrive.</p>
                )}
                <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-line pt-3 text-xs">
                  <div>
                    <dt className="text-muted">Humidity</dt>
                    <dd className="font-mono text-ink">{c.humidity === null ? '—' : `${c.humidity}%`}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Wind</dt>
                    <dd className="font-mono text-ink">{u.fmtWind(c.windSpeed)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Pressure</dt>
                    <dd className="font-mono text-ink">{u.fmtPressure(c.pressure)}</dd>
                  </div>
                </dl>
                <p
                  className={`mt-3 font-mono text-[11px] ${c.stale ? 'text-warn' : 'text-muted'}`}
                  suppressHydrationWarning
                >
                  {c.stale ? 'No recent data · observed ' : 'Observed '}
                  {c.at && ago(c.at)}
                </p>
              </>
            )}
          </Link>
        </li>
      ))}
    </ul>
  )
}

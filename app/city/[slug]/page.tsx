import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { CityDetail } from '@/components/city-detail'
import { citySlug } from '@/lib/cities'
import { history, overview, RANGES, stats, type Range } from '@/lib/data'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ range?: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = citySlug((await params).slug)
  return c ? { title: c.name, description: `Weather in ${c.name}: the last 24 hours, 7 days and 30 days, every 10 minutes.` } : {}
}

export default async function CityPage({ params, searchParams }: Props) {
  await connection()
  const city = citySlug((await params).slug)
  if (!city) notFound()
  const r = (await searchParams).range
  const range: Range = r && r in RANGES ? (r as Range) : '24h'
  const [{ cities }, h, s] = await Promise.all([overview(), history(city, range), stats()])
  const current = cities.find((c) => c.city.slug === city.slug)!
  return (
    <div className="relative">
      <div aria-hidden="true" className="sky-wash pointer-events-none absolute inset-x-0 top-0 h-72" />
      <div className="relative mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <Link href="/" className="text-sm text-accent hover:text-accent-strong">
          ← All cities
        </Link>
        <h1 className="mb-6 mt-2 text-3xl font-semibold tracking-[-0.03em] text-ink">
          {city.name} <span className="font-mono text-base font-normal text-muted">{city.country}</span>
        </h1>
        <CityDetail current={current} points={h.points} range={range} sql={h.sql} queryMs={h.queryMs} rows={s.rows} now={new Date().toISOString()} engine={h.engine} />
      </div>
    </div>
  )
}

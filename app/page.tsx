import { connection } from 'next/server'
import { CityCards } from '@/components/city-cards'
import { overview } from '@/lib/data'

export default async function Page() {
  await connection()
  const { cities, unavailable } = await overview()
  return (
    <>
      {/* Reload every 5 minutes: the collector runs every 10. */}
      <meta httpEquiv="refresh" content="300" />
      <section className="relative">
        <div aria-hidden="true" className="sky-wash pointer-events-none absolute inset-0 -top-16" />
        <div aria-hidden="true" className="dot-field pointer-events-none absolute inset-x-0 -top-16 h-[380px]" />
        <div className="relative mx-auto max-w-6xl px-4 pb-8 pt-12 sm:px-6 md:pt-16">
          <p className="mb-4 flex items-center gap-2.5 font-mono text-xs uppercase tracking-[0.16em] text-accent">
            <span aria-hidden="true" className="h-[7px] w-[7px] rounded-full bg-accent" />
            Weather demo
          </p>
          <h1 className="max-w-2xl text-balance text-3xl font-semibold tracking-[-0.03em] text-ink md:text-[2.6rem] md:leading-[1.08]">
            Six cities, collected every 10 minutes.
          </h1>
          <p className="mt-4 max-w-2xl text-pretty text-lg leading-relaxed text-body">
            A Basekick task calls OpenWeather, the app stores each reading in Arc, a time-series database on Basekick, and these charts read it back.
            Pick a city for its history.
          </p>
          {unavailable && (
            <p role="alert" className="mt-4 text-sm text-warn">
              The readings can’t be loaded right now. Try again in a minute.
            </p>
          )}
        </div>
      </section>
      <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
        <CityCards cities={cities} />
      </div>
    </>
  )
}

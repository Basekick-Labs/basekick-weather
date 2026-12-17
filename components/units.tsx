'use client'

import { createContext, useContext, useEffect, useState } from 'react'

/** Readings are stored metric; this converts for display. The choice is kept per visitor. */
export type System = 'metric' | 'imperial'

const Ctx = createContext<{ system: System; set: (s: System) => void }>({ system: 'metric', set: () => {} })

export function UnitsProvider({ children }: { children: React.ReactNode }) {
  const [system, setSystem] = useState<System>('metric')
  useEffect(() => {
    const saved = window.localStorage.getItem('units')
    if (saved === 'imperial' || saved === 'metric') setSystem(saved)
  }, [])
  const set = (s: System) => {
    setSystem(s)
    window.localStorage.setItem('units', s)
  }
  return <Ctx.Provider value={{ system, set }}>{children}</Ctx.Provider>
}

export function useUnits() {
  const { system } = useContext(Ctx)
  const imperial = system === 'imperial'
  return {
    system,
    tempUnit: imperial ? '°F' : '°C',
    windUnit: imperial ? 'mph' : 'km/h',
    pressureUnit: imperial ? 'inHg' : 'hPa',
    temp: (c: number) => (imperial ? (c * 9) / 5 + 32 : c),
    wind: (ms: number) => (imperial ? ms * 2.23694 : ms * 3.6),
    pressure: (hpa: number) => (imperial ? hpa * 0.02953 : hpa),
    fmtTemp: (c: number | null) => (c === null ? '—' : `${Math.round(imperial ? (c * 9) / 5 + 32 : c)}°`),
    fmtWind: (ms: number | null) =>
      ms === null ? '—' : `${Math.round(imperial ? ms * 2.23694 : ms * 3.6)} ${imperial ? 'mph' : 'km/h'}`,
    fmtPressure: (h: number | null) => (h === null ? '—' : imperial ? `${(h * 0.02953).toFixed(2)} inHg` : `${Math.round(h)} hPa`),
  }
}

export function UnitToggle() {
  const { system, set } = useContext(Ctx)
  return (
    <div className="inline-flex items-center rounded-full border border-line bg-tint/70 p-0.5 font-mono text-xs" role="radiogroup" aria-label="Units">
      {(
        [
          ['metric', '°C'],
          ['imperial', '°F'],
        ] as const
      ).map(([s, label]) => (
        <button
          key={s}
          type="button"
          role="radio"
          aria-checked={system === s}
          onClick={() => set(s)}
          className={`rounded-full px-3 py-1 transition-colors ${
            system === s ? 'bg-white text-ink shadow-[0_1px_2px_rgb(15_39_26/0.08)]' : 'text-muted hover:text-ink'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

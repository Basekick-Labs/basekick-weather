/**
 * A condition glyph from OpenWeatherMap's icon code (01d, 10n, …), drawn in
 * the palette: no third-party images.
 */
export function WeatherIcon({ code, className = 'h-10 w-10' }: { code: string | null; className?: string }) {
  const kind = (code ?? '').slice(0, 2)
  const night = (code ?? '').endsWith('n')
  const sun = night ? (
    <path d="M26 9a11 11 0 1 0 9 15A9 9 0 0 1 26 9Z" fill="#8AAEDB" />
  ) : (
    <g>
      <circle cx="24" cy="20" r="8" fill="#E8B84A" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <line
          key={a}
          x1="24"
          y1="6"
          x2="24"
          y2="9"
          stroke="#E8B84A"
          strokeWidth="2.2"
          strokeLinecap="round"
          transform={`rotate(${a} 24 20)`}
        />
      ))}
    </g>
  )
  const cloud = (fill = '#C9D6C6', dy = 0) => (
    <path
      d={`M14 ${36 + dy}h20a7 7 0 0 0 0-14 10 10 0 0 0-19-2 6 6 0 0 0-1 16Z`}
      fill={fill}
    />
  )
  const drops = (color: string) =>
    [16, 24, 32].map((x) => <line key={x} x1={x} y1="38" x2={x - 2} y2="44" stroke={color} strokeWidth="2.2" strokeLinecap="round" />)
  let body: React.ReactNode
  switch (kind) {
    case '01':
      body = sun
      break
    case '02':
      body = (
        <>
          <g transform="translate(-6 -4) scale(0.9)">{sun}</g>
          {cloud('#DDE6DA', 2)}
        </>
      )
      break
    case '03':
    case '04':
      body = (
        <>
          {kind === '04' && <g transform="translate(6 -6) scale(0.8)">{cloud('#DDE6DA')}</g>}
          {cloud('#B8C7B5')}
        </>
      )
      break
    case '09':
    case '10':
      body = (
        <>
          {cloud('#B8C7B5', -4)}
          {drops('#8AAEDB')}
        </>
      )
      break
    case '11':
      body = (
        <>
          {cloud('#8C9C90', -4)}
          <path d="M25 33l-5 7h5l-3 7 8-10h-5l3-4Z" fill="#E8B84A" />
        </>
      )
      break
    case '13':
      body = (
        <>
          {cloud('#C9D6C6', -4)}
          {[16, 24, 32].map((x) => (
            <circle key={x} cx={x} cy="41" r="1.8" fill="#8AAEDB" />
          ))}
        </>
      )
      break
    case '50':
      body = [14, 21, 28, 35].map((y, i) => (
        <line key={y} x1={8 + (i % 2) * 4} y1={y} x2={40 - (i % 2) * 4} y2={y} stroke="#B8C7B5" strokeWidth="2.6" strokeLinecap="round" />
      ))
      break
    default:
      body = cloud('#DDE6DA')
  }
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      {body}
    </svg>
  )
}

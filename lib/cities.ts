/** The cities collected every 10 minutes, in the order the page shows them. */
export type City = { slug: string; name: string; country: string; lat: number; lon: number; tz: string }

export const CITIES: City[] = [
  { slug: 'st-louis', name: 'St. Louis', country: 'US', lat: 38.627, lon: -90.199, tz: 'America/Chicago' },
  { slug: 'new-york', name: 'New York', country: 'US', lat: 40.713, lon: -74.006, tz: 'America/New_York' },
  { slug: 'san-francisco', name: 'San Francisco', country: 'US', lat: 37.775, lon: -122.419, tz: 'America/Los_Angeles' },
  { slug: 'london', name: 'London', country: 'GB', lat: 51.507, lon: -0.128, tz: 'Europe/London' },
  { slug: 'madrid', name: 'Madrid', country: 'ES', lat: 40.417, lon: -3.704, tz: 'Europe/Madrid' },
  { slug: 'buenos-aires', name: 'Buenos Aires', country: 'AR', lat: -34.604, lon: -58.382, tz: 'America/Argentina/Buenos_Aires' },
]

export function citySlug(slug: string): City | undefined {
  return CITIES.find((c) => c.slug === slug)
}

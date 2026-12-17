import { OG_SIZE, renderOgImage } from '@/lib/og'

export const alt = 'Weather demo on Basekick: six cities collected every 10 minutes into Postgres and charted.'
export const size = OG_SIZE
export const contentType = 'image/png'

export default function OpengraphImage() {
  return renderOgImage()
}

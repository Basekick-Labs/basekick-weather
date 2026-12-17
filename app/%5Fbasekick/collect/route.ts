import { collect } from '@/lib/collect'
import { hasArc } from '@/lib/arc'
import { hasDatabase } from '@/lib/db'
import { fromBasekick } from '@/lib/task-auth'

// The collector task: POST /_basekick/collect, signed by Basekick, every 10 minutes.
export async function POST(req: Request) {
  if (!fromBasekick(req, '/_basekick/collect')) return new Response('forbidden\n', { status: 403 })
  if (!hasArc() && !hasDatabase()) return new Response('no database\n', { status: 503 })
  const { results, stores } = await collect()
  const ok = results.filter((r) => r.ok).length
  const lines = results.map((r) => (r.ok ? `${r.city}=${r.temp}` : `${r.city}: ${r.error}`)).join('\n')
  // A run where every city failed is a failed run, so the task shows it.
  return new Response(`${ok}/${results.length} cities\n${lines}\n${stores.join('\n')}\n`, {
    status: ok === 0 ? 502 : 200,
    headers: { 'Content-Type': 'text/plain' },
  })
}

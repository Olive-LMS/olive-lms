import { checkReadiness } from '@/server/health/readiness'

export const dynamic = 'force-dynamic'

/**
 * Whether this server can do its work. Anyone may ask, because what watches a
 * server has no account, so the answer holds the names of the failed checks and
 * nothing else.
 */
export async function GET(): Promise<Response> {
  const failed = await checkReadiness()
  return Response.json(failed.length === 0 ? { status: 'ready' } : { status: 'unready', failed }, {
    status: failed.length === 0 ? 200 : 503,
    headers: { 'cache-control': 'no-store' },
  })
}

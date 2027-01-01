export const dynamic = 'force-dynamic'

/**
 * That the process can answer, and nothing else: it reads no setting and reaches
 * no service. Anyone may ask, because what watches a server has no account.
 */
export function GET(): Response {
  return Response.json({ status: 'alive' }, { headers: { 'cache-control': 'no-store' } })
}

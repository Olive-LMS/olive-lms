import { Badge } from '@/components/ui/badge'
import type { HandInStatus } from '@/server/derive/hand-in'

const LABEL: Record<HandInStatus, string> = {
  marked: 'Marked',
  'handed-in': 'Handed in',
  missing: 'Missing',
  'to-do': 'To do',
}

export function StatusBadge({ status }: { status: HandInStatus }) {
  const isDone = status === 'marked' || status === 'handed-in'
  return (
    <Badge variant={isDone ? 'mint' : 'grey'} className="shrink-0">
      {LABEL[status]}
    </Badge>
  )
}

import { useTranslations } from 'next-intl'
import { Badge } from '@/components/ui/badge'
import type { HandInStatus } from '@/server/derive/hand-in'

export function StatusBadge({ status }: { status: HandInStatus }) {
  const t = useTranslations('assignment.status')
  const isDone = status === 'marked' || status === 'handed-in'
  return (
    <Badge variant={isDone ? 'mint' : 'grey'} className="shrink-0">
      {t(status)}
    </Badge>
  )
}

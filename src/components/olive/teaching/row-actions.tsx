import { ActionButton } from '@/components/olive/form/action-button'
import { Icon } from '@/components/olive/icon'
import type { FormAction } from '@/lib/form-state'

/** Up, down and delete, for one of several things in an order. */
export function RowActions({
  about,
  values,
  move,
  remove,
  isFirst,
  isLast,
}: {
  about: string
  values: Record<string, string>
  move: FormAction
  remove: FormAction
  isFirst: boolean
  isLast: boolean
}) {
  return (
    <div className="flex shrink-0 items-center gap-1">
      {!isFirst && (
        <ActionButton
          action={move}
          values={{ ...values, direction: 'up' }}
          variant="ghost"
          size="icon"
          aria-label={`Move ${about} up`}
        >
          <Icon name="caret-up" size={16} aria-hidden />
        </ActionButton>
      )}
      {!isLast && (
        <ActionButton
          action={move}
          values={{ ...values, direction: 'down' }}
          variant="ghost"
          size="icon"
          aria-label={`Move ${about} down`}
        >
          <Icon name="caret-down" size={16} aria-hidden />
        </ActionButton>
      )}
      <ActionButton
        action={remove}
        values={values}
        confirm={`Delete ${about}? This can’t be undone.`}
        variant="ghost"
        size="sm"
        aria-label={`Delete ${about}`}
      >
        Delete
      </ActionButton>
    </div>
  )
}

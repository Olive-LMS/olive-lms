import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** Something folded behind a button, such as a form for editing the row it is on. */
export function Disclosure({
  label,
  about,
  className,
  children,
}: {
  label: string
  /** Which row this is on, for someone hearing one of many identical buttons. */
  about?: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <details className={cn('min-w-0', className)}>
      <summary
        className={cn(
          buttonVariants({ size: 'sm' }),
          'w-max cursor-pointer list-none [&::-webkit-details-marker]:hidden',
        )}
      >
        {label}
        {about && <span className="sr-only"> {about}</span>}
      </summary>
      <div className="mt-3 rounded-md border border-border p-4">{children}</div>
    </details>
  )
}

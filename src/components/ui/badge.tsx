import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

/** Mirrors the handoff's `.pill-*` classes. */
const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 ' +
    'text-[10px] font-bold leading-tight tracking-[0.3px]',
  {
    variants: {
      variant: {
        default: 'bg-muted text-foreground',
        dark: 'bg-pill-dark text-pill-dark-foreground',
        mint: 'bg-secondary text-secondary-foreground',
        green: 'bg-primary text-primary-foreground',
        red: 'bg-destructive text-destructive-foreground',
        blue: 'bg-pill-blue text-pill-blue-foreground',
        yellow: 'bg-pill-yellow text-pill-yellow-foreground',
        grey: 'bg-pill-grey text-pill-grey-foreground',
      },
    },
    defaultVariants: { variant: 'default' },
  },
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />
  )
}

export { Badge, badgeVariants }

import * as React from 'react'
import { Slot } from 'radix-ui'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 rounded-full font-bold ' +
    'whitespace-nowrap transition-[transform,background-color,box-shadow] ' +
    'duration-150 hover:-translate-y-px disabled:pointer-events-none ' +
    'disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        // `default` and `outline` are the two neutral variants: neither has a
        // fill that separates it from the surface behind it, so the border is
        // the only thing that makes the control perceivable. It reads
        // --input-border, which clears WCAG 1.4.11's 3:1 against --card,
        // --background, and --muted in both themes; --border does not, and is
        // for decorative hairlines. A shadow alone is not a boundary:
        // `default`'s own `shadow-pop`, composited over --card, measures
        // 1.25:1 in the light theme and 1.12:1 in dark — nowhere near a
        // perceivable edge on its own, which is why the border underneath it
        // is what actually makes the control's boundary visible.
        default: 'border border-input-border bg-card text-foreground shadow-pop hover:bg-muted',
        olive: 'bg-primary text-primary-foreground hover:bg-primary-hover shadow-pop',
        mint: 'bg-secondary text-secondary-foreground hover:bg-secondary-hover',
        // Transparent, so it can be on any surface, and --primary is under AA as
        // text on --muted.
        ghost: 'bg-transparent text-primary-strong hover:bg-muted hover:text-primary-hover',
        outline: 'border border-input-border bg-transparent hover:bg-muted',
        destructive: 'bg-destructive text-destructive-foreground hover:bg-destructive-hover',
      },
      size: {
        sm: 'h-[26px] px-3 text-[11px]',
        default: 'h-[34px] px-4 text-xs',
        lg: 'h-[42px] px-6 text-[13px]',
        icon: 'size-[34px] rounded-full p-0',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot.Root : 'button'
    return (
      <Comp
        ref={ref}
        data-slot="button"
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      />
    )
  },
)
Button.displayName = 'Button'

export { Button, buttonVariants }

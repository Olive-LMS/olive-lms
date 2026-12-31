import { Input } from '@/components/ui/input'

/** A text input with its visible label, and an optional line of help tied to it. */
export function Field({
  label,
  name,
  hint,
  ...props
}: { label: string; name: string; hint?: string } & Omit<React.ComponentProps<'input'>, 'id'>) {
  const hintId = hint ? `${name}-hint` : undefined
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={name} className="text-xs font-bold text-foreground">
        {label}
      </label>
      <Input id={name} name={name} required aria-describedby={hintId} {...props} />
      {hint && (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  )
}

/** Mounted before there is anything to say, so a screen reader announces the change. */
export function FormError({ children }: { children?: string }) {
  return (
    <p role="alert" className="text-xs font-semibold text-foreground empty:hidden">
      {children}
    </p>
  )
}

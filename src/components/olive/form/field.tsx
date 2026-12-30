import { useId } from 'react'
import { Icon } from '@/components/olive/icon'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

const LABEL_CLASS = 'text-xs font-bold text-foreground'
/** `Input`'s own look, for the two native controls that have no primitive. */
const CONTROL_CLASS = 'w-full border border-input-border bg-card px-4 text-sm text-foreground'

type Labelled = { label: string; name: string; hint?: string; className?: string }

/** A control under its visible label, with an optional line of help tied to it. */
function Labelling({
  label,
  hint,
  className,
  children,
}: Omit<Labelled, 'name'> & {
  children: (ids: { id: string; 'aria-describedby'?: string }) => React.ReactNode
}) {
  // Generated, because a page can hold the same form once per row.
  const id = useId()
  const hintId = `${id}-hint`
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <label htmlFor={id} className={LABEL_CLASS}>
        {label}
      </label>
      {children({ id, 'aria-describedby': hint ? hintId : undefined })}
      {hint && (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  )
}

export function Field({
  label,
  hint,
  className,
  ...props
}: Labelled & Omit<React.ComponentProps<'input'>, 'id' | 'className'>) {
  return (
    <Labelling label={label} hint={hint} className={className}>
      {(ids) => <Input required {...ids} {...props} />}
    </Labelling>
  )
}

export function TextAreaField({
  label,
  hint,
  className,
  ...props
}: Labelled & Omit<React.ComponentProps<'textarea'>, 'id' | 'className'>) {
  return (
    <Labelling label={label} hint={hint} className={className}>
      {(ids) => (
        <textarea
          required
          rows={3}
          className={cn(CONTROL_CLASS, 'rounded-md py-2.5')}
          {...ids}
          {...props}
        />
      )}
    </Labelling>
  )
}

export function SelectField({
  label,
  hint,
  className,
  options,
  ...props
}: Labelled & {
  options: readonly { value: string; label: string }[]
} & Omit<React.ComponentProps<'select'>, 'id' | 'className' | 'children'>) {
  return (
    <Labelling label={label} hint={hint} className={className}>
      {(ids) => (
        <div className="relative">
          <select
            required
            className={cn(CONTROL_CLASS, 'h-10 appearance-none rounded-full pr-10')}
            {...ids}
            {...props}
          >
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <Icon
            name="caret-down"
            size={16}
            className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
        </div>
      )}
    </Labelling>
  )
}

export function CheckField({
  label,
  className,
  ...props
}: Omit<Labelled, 'hint'> & Omit<React.ComponentProps<'input'>, 'id' | 'type' | 'className'>) {
  return (
    <label className={cn('flex items-center gap-2', LABEL_CLASS, className)}>
      <input type="checkbox" className="size-4 accent-primary" {...props} />
      {label}
    </label>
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

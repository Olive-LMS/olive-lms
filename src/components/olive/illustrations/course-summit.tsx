export interface IllustrationProps {
  size?: number
  className?: string
}

/**
 * Marks the top of the course journey — the summit a learner is climbing
 * toward. A brand asset, not an icon: it carries multiple fills and reads at
 * 48–140px, where a single-stroke line icon would collapse.
 */
export function CourseSummit({ size = 88, className }: IllustrationProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 88 88"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="44" cy="44" r="44" fill="var(--olive-pale)" />
      <path d="M18 62 38 30l12 18 7-10 13 24H18Z" fill="var(--olive)" />
      <path d="M38 30 50 48l-7 10-9-14 4-14Z" fill="var(--olive-dark)" />
      <path d="m33 39 5-9 5 8-4 6-6-5Z" fill="var(--illustration-highlight)" />
      <path d="M57 38v-9" stroke="var(--accent-navy)" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M57 29h9l-3 3.5 3 3.5h-9Z" fill="var(--accent-yellow)" />
    </svg>
  )
}

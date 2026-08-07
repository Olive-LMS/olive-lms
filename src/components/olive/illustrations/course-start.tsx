import type { IllustrationProps } from './course-summit'

/**
 * Marks the bottom of the course journey — where a learner begins. Pairs
 * with CourseSummit; see that file for why these are brand assets.
 */
export function CourseStart({ size = 100, className }: IllustrationProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="50" cy="50" r="50" fill="var(--olive-pale)" />
      <ellipse cx="50" cy="72" rx="26" ry="6" fill="var(--olive-mint)" />
      <path d="M38 74V28" stroke="var(--accent-navy)" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M38 28h30l-9 11 9 11H38Z" fill="var(--accent-yellow)" />
      <path d="M38 39h30l-9 11H38V39Z" fill="var(--accent-yellow-2)" />
      <circle cx="38" cy="26" r="3.5" fill="var(--olive-dark)" />
    </svg>
  )
}

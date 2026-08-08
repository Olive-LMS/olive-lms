import { CardTitle } from '@/components/ui/card'

/**
 * A card in the course detail screen's right rail — "Teamwork", "Course
 * updates" — deliberately not the generic `Card` from `src/components/ui`.
 * `.right-rail-card` in the design shares `Card`'s own radius (`var(--r-xl)`
 * in the design's own token scale, which this app's re-derived ladder names
 * `rounded-lg` — both resolve to 20px; `rounded-xl` here would be 24px, one
 * ladder step too far), but not its padding: 16px 18px, not `Card`'s uniform
 * 20px. Padding is the one real geometric difference, which is what earns
 * this its own component rather than a variant of `Card`. `CardTitle` is
 * still reused for its heading-level flexibility — every caller here sits as
 * a sibling of the journey card's own section heading, so this renders
 * `<h2>` to match rather than `CardTitle`'s own default of `<h3>`.
 */
export function RightRailCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-3.5 rounded-lg bg-card px-[18px] py-4 shadow-card-lg">
      <CardTitle level={2} className="mb-3 text-sm">
        {title}
      </CardTitle>
      {children}
    </div>
  )
}

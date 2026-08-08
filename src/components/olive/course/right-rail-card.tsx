import { CardTitle } from '@/components/ui/card'

/**
 * A card in the course detail screen's right rail — "Teamwork", "Course
 * updates" — deliberately not the generic `Card` from `src/components/ui`:
 * the design gives this its own radius (24px) and padding (16px 18px), one
 * step off `Card`'s own (20px, 20px all round), so reusing `Card` outright
 * would have approximated the geometry rather than matched it. `CardTitle`
 * is still reused for its heading-level flexibility — every caller here sits
 * as a sibling of the journey card's own section heading, so this renders
 * `<h2>` to match rather than `CardTitle`'s own default of `<h3>`.
 */
export function RightRailCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-3.5 rounded-xl bg-card px-[18px] py-4 shadow-card-lg">
      <CardTitle level={2} className="mb-3 text-sm">
        {title}
      </CardTitle>
      {children}
    </div>
  )
}

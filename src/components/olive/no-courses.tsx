/** What a screen built from someone's courses shows a person who has none. */
export function NoCourses({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-card px-6 py-14 text-center shadow-card-lg">
      <p className="text-base font-extrabold tracking-tight text-foreground">No courses yet</p>
      <p className="mt-1 text-sm text-muted-foreground">{children}</p>
    </div>
  )
}

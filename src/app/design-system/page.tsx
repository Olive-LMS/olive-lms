import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Icon, ICON_NAMES } from '@/components/olive/icon'
import { CourseSummit } from '@/components/olive/illustrations/course-summit'
import { CourseStart } from '@/components/olive/illustrations/course-start'
import { ThemeToggle } from '@/components/olive/theme-toggle'

const SWATCHES = [
  ['--olive', 'Olive'],
  ['--olive-dark', 'Olive dark'],
  ['--olive-mint', 'Mint'],
  ['--olive-pale', 'Pale'],
  ['--accent-yellow', 'Yellow'],
  ['--accent-red', 'Red'],
  ['--accent-blue', 'Blue'],
  ['--accent-navy', 'Navy'],
] as const

const BUTTONS = ['default', 'olive', 'mint', 'ghost', 'outline', 'destructive'] as const
const PILLS = ['default', 'dark', 'mint', 'green', 'red', 'blue', 'yellow', 'grey'] as const

export default function DesignSystemPage() {
  return (
    <main className="mx-auto max-w-5xl space-y-10 p-10">
      <header className="flex items-center justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[1.8px] text-muted-foreground">
            Olive
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
            Design system
          </h1>
        </div>
        <ThemeToggle />
      </header>

      {/*
        Each card's title is the first heading tier under the <h1> above, so
        every CardTitle here asks for level 2. Rendering them at CardTitle's
        default (3) would skip a level and fail axe's heading-order check.
      */}
      <Card>
        <CardHeader>
          <CardTitle level={2}>Colour</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-4">
          {SWATCHES.map(([token, label]) => (
            <div key={token} className="w-24">
              <div
                className="h-16 w-full rounded-lg shadow-card"
                style={{ background: `var(${token})` }}
              />
              <p className="mt-2 text-[11px] font-semibold text-muted-foreground">{label}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle level={2}>Buttons</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          {BUTTONS.map((variant) => (
            <Button key={variant} variant={variant} data-testid={`button-${variant}`}>
              {variant}
            </Button>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle level={2}>Pills</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          {PILLS.map((variant) => (
            <Badge key={variant} variant={variant}>
              {variant}
            </Badge>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle level={2}>Icons</CardTitle>
        </CardHeader>
        <CardContent
          data-testid="icon-gallery"
          className="grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-4"
        >
          {ICON_NAMES.map((name) => (
            <div key={name} className="flex flex-col items-center gap-2 text-muted-foreground">
              <Icon name={name} />
              <span className="text-[10px]">{name}</span>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle level={2}>Milestone illustrations</CardTitle>
        </CardHeader>
        <CardContent className="flex items-end gap-8">
          <div data-testid="illustration-summit">
            <CourseSummit />
          </div>
          <div data-testid="illustration-start">
            <CourseStart />
          </div>
        </CardContent>
      </Card>
    </main>
  )
}

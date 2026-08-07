'use client'

import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Toaster, toast } from '@/components/ui/sonner'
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

      <Card>
        <CardHeader>
          <CardTitle level={2}>Input</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-4">
          <div className="flex w-56 flex-col gap-1.5">
            <label
              htmlFor="ds-input-default"
              className="text-[11px] font-semibold text-muted-foreground-subtle"
            >
              Email
            </label>
            <Input id="ds-input-default" defaultValue="reader@olive.dev" />
          </div>
          <div className="flex w-56 flex-col gap-1.5">
            <label
              htmlFor="ds-input-placeholder"
              className="text-[11px] font-semibold text-muted-foreground-subtle"
            >
              Search
            </label>
            <Input id="ds-input-placeholder" placeholder="Start typing for search" />
          </div>
          <div className="flex w-56 flex-col gap-1.5">
            <label
              htmlFor="ds-input-disabled"
              className="text-[11px] font-semibold text-muted-foreground-subtle"
            >
              Disabled
            </label>
            <Input id="ds-input-disabled" placeholder="Unavailable" disabled />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle level={2}>Switch</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-6">
          <div className="flex items-center gap-3">
            <Switch defaultChecked aria-label="Email digest, on" />
            <span className="text-sm font-semibold text-foreground">On</span>
          </div>
          <div className="flex items-center gap-3">
            <Switch aria-label="Email digest, off" />
            <span className="text-sm font-semibold text-foreground">Off</span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle level={2}>Avatar</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-4">
          <Avatar size="sm">
            <AvatarFallback>DL</AvatarFallback>
          </Avatar>
          <Avatar size="default">
            <AvatarFallback>DL</AvatarFallback>
          </Avatar>
          <Avatar size="lg">
            <AvatarFallback>DL</AvatarFallback>
          </Avatar>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle level={2}>Dropdown menu</CardTitle>
        </CardHeader>
        <CardContent>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline">Row options</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem>Edit</DropdownMenuItem>
              <DropdownMenuItem>Duplicate</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive">Delete</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle level={2}>Tabs</CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="overview">
            <TabsList>
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="details">Details</TabsTrigger>
            </TabsList>
            <TabsContent value="overview">
              <p className="text-sm text-muted-foreground">A summary of the course unit.</p>
            </TabsContent>
            <TabsContent value="details">
              <p className="text-sm text-muted-foreground">Every lesson and its due date.</p>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle level={2}>Accordion</CardTitle>
        </CardHeader>
        <CardContent>
          <Accordion type="single" collapsible className="w-full max-w-md">
            <AccordionItem value="item-1">
              <AccordionTrigger>What is Olive?</AccordionTrigger>
              <AccordionContent>
                An open-source, self-hostable learning management system.
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="item-2">
              <AccordionTrigger>How do I enrol?</AccordionTrigger>
              <AccordionContent>
                An educator adds you to a course, or you accept an invite link.
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle level={2}>Progress</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Progress value={0} aria-label="Not started, 0%" />
          <Progress value={45} aria-label="In progress, 45%" />
          <Progress value={100} aria-label="Complete, 100%" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle level={2}>Skeleton</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-1/3" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle level={2}>Table</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Assessment</TableHead>
                <TableHead>Grade</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell>Quiz 1</TableCell>
                <TableCell>92</TableCell>
              </TableRow>
              <TableRow>
                <TableCell>Assignment 2</TableCell>
                <TableCell>85</TableCell>
              </TableRow>
              <TableRow>
                <TableCell>Midterm</TableCell>
                <TableCell>78</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle level={2}>Sheet</CardTitle>
        </CardHeader>
        <CardContent>
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline">Open panel</Button>
            </SheetTrigger>
            <SheetContent>
              <SheetTitle>Filters</SheetTitle>
              <SheetDescription>Narrow the course list by status and term.</SheetDescription>
            </SheetContent>
          </Sheet>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle level={2}>Toast</CardTitle>
        </CardHeader>
        <CardContent>
          <Button onClick={() => toast('Quick add — pick a lesson, note or message')}>
            Show toast
          </Button>
        </CardContent>
      </Card>

      <Toaster />
    </main>
  )
}

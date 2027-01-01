import {
  Bell,
  Bold,
  BookOpen,
  CalendarDays,
  Captions,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleCheck,
  CircleHelp,
  CirclePlay,
  Cloud,
  CloudUpload,
  Clock,
  Ellipsis,
  EllipsisVertical,
  FileText,
  Flag,
  Flame,
  GraduationCap,
  Heading2,
  Heading3,
  Info,
  Italic,
  Leaf,
  Link,
  List,
  ListChecks,
  ListOrdered,
  Lock,
  LogOut,
  Mail,
  Maximize2,
  Menu,
  MessageCircle,
  Minimize2,
  Paperclip,
  Pause,
  Play,
  Plus,
  Puzzle,
  Redo2,
  Reply,
  Search,
  Send,
  Settings,
  SlidersHorizontal,
  SquarePen,
  Star,
  TextQuote,
  Trash2,
  Undo2,
  Users,
  Video,
  Volume2,
  VolumeX,
  X,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Maps the handoff's icon vocabulary onto lucide. Three handoff name pairs
 * resolve to the same lucide component rather than getting one each:
 * `star`/`star-f` share `Star`, switched between outline and filled by the
 * `fill` prop (see `FILLED` below) — a real outline/fill distinction.
 * `lock`/`lock-line` share `Lock`, and `gear`/`settings` share `Settings`;
 * lucide only has one glyph for each of those, so those two pairs render
 * identically rather than getting a real outline/fill distinction.
 */
const ICONS = {
  menu: Menu,
  search: Search,
  mail: Mail,
  bell: Bell,
  chat: MessageCircle,
  graduate: GraduationCap,
  book: BookOpen,
  calendar: CalendarDays,
  community: Users,
  help: CircleHelp,
  settings: Settings,
  filters: SlidersHorizontal,
  logout: LogOut,
  play: Play,
  'play-c': CirclePlay,
  pause: Pause,
  doc: FileText,
  video: Video,
  info: Info,
  clock: Clock,
  flag: Flag,
  flame: Flame,
  lock: Lock,
  'lock-line': Lock,
  check: Check,
  'check-c': CircleCheck,
  plus: Plus,
  x: X,
  'caret-right': ChevronRight,
  'caret-left': ChevronLeft,
  'caret-down': ChevronDown,
  'caret-up': ChevronUp,
  expand: Maximize2,
  contract: Minimize2,
  edit: SquarePen,
  trash: Trash2,
  star: Star,
  'star-f': Star,
  paperclip: Paperclip,
  reply: Reply,
  'more-h': Ellipsis,
  'more-v': EllipsisVertical,
  volume: Volume2,
  'volume-off': VolumeX,
  captions: Captions,
  gear: Settings,
  cloud: Cloud,
  upload: CloudUpload,
  puzzle: Puzzle,
  list: ListChecks,
  send: Send,
  leaf: Leaf,
  bold: Bold,
  italic: Italic,
  heading: Heading2,
  subheading: Heading3,
  bullets: List,
  numbers: ListOrdered,
  quote: TextQuote,
  link: Link,
  undo: Undo2,
  redo: Redo2,
} satisfies Record<string, LucideIcon>

export type IconName = keyof typeof ICONS

export const ICON_NAMES = Object.keys(ICONS) as readonly IconName[]

/**
 * Names that are turned over where text reads from right to left: those that
 * point back or on along the line, and those that draw lines of text from the
 * edge it starts at. Every other icon is the same both ways, `play` and `volume`
 * among them, and so is `numbers`, whose digits would be back to front.
 */
const MIRRORED = new Set<IconName>([
  'caret-left',
  'caret-right',
  'logout',
  'reply',
  'send',
  'undo',
  'redo',
  'list',
  'bullets',
  'quote',
])

/** Names that render as a solid glyph rather than an outline. */
const FILLED = new Set<IconName>(['star-f'])

export interface IconProps extends Omit<
  React.SVGProps<SVGSVGElement>,
  'ref' | 'fill' | 'stroke' | 'width' | 'height'
> {
  name: IconName
  size?: number
  strokeWidth?: number
}

/**
 * Every icon in Olive renders through here. The handoff draws icons at 20px
 * with a 1.8 stroke; lucide defaults to 24px at 2, so the defaults are
 * corrected once here rather than at each call site.
 */
export function Icon({ name, size = 20, strokeWidth = 1.8, className, ...props }: IconProps) {
  const Glyph = ICONS[name]
  const ariaLabel = props['aria-label']
  const labelled =
    (typeof ariaLabel === 'string' && ariaLabel.trim() !== '') ||
    props['aria-labelledby'] !== undefined
  return (
    <Glyph
      width={size}
      height={size}
      strokeWidth={strokeWidth}
      fill={FILLED.has(name) ? 'currentColor' : 'none'}
      className={cn('shrink-0', MIRRORED.has(name) && 'rtl:-scale-x-100', className)}
      aria-hidden={labelled ? undefined : 'true'}
      role={labelled ? 'img' : undefined}
      {...props}
    />
  )
}

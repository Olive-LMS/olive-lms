import type { IconName } from '@/components/olive/icon'
import type { LessonKind } from '@/fixtures/types'

/**
 * One glyph per lesson kind, for every screen that draws one.
 *
 * It is a single shared map rather than a convention because it was two maps
 * for a while and they disagreed: the dashboard's lesson card drew `doc` for
 * a reading and `list` for a quiz, the lesson screen's stepper drew `book`
 * and `edit`, and a learner met both on the way from one to the other. Each
 * component's own tests were green — neither had any way to see the other —
 * and the stepper's map sat under a comment claiming every kind mapped to
 * exactly one icon, which was true of that file and false of the product.
 * Two maps that must agree and cannot check each other is the shape of the
 * defect; one map they both read is the fix.
 *
 * The glyphs are the lesson screen's. The source design assigns an icon by
 * hand per lesson in its mock data rather than by kind, so there is no kind
 * rule in it to transcribe — but its stepper is the one place three different
 * kinds appear side by side with three distinct glyphs (`book`, `puzzle`,
 * `edit`, for that unit's reading, practice and quiz), which makes it the
 * only kind-discriminating set the design actually contains. Its dashboard
 * cards cannot be that set: they use `doc` for a reading and `doc` again for
 * a quiz, so those glyphs are keyed to something other than kind.
 *
 * Colour is deliberately not here. `LessonCard` fills a coloured disc behind
 * its glyph and the stepper does not, so the fill is that card's decision,
 * made from tokens it has already contrast-audited; only the glyph is a fact
 * about the kind.
 */
export const LESSON_KIND_ICON: Record<LessonKind, IconName> = {
  video: 'video',
  reading: 'book',
  practice: 'puzzle',
  quiz: 'edit',
}

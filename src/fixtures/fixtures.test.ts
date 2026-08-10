import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import ts from 'typescript'
import { activityEvents, calendarEvents } from './activity'
import { gradeCategories, gradeItems, grades, gradingSchemes } from './assessment'
import { courses, enrollments, terms } from './catalog'
import { lessons, transcriptCues, units } from './content'
import { notifications } from './notifications'
import { REFERENCE_NOW } from './now'
import { lessonProgress, notes } from './progress'

/**
 * Keys whose values the UI computes. A fixture carrying one has stored an
 * answer in place of the facts the answer comes from, which is the defect
 * this fixture set exists to remove.
 *
 * `letter` is deliberately absent: a grading scheme's band letters are facts
 * it owns. A stored course grade would be called `grade`, which is banned.
 */
const BANNED = ['progress', 'percent', 'grade', 'pct', 'passed', 'dim', 'fade', 'state']

/** Extract a property name or throw if it is not a literal. */
const nameOf = (name: ts.PropertyName): string => {
  if (ts.isIdentifier(name) || ts.isStringLiteralLike(name) || ts.isNumericLiteral(name)) {
    return name.text
  }
  if (ts.isComputedPropertyName(name) && ts.isStringLiteralLike(name.expression)) {
    return name.expression.text
  }
  throw new Error(
    `fixtures may only declare literal property names, so that every key can be checked; ` +
      `found one built at runtime: ${name.getText()}`,
  )
}

/** Every property name declared in `source`, however it is written. Rejects dynamic keys. */
function keysIn(source: string): string[] {
  const file = ts.createSourceFile('probe.ts', source, ts.ScriptTarget.Latest, true)
  const keys: string[] = []

  const visit = (node: ts.Node): void => {
    if (ts.isShorthandPropertyAssignment(node)) {
      keys.push(node.name.text)
    } else if (
      ts.isPropertyAssignment(node) ||
      ts.isPropertySignature(node) ||
      ts.isPropertyDeclaration(node) ||
      ts.isGetAccessorDeclaration(node) ||
      ts.isSetAccessorDeclaration(node) ||
      ts.isMethodDeclaration(node) ||
      ts.isMethodSignature(node)
    ) {
      keys.push(nameOf(node.name))
    }
    ts.forEachChild(node, visit)
  }

  visit(file)
  return keys
}

function bannedKeysIn(source: string): string[] {
  return [...new Set(keysIn(source).filter((k) => BANNED.includes(k)))].sort()
}

/** Scan a fixture file and throw with context if the scan fails. */
function scanFixtureFile(filename: string, source: string): string[] {
  try {
    return bannedKeysIn(source)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    throw new Error(`${filename}: ${message}`)
  }
}

describe('the key scanner', () => {
  it.each([
    ['plain', 'const x = { progress: 70 }'],
    ['quoted', 'const x = { "state": "done" }'],
    ['bracketed', "const x = { ['progress']: 70 }"],
    ['backticked', 'const x = { [`progress`]: 70 }'],
    ['spaced brackets', "const x = { [ 'progress' ]: 70 }"],
  ])('finds a banned key written as %s', (_form, source) => {
    expect(bannedKeysIn(source).length).toBe(1)
  })

  it('does not match a key that merely starts with a banned one', () => {
    expect(bannedKeysIn('const x = { progressNotes: "x", stateless: 1 }')).toEqual([])
  })

  it('ignores comments', () => {
    expect(bannedKeysIn('// progress: 70\nconst a = 1')).toEqual([])
  })

  it('does not mistake a URL in a string for a comment', () => {
    expect(bannedKeysIn('const u = "http://x"\nconst o = { progress: 1 }')).toEqual(['progress'])
  })

  it('finds shorthand properties', () => {
    expect(bannedKeysIn('const progress = 1; const x = { progress }')).toEqual(['progress'])
  })

  it('does not match array indices', () => {
    expect(bannedKeysIn('const items = []; items[0]: never')).toEqual([])
  })

  it('does not match member access like x.y', () => {
    expect(bannedKeysIn('const obj = {}; obj.progress: unknown')).toEqual([])
  })

  it.each([
    ['a getter', 'const x = { get progress() { return 70 } }'],
    ['a setter', 'const x = { set progress(v: number) {} }'],
    ['a method', 'const x = { progress() { return 70 } }'],
  ])('finds a banned key declared as %s', (_form, source) => {
    expect(bannedKeysIn(source)).toEqual(['progress'])
  })

  it.each([
    ['a template expression', 'const x = { [`${"progress"}`]: 70 }'],
    ['a variable', 'const k = "progress"; const x = { [k]: 70 }'],
  ])('refuses to scan a key built at runtime — %s', (_form, source) => {
    expect(() => bannedKeysIn(source)).toThrow(/literal property names/)
  })
})

const FIXTURE_DIR = resolve(process.cwd(), 'src/fixtures')
const fixtureFiles = readdirSync(FIXTURE_DIR).filter(
  (f) => f.endsWith('.ts') && !f.endsWith('.test.ts'),
)

describe('fixtures store facts', () => {
  it('has fixture files to scan', () => {
    expect(fixtureFiles.length).toBeGreaterThan(0)
  })

  it('finds keys in them, so a broken scanner cannot pass vacuously', () => {
    const all = fixtureFiles.flatMap((f) => keysIn(readFileSync(`${FIXTURE_DIR}/${f}`, 'utf8')))
    expect(all.length).toBeGreaterThan(20)
  })

  it.each(fixtureFiles)('%s stores no derived value', (file) => {
    const found = scanFixtureFile(file, readFileSync(`${FIXTURE_DIR}/${file}`, 'utf8'))
    expect(found, `${file} carries derived keys: ${found.join(', ')}`).toEqual([])
  })
})

describe('catalog and content', () => {
  it('carries the six courses the design shows', () => {
    expect(courses.map((c) => c.code)).toEqual([
      'PSY101',
      'SOC101',
      'MAT201',
      'PHY101',
      'PHI102',
      'POL101',
    ])
  })

  it('puts every course in a term that exists', () => {
    const termIds = new Set(terms.map((t) => t.id))
    for (const c of courses) expect(termIds, c.code).toContain(c.termId)
  })

  it('enrolls the learner in every course', () => {
    const mine = enrollments.filter((e) => e.userId === 'usr_donna').map((e) => e.courseId)
    expect(new Set(mine)).toEqual(new Set(courses.map((c) => c.id)))
  })

  it('puts every unit in a course that exists', () => {
    const courseIds = new Set(courses.map((c) => c.id))
    for (const u of units) expect(courseIds, u.id).toContain(u.courseId)
  })

  it('puts every lesson in a unit that exists', () => {
    const unitIds = new Set(units.map((u) => u.id))
    for (const l of lessons) expect(unitIds, l.id).toContain(l.unitId)
  })

  it('numbers units from one, without gaps, within each course', () => {
    for (const c of courses) {
      const ordinals = units
        .filter((u) => u.courseId === c.id)
        .map((u) => u.ordinal)
        .sort((a, b) => a - b)
      expect(ordinals, c.code).toEqual(ordinals.map((_, i) => i + 1))
    }
  })

  it('points every afterUnit rule at a unit in the same course', () => {
    const byId = new Map(units.map((u) => [u.id, u]))
    for (const u of units) {
      if (u.release.kind !== 'afterUnit') continue
      const target = byId.get(u.release.unitId)
      expect(target, `${u.id} releases after a unit that does not exist`).toBeDefined()
      expect(target!.courseId, `${u.id} releases after a unit in another course`).toBe(u.courseId)
    }
  })

  it.each([
    ['crs_psy101', 20],
    ['crs_soc101', 20],
    ['crs_mat201', 25],
    ['crs_phy101', 25],
    ['crs_phi102', 4],
    ['crs_pol101', 4],
  ])('gives %s exactly %i lessons', (courseId, count) => {
    const unitIds = units.filter((u) => u.courseId === courseId).map((u) => u.id)
    expect(lessons.filter((l) => unitIds.includes(l.unitId))).toHaveLength(count)
  })

  it('gives the lesson on screen a transcript', () => {
    expect(transcriptCues.filter((c) => c.lessonId === 'lsn_psy101_6_2').length).toBeGreaterThan(2)
  })
})

describe('progress, assessment, and activity', () => {
  it.each([
    ['crs_psy101', 14],
    ['crs_soc101', 9],
    ['crs_mat201', 7],
    ['crs_phy101', 3],
    ['crs_phi102', 0],
    ['crs_pol101', 0],
  ])('records %i completed lessons for %s', (courseId, done) => {
    const unitIds = units.filter((u) => u.courseId === courseId).map((u) => u.id)
    const lessonIds = lessons.filter((l) => unitIds.includes(l.unitId)).map((l) => l.id)
    const completed = lessonProgress.filter(
      (p) => p.userId === 'usr_donna' && lessonIds.includes(p.lessonId) && p.completedAt !== null,
    )
    expect(completed).toHaveLength(done)
  })

  it('leaves the lesson on screen partly watched', () => {
    const p = lessonProgress.find(
      (r) => r.lessonId === 'lsn_psy101_6_2' && r.userId === 'usr_donna',
    )
    expect(p).toMatchObject({ positionSeconds: 1638, completedAt: null })
  })

  it('gives every completed lesson a position equal to its duration', () => {
    const byId = new Map(lessons.map((l) => [l.id, l]))
    for (const p of lessonProgress) {
      if (p.completedAt === null) continue
      expect(p.positionSeconds, p.lessonId).toBe(byId.get(p.lessonId)!.durationSeconds)
    }
  })

  it('never records a position beyond a lesson duration', () => {
    const byId = new Map(lessons.map((l) => [l.id, l]))
    for (const p of lessonProgress) {
      expect(p.positionSeconds, p.lessonId).toBeLessThanOrEqual(
        byId.get(p.lessonId)!.durationSeconds,
      )
    }
  })

  it('sums each course’s category weights to 100', () => {
    const byCourse = new Map<string, number>()
    for (const c of gradeCategories)
      byCourse.set(c.courseId, (byCourse.get(c.courseId) ?? 0) + c.weight)
    for (const [courseId, total] of byCourse) expect(total, courseId).toBe(100)
  })

  it('leaves the final exam ungraded, so renormalization has something to do', () => {
    const finals = gradeItems.filter((i) => i.categoryId === 'gcat_psy101_final')
    expect(finals).toHaveLength(1)
    expect(grades.filter((g) => g.gradeItemId === finals[0].id)).toHaveLength(0)
  })

  it('puts every grade item in a category belonging to the item’s own course', () => {
    // `getGradebook` scopes a course's items by category alone. That is only
    // the same partition as scoping by `courseId` while these two fields
    // agree, so the agreement is checked rather than assumed.
    const byId = new Map(gradeCategories.map((c) => [c.id, c]))
    for (const i of gradeItems) {
      expect(byId.get(i.categoryId)?.courseId, `${i.id} names a category in another course`).toBe(
        i.courseId,
      )
    }
  })

  it('gives ungraded courses no categories at all', () => {
    for (const courseId of ['crs_phy101', 'crs_phi102', 'crs_pol101']) {
      expect(
        gradeCategories.filter((c) => c.courseId === courseId),
        courseId,
      ).toHaveLength(0)
    }
  })

  it('orders the grading scheme bands high to low', () => {
    for (const s of gradingSchemes) {
      const mins = s.bands.map((b) => b.min)
      expect(mins, s.id).toEqual([...mins].sort((a, b) => b - a))
    }
  })

  it('bottoms every grading scheme out at zero, so any result gets a letter', () => {
    // `letterFor` throws rather than inventing a letter for a percentage no
    // band covers. That branch is unreachable for a scheme shaped like this
    // one, and this is what keeps it that way.
    for (const s of gradingSchemes) {
      expect(Math.min(...s.bands.map((b) => b.min)), s.id).toBe(0)
    }
  })

  it('points every calendar event at a lesson that exists in the unit it names', () => {
    // A wrong id here is invisible in the planner — the event still renders,
    // still shows its title, still links somewhere — and only fails when a
    // reader clicks it and the lesson route calls `notFound()`. Nothing else
    // in the suite reads these two ids together.
    const byId = new Map(lessons.map((l) => [l.id, l]))
    const unitById = new Map(units.map((u) => [u.id, u]))
    for (const e of calendarEvents) {
      // Both ids are nullable — an event need not be tied to a unit or a
      // lesson at all, and `getPlanner` links such an event to its course
      // instead. What is checked is the pair when it is present.
      if (e.unitId !== null) {
        expect(unitById.get(e.unitId)?.courseId, `${e.id} names a unit outside its course`).toBe(
          e.courseId,
        )
      }
      if (e.lessonId === null) continue
      const lesson = byId.get(e.lessonId)
      expect(lesson, `${e.id} names a lesson that does not exist`).toBeDefined()
      expect(lesson!.unitId, `${e.id}'s lesson belongs to the wrong unit`).toBe(e.unitId)
    }
  })

  it('schedules this week’s events inside the term', () => {
    expect(calendarEvents.length).toBeGreaterThan(0)
    for (const e of calendarEvents) {
      expect(e.startsAt >= '2026-04-06', e.id).toBe(true)
      expect(e.endsAt > e.startsAt, e.id).toBe(true)
    }
  })

  it('writes each activity event a distinct body', () => {
    const bodies = activityEvents.map((e) => e.body)
    expect(new Set(bodies).size, 'the prototype repeated one string five times').toBe(bodies.length)
  })

  it('attributes every teamwork event to an actor', () => {
    for (const e of activityEvents.filter((e) => e.kind === 'teamwork')) {
      expect(e.actorId, e.id).not.toBeNull()
    }
  })

  it('gives the lesson on screen its notes', () => {
    expect(notes.filter((n) => n.lessonId === 'lsn_psy101_6_2').length).toBeGreaterThanOrEqual(4)
  })
})

describe('notifications', () => {
  it('gives the learner both unread and read rows, so neither state is unreachable', () => {
    const mine = notifications.filter((n) => n.userId === 'usr_donna')
    expect(mine.some((n) => n.readAt === null)).toBe(true)
    expect(mine.some((n) => n.readAt !== null)).toBe(true)
  })

  it('carries an unread row belonging to someone else', () => {
    const foreign = notifications.filter((n) => n.userId !== 'usr_donna')
    expect(foreign.length).toBeGreaterThan(0)
    expect(foreign.some((n) => n.readAt === null)).toBe(true)
  })

  it('covers every kind, so no icon or colour branch is unreachable', () => {
    expect(new Set(notifications.map((n) => n.kind))).toEqual(
      new Set(['due', 'lesson', 'grade', 'message']),
    )
  })

  it('never occurs after the reference clock', () => {
    for (const n of notifications) {
      expect(Date.parse(n.occurredAt), n.id).toBeLessThanOrEqual(Date.parse(REFERENCE_NOW))
    }
  })

  it('reads a notification no earlier than it occurred', () => {
    for (const n of notifications) {
      if (n.readAt === null) continue
      expect(Date.parse(n.readAt), n.id).toBeGreaterThanOrEqual(Date.parse(n.occurredAt))
    }
  })
})

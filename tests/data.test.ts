import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { openDB } from 'idb'
import { addReview, applyImport, changeReading, fullBackup, mergeConflicts, openLibrary, restore, saveLesson, toEntry } from '../src/database'
import { bulkSelections, planImport, previewImport, reviewImport } from '../src/importer'
import { dayKey, reschedule, scoreQuestion, streaks } from '../src/learning'
import { DEFAULTS, STORES, cardSignature, lessonSchema, parseBackup, readJson, uid, type Dataset, type Lesson } from '../src/model'
import quick from '../examples/quick-curiosity.json'
import deep from '../examples/deep-curiosity.json'
import batch from '../examples/batch.json'
import exampleBackup from '../examples/full-backup.json'

const fixed = '2026-12-09T12:00:00.000Z'
const sample = lessonSchema.parse(quick)
const makeDb = () => openLibrary(`test-${uid()}`)
const report = (added: number, invalid = 0): Dataset['imports'][number] => ({ id: uid(), at: fixed, added, updated: 0, skipped: 0, invalid, issues: [] })

describe('lesson schema and import', () => {
  it('validates the four examples and supports minimal lessons and code fences', () => {
    expect(lessonSchema.parse(deep).type).toBe('deep')
    expect(parseBackup(exampleBackup).data.lessons).toHaveLength(2)
    const minimal = { id: 'minimum', title: 'Minimum', schemaVersion: 1, type: 'quick', category: 'History', contentMarkdown: 'Original\n\n<style>safe as text</style>' }
    expect(lessonSchema.parse(minimal).contentMarkdown).toBe(minimal.contentMarkdown)
    expect(readJson('```json\n' + JSON.stringify(minimal) + '\n```')).toEqual(minimal)
    expect(() => readJson('broken{')).toThrow()
    expect(() => lessonSchema.parse({ ...quick, schemaVersion: 2 })).toThrow()
    expect(() => lessonSchema.parse({ ...quick, sources: [{ title: 'bad', url: 'javascript:alert(1)' }] })).toThrow()
    expect(() => lessonSchema.parse({ ...quick, quizQuestions: [{ ...quick.quizQuestions[0], correctAnswer: 'Unlisted' }] })).toThrow()
  })

  it('imports one lesson and a mixed batch without losing invalid entry details', async () => {
    const db = await makeDb()
    const single = previewImport(JSON.stringify(quick), [])
    await applyImport(planImport(single, {}).changes, report(1), db)
    const rows = previewImport(JSON.stringify({ ...batch, lessons: [quick, deep, { title: 'Broken' }] }), await db.getAll('catalog'))
    expect(rows.map(row => row.status)).toEqual(['exact', 'new', 'invalid'])
    expect(rows[2].issue).toContain('contentMarkdown')
    await applyImport(planImport(rows, {}).changes, report(1, 1), db)
    expect(await db.count('lessons')).toBe(2)
    expect((await db.get('lessons', quick.id))?.contentMarkdown).toBe(quick.contentMarkdown)
    expect(await db.count('snapshots')).toBe(2)
    db.close()
  })

  it('detects IDs, title normalization, content, topic overlap and duplicates within batches', () => {
    const catalog = [toEntry(sample)]
    const match = (patch: Partial<Lesson>) => previewImport(JSON.stringify({ ...sample, ...patch }), catalog)[0]
    expect(match({ id: 'other-id', title: 'Other title' }).status).toBe('possible')
    expect(match({ id: 'other-id', title: quick.title.toUpperCase(), contentMarkdown: 'Different content.' }).status).toBe('possible')
    expect(match({ title: 'Entirely different title', contentMarkdown: 'Different content.' }).match?.id).toBe(sample.id)
    expect(match({ flashcards: [{ ...sample.flashcards[0], answer: 'Changed' }] }).status).toBe('possible')
    expect(match({ id: 'other-id', title: 'Why do most coasts have two high tides today?', contentMarkdown: 'Different content.' }).status).toBe('possible')
    expect(previewImport(JSON.stringify([quick, quick]), []).map(row => row.status)).toEqual(['new', 'exact'])
  })

  it('rolls back both lessons and history if an import fails mid-transaction', async () => {
    const db = await makeDb()
    await expect(applyImport([{ lesson: sample }, { lesson: sample }], report(2), db)).rejects.toThrow('matching lesson')
    expect(await db.count('lessons')).toBe(0)
    expect(await db.count('catalog')).toBe(0)
    expect(await db.count('snapshots')).toBe(0)
    expect(await db.count('imports')).toBe(0)
    db.close()
  })
})

describe('local learning records', () => {
  it('persists bookmarks, notes, progress and review history across edits and reconnection', async () => {
    const name = `test-${uid()}`
    let db = await openLibrary(name)
    await saveLesson(sample, undefined, db)
    await changeReading(sample.id, { bookmark: true, position: .42, notes: 'Private' }, 'reading', 12, db)
    await changeReading(sample.id, { read: true }, 'complete', 0, db)
    await changeReading(sample.id, { read: true }, 'complete', 0, db)
    const original = await addReview(sample, sample.flashcards[0], 'Good', db)
    const edited = { ...sample, title: 'Edited tides', flashcards: [{ ...sample.flashcards[0], answer: 'Edited answer' }, sample.flashcards[1]] }
    await saveLesson(edited, undefined, db)
    db.close()
    db = await openLibrary(name)
    expect(await db.get('lessons', sample.id)).toMatchObject({ title: 'Edited tides', contentVersion: 2 })
    expect(await db.get('reading', sample.id)).toMatchObject({ bookmark: true, position: .42, notes: 'Private', seconds: 12, read: true })
    expect(await db.count('activity')).toBe(2)
    expect(await db.count('reviews')).toBe(1)
    expect(original.next.signature).not.toBe(cardSignature(edited.flashcards[0]))
    const next = await addReview(edited, edited.flashcards[0], 'Easy', db)
    expect(next.next.count).toBe(1)
    expect(await db.count('reviews')).toBe(2)
    db.close()
  })

  it('schedules deterministically, scores quizzes, and respects daily timezone boundaries', () => {
    const event = { id: 'review', at: fixed, lessonId: sample.id, cardId: 'x', signature: 'old', rating: 'Again' } as const
    const again = reschedule(event)
    const good = reschedule({ ...event, rating: 'Good' }, again)
    expect(again.due).toBe('2026-12-09T12:10:00.000Z')
    expect(good.due).toBe('2026-12-10T12:00:00.000Z')
    expect(good.count).toBe(2)
    expect(reschedule({ ...event, rating: 'Easy' }).interval).toBe(4)
    const question = sample.quizQuestions[0]
    expect(scoreQuestion(sample, question, 'False', fixed).correct).toBe(true)
    expect(scoreQuestion(sample, question, 'True', fixed).correct).toBe(false)
    expect(() => scoreQuestion(sample, question, 'Maybe', fixed)).toThrow()
    expect(dayKey('2026-12-09T16:05:00.000Z', 'Asia/Manila')).toBe('2026-12-10')
    expect(streaks(new Set(['2026-12-08', '2026-12-09']), '2026-12-10')).toEqual({ current: 2, longest: 2 })
  })
})

describe('backup and recovery', () => {
  it('round-trips every record including incomplete drafts, and merges repeatedly without duplication', async () => {
    const original = await makeDb()
    await saveLesson(sample, undefined, original)
    await changeReading(sample.id, { bookmark: true, position: .88, notes: 'Private' }, 'reading', 31, original)
    await addReview(sample, sample.flashcards[0], 'Hard', original)
    await original.put('attempts', scoreQuestion(sample, sample.quizQuestions[0], 'False', fixed))
    await original.put('drafts', { id: 'draft', updatedAt: fixed, lesson: { id: 'draft', title: '', contentMarkdown: '', sources: [{ title: '', url: 'unfinished' }] } })
    await original.put('categories', { id: 'Physics', parent: 'Science' })
    await original.put('preferences', { ...DEFAULTS, id: 'settings', theme: 'dark' })
    await original.put('backups', { id: 'sample-backup', at: fixed, lessons: 1, cards: 2, bytes: 1200 })
    await original.put('imports', report(1))
    const exported = await fullBackup(original)
    const incoming = parseBackup(JSON.parse(JSON.stringify(exported)))
    const target = await makeDb()
    await restore(incoming, 'replace', {}, undefined, target)
    expect((await fullBackup(target)).data).toEqual(exported.data)
    await restore(incoming, 'merge', {}, [], target)
    await restore(incoming, 'merge', {}, [], target)
    expect((await fullBackup(target)).data).toEqual(exported.data)
    expect(await target.count('snapshots')).toBe(3)
    original.close(); target.close()
  })

  it('requires conflict choices and retains original data after unsuccessful restoration', async () => {
    const target = await makeDb()
    await restore(parseBackup(exampleBackup), 'replace', {}, undefined, target)
    const before = (await fullBackup(target)).data
    const corrupted = structuredClone(exampleBackup)
    corrupted.data.reading[0].id = 'missing'
    expect(() => parseBackup(corrupted)).toThrow('missing lesson')
    await expect(restore(corrupted as never, 'replace', {}, undefined, target)).rejects.toThrow()
    const incoming = parseBackup(exampleBackup)
    incoming.data.reading[0].notes = 'Incoming notes'
    const conflicts = mergeConflicts(before, incoming.data)
    expect(conflicts).toHaveLength(1)
    await expect(restore(incoming, 'merge', {}, conflicts, target)).rejects.toThrow('conflicts')
    expect((await fullBackup(target)).data).toEqual(before)
    await restore(incoming, 'merge', { [conflicts[0].key]: 'current' }, conflicts, target)
    expect((await target.get('reading', sample.id))?.notes).toBe(before.reading[0].notes)
    await restore(incoming, 'merge', { [conflicts[0].key]: 'incoming' }, conflicts, target)
    expect((await target.get('reading', sample.id))?.notes).toBe('Incoming notes')
    target.close()
  })

  it('migrates version 1 stores and makes a prior-data snapshot', async () => {
    const name = `test-${uid()}`
    const old = await openDB(name, 1, { upgrade(database) {
      for (const store of [...STORES, 'snapshots']) database.createObjectStore(store, { keyPath: 'id' })
    } })
    await old.put('lessons', sample)
    old.close()
    const migrated = await openLibrary(name)
    expect(await migrated.get('lessons', sample.id)).toEqual(sample)
    expect((await migrated.get('catalog', sample.id))?.title).toBe(sample.title)
    expect((await migrated.getAll('snapshots'))[0].backup.data.lessons).toHaveLength(1)
    migrated.close()
  })

  it('indexes 10,000 synthetic lessons without seeding the real library', async () => {
    const target = await makeDb()
    const synthetic = Array.from({ length: 10_000 }, (_, index) => ({
      ...sample, id: `synthetic-${index}`, title: `Synthetic ${index}`, contentMarkdown: `Temporary unique benchmark text ${index}`,
    }))
    await applyImport(synthetic.map(lesson => ({ lesson })), report(synthetic.length), target)
    expect(await target.count('catalog')).toBe(10_000)
    expect((await target.get('search', 'synthetic-9999'))?.text).toContain('benchmark text 9999')
    target.close()
  }, 30_000)
})

describe('smart bulk updates', () => {
  const existing = Array.from({ length: 47 }, (_, index) => ({
    ...sample, id: `bulk-${index}`, title: `Topic-${index}`, contentMarkdown: `Entry-${index}.`,
  }))
  const updates = existing.map(({ id, title, contentMarkdown, type, category }) => ({
    id, title, contentMarkdown, type, category, schemaVersion: 1,
    flashcards: Array.from({ length: 2 }, (_, index) => ({ id: `addition-${index}`, question: `Question ${index}?`, answer: 'An answer.' })),
  }))
  const match = (value: unknown, originals: Lesson[]) => reviewImport(
    previewImport(JSON.stringify(value), originals.map(toEntry)),
    new Map(originals.map(lesson => [lesson.id, lesson])),
  )

  it('applies 94 card additions to 47 lessons and reimport is a no-op', async () => {
    const db = await makeDb()
    await applyImport(existing.map(lesson => ({ lesson })), report(47), db)
    const first = existing[0]
    await changeReading(first.id, { bookmark: true, position: .61, notes: 'Retained note', read: true }, 'complete', 45, db)
    await addReview(first, first.flashcards[0], 'Good', db)
    await db.put('attempts', scoreQuestion(first, first.quizQuestions[0], 'False', fixed))
    await db.put('preferences', { ...DEFAULTS, id: 'settings', theme: 'dark' })
    const before = (await fullBackup(db)).data
    const rows = match(updates, before.lessons)
    const plan = planImport(rows, bulkSelections(rows, 'auto'))
    expect(plan.summary).toMatchObject({ updated: 47, added: 0, cards: 94, questions: 0, conflicts: 0, separate: 0 })
    await applyImport(plan.changes, { ...report(0), updated: 47 }, db)
    const after = (await fullBackup(db)).data
    for (const key of ['reading', 'activity', 'schedules', 'reviews', 'attempts', 'preferences'] as const) expect(after[key]).toEqual(before[key])
    expect(after.lessons).toHaveLength(47)
    expect(after.schedules).toHaveLength(1)
    for (const lesson of after.lessons) {
      expect(lesson.flashcards).toHaveLength(4)
      expect(lesson.quizQuestions).toEqual(sample.quizQuestions)
      expect(lesson.summary).toBe(sample.summary)
      expect(lesson.tags).toEqual(sample.tags)
    }
    const snapshot = (await db.getAll('snapshots')).find(item => item.reason === 'Before bulk lesson update')
    expect(snapshot?.backup.data).toEqual(before)
    const repeated = match(updates, after.lessons)
    expect(planImport(repeated, bulkSelections(repeated, 'reset')).summary).toMatchObject({ exact: 47, added: 0, updated: 0, cards: 0 })
    db.close()
  })

  it('selects safe additions through mixed imports and lets individual choices override bulk actions', () => {
    const rows = match([updates[0], deep, { title: 'Missing fields' }], [existing[0]])
    expect(rows.map(row => row.status)).toEqual(['safe', 'new', 'invalid'])
    expect(planImport(rows, bulkSelections(rows, 'update')).summary).toMatchObject({ updated: 1, added: 1, invalid: 1, cards: 6, questions: 1 })
    const skipped = bulkSelections(rows, 'skip')
    expect(planImport(rows, skipped).summary).toMatchObject({ updated: 0, skipped: 1, added: 1 })
    expect(planImport(rows, bulkSelections(rows, 'reset', skipped)).summary.updated).toBe(1)
    expect(planImport(rows, { ...bulkSelections(rows, 'auto', skipped), 0: 'skip' }).summary.updated).toBe(0)
  })

  it('surfaces body, flashcard and quiz conflicts and keeps replacements out of bulk selection', () => {
    const original = existing[0]
    const revised = {
      ...updates[0], contentMarkdown: 'Changed body.',
      flashcards: [{ ...original.flashcards[0], answer: 'Changed answer' }, ...updates[0].flashcards],
      quizQuestions: [{ ...original.quizQuestions[0], correctAnswer: 'True' }, { ...original.quizQuestions[0], id: 'added-question' }],
    }
    const rows = match(revised, [original])
    expect(rows[0]).toMatchObject({ status: 'possible', update: { bodyChanged: true } })
    expect(rows[0].update?.differences.filter(difference => difference.conflict)).toHaveLength(2)
    expect(planImport(rows, bulkSelections(rows, 'auto')).changes).toEqual([])
    const additions = planImport(rows, bulkSelections(rows, 'update')).changes[0]
    expect(additions.lesson.contentMarkdown).toBe(original.contentMarkdown)
    expect(additions.lesson.flashcards[0]).toEqual(original.flashcards[0])
    expect(additions.lesson.quizQuestions[0]).toEqual(original.quizQuestions[0])
    expect(additions.lesson.quizQuestions).toHaveLength(2)
    const approved = planImport(rows, { 0: 'update' }).changes[0]
    expect(approved.lesson.contentMarkdown).toBe('Changed body.')
    expect(approved.lesson.flashcards[0].answer).toBe('Changed answer')
    expect(approved.lesson.flashcards[1]).toEqual(original.flashcards[1])
    const fuzzy = match({ ...revised, id: 'different-id' }, [original])
    expect(fuzzy[0].status).toBe('possible')
    expect(planImport(fuzzy, bulkSelections(fuzzy, 'update')).changes).toHaveLength(0)
  })

  it('adds metadata without dropping existing values and rejects conflicting repeated IDs', () => {
    const original = { ...existing[0], subtitle: undefined }
    const incoming = { ...updates[0], tags: ['new topic'], subtitle: 'New subtitle' }
    const rows = match(incoming, [original])
    const selected = planImport(rows, bulkSelections(rows, 'auto')).changes[0]
    expect(selected.lesson.tags).toEqual([...original.tags, 'new topic'])
    expect(selected.lesson.subtitle).toBe('New subtitle')
    expect(selected.lesson.summary).toBe(original.summary)
    const repeated = match([incoming, { ...incoming, contentMarkdown: 'Another version' }], [original])
    expect(repeated.map(row => row.status)).toEqual(['invalid', 'invalid'])
    expect(planImport(repeated, bulkSelections(repeated, 'update')).changes).toEqual([])
  })

  it('rolls back a bulk update and snapshot when a preview becomes stale', async () => {
    const db = await makeDb()
    await applyImport(existing.slice(0, 2).map(lesson => ({ lesson })), report(2), db)
    const rows = match(updates.slice(0, 2), await db.getAll('lessons'))
    const plan = planImport(rows, bulkSelections(rows, 'auto'))
    await saveLesson({ ...existing[1], contentMarkdown: 'Edited in another tab.' }, undefined, db)
    const before = await fullBackup(db)
    await expect(applyImport(plan.changes, { ...report(0), updated: 2 }, db)).rejects.toThrow('changed after preview')
    expect((await fullBackup(db)).data).toEqual(before.data)
    expect(await db.count('snapshots')).toBe(1)
    db.close()
  })
})

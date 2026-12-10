import { openDB, type DBSchema, type IDBPDatabase, type IDBPTransaction } from 'idb'
import {
  type Backup, type Dataset, type Lesson, type Reading, type StoreName, type RecordOf, type Schedule, type Rating,
  STORES, VERSION, normalize, readingMinutes, fingerprint, now, uid, emptyReading, parseBackup, pairId, cardSignature, lessonSignature, questionSignature,
  DEFAULTS, preferenceSchema, type Preferences, type Question,
} from './model'
import { reschedule, scoreQuestion } from './learning'

export type Entry = Pick<Lesson, 'id' | 'title' | 'summary' | 'category' | 'subcategory' | 'type' | 'tags' | 'difficulty' | 'createdAt' | 'updatedAt'> & {
  minutes: number; titleKey: string; fingerprint: string; signature: string; words: string[]; cards: number; questions: number; cardKeys: { id: string; signature: string }[]
}
interface Database extends DBSchema {
  lessons: { key: string; value: Lesson }
  reading: { key: string; value: Dataset['reading'][number] }
  activity: { key: string; value: Dataset['activity'][number]; indexes: { at: string } }
  schedules: { key: string; value: Schedule; indexes: { due: string } }
  reviews: { key: string; value: Dataset['reviews'][number]; indexes: { at: string } }
  attempts: { key: string; value: Dataset['attempts'][number]; indexes: { at: string } }
  drafts: { key: string; value: Dataset['drafts'][number] }
  categories: { key: string; value: Dataset['categories'][number] }
  preferences: { key: string; value: Dataset['preferences'][number] }
  backups: { key: string; value: Dataset['backups'][number] }
  imports: { key: string; value: Dataset['imports'][number] }
  catalog: { key: string; value: Entry; indexes: { category: string } }
  search: { key: string; value: { id: string; text: string } }
  snapshots: { key: string; value: { id: string; at: string; reason: string; backup: Backup } }
}
type DatabaseConnection = IDBPDatabase<Database>
type LocalStore = StoreName | 'catalog' | 'search' | 'snapshots'
type Write = IDBPTransaction<Database, LocalStore[], 'readwrite'>
export const DB_NAME = 'curiosity-academy'
export const DB_VERSION = 2

export function openLibrary(name = DB_NAME) {
  return openDB<Database>(name, DB_VERSION, {
    upgrade(db, oldVersion, _newVersion, tx) {
      if (oldVersion === 0) {
        for (const store of STORES) db.createObjectStore(store, { keyPath: 'id' })
        db.createObjectStore('snapshots', { keyPath: 'id' })
      }
      if (oldVersion < 2) {
        if (oldVersion > 0) {
          void readDataset(tx).then(data => tx.objectStore('snapshots').put({ id: uid(), at: now(), reason: 'Database migration', backup: wrap(data) })).catch(() => tx.abort())
        }
        const catalog = db.createObjectStore('catalog', { keyPath: 'id' })
        catalog.createIndex('category', 'category')
        const search = db.createObjectStore('search', { keyPath: 'id' })
        tx.objectStore('activity').createIndex('at', 'at')
        tx.objectStore('reviews').createIndex('at', 'at')
        tx.objectStore('attempts').createIndex('at', 'at')
        tx.objectStore('schedules').createIndex('due', 'due')
        if (oldVersion > 0) {
          void (async () => {
            for (let cursor = await tx.objectStore('lessons').openCursor(); cursor; cursor = await cursor.continue()) {
              await catalog.put(toEntry(cursor.value))
              await search.put(toSearch(cursor.value))
            }
          })().catch(() => tx.abort())
        }
      }
    },
  })
}

let connection: ReturnType<typeof openLibrary> | undefined
export const db = () => connection ??= openLibrary()
const listeners = new Set<(keys?: StoreName[]) => void>()
const channel = typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('curiosity-academy-data') : undefined
if (channel) channel.onmessage = event => listeners.forEach(listener => listener(event.data as StoreName[] | undefined))
export const subscribe = (listener: (keys?: StoreName[]) => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
const changed = (keys?: StoreName[]) => { listeners.forEach(listener => listener(keys)); channel?.postMessage(keys) }

export function toEntry(lesson: Lesson): Entry {
  const { id, title, summary, category, subcategory, type, tags, difficulty, createdAt, updatedAt } = lesson
  return {
    id, title, summary: summary.slice(0, 350), category, subcategory, type, tags, difficulty, createdAt, updatedAt,
    minutes: readingMinutes(lesson), titleKey: normalize(title), fingerprint: fingerprint(lesson.contentMarkdown), signature: lessonSignature(lesson),
    words: [...new Set(normalize(lesson.contentMarkdown.slice(0, 6000)).split(' ').filter(word => word.length > 3))].slice(0, 65),
    cards: lesson.flashcards.length, questions: lesson.quizQuestions.length,
    cardKeys: lesson.flashcards.map(card => ({ id: pairId(id, card.id), signature: fingerprint(cardSignature(card)) })),
  }
}
const toSearch = (lesson: Lesson) => ({ id: lesson.id, text: normalize([lesson.title, lesson.summary, lesson.category, lesson.tags.join(' '), lesson.contentMarkdown].join(' ')) })

async function putLesson(tx: Write, lesson: Lesson) {
  await Promise.all([tx.objectStore('lessons').put(lesson), tx.objectStore('catalog').put(toEntry(lesson)), tx.objectStore('search').put(toSearch(lesson))])
}
const READ_STORES = [...STORES]
const WRITE_STORES: LocalStore[] = [...STORES, 'catalog', 'search', 'snapshots']

async function readDataset(tx: { objectStore: (store: StoreName) => { getAll: () => Promise<unknown[]> } }): Promise<Dataset> {
  return Object.fromEntries(await Promise.all(READ_STORES.map(async key => [key, await tx.objectStore(key).getAll()]))) as Dataset
}
const wrap = (data: Dataset): Backup => ({ format: 'curiosity-academy-backup', schemaVersion: 1, appVersion: VERSION, exportedAt: now(), data })
export async function fullBackup(connection?: DatabaseConnection) {
  return wrap(await readDataset((connection ?? await db()).transaction(READ_STORES)))
}

async function snapshot(tx: Write, reason: string, existing?: Dataset) {
  const store = tx.objectStore('snapshots')
  const items = (await store.getAll()).sort((a, b) => a.at.localeCompare(b.at))
  const at = now()
  await store.put({ id: uid(), at, reason, backup: wrap(existing ?? await readDataset(tx)) })
  await Promise.all(items.slice(0, Math.max(0, items.length - 2)).map(item => store.delete(item.id)))
}

async function atomic<T>(operation: (tx: Write) => Promise<T>, connection?: DatabaseConnection): Promise<T> {
  const tx = (connection ?? await db()).transaction(WRITE_STORES, 'readwrite')
  void tx.done.catch(() => undefined)
  try {
    const result = await operation(tx)
    await tx.done
    changed()
    return result
  } catch (error) {
    try { tx.abort() } catch { /* Already closed */ }
    await tx.done.catch(() => undefined)
    throw error
  }
}

export async function records<K extends StoreName>(key: K) {
  return (await db()).getAll(key) as Promise<Dataset[K]>
}
export async function saveRecord<K extends Exclude<StoreName, 'lessons'>>(key: K, value: RecordOf<K>) {
  await (await db()).put(key, value)
  changed([key])
}
export async function removeDraft(id: string) { await (await db()).delete('drafts', id); changed(['drafts']) }
export async function getLesson(id: string) { return (await db()).get('lessons', id) }
export async function getLessons(ids: string[]) {
  const tx = (await db()).transaction('lessons')
  const lessons = await Promise.all([...new Set(ids)].map(id => tx.store.get(id)))
  await tx.done
  return new Map(lessons.flatMap(lesson => lesson ? [[lesson.id, lesson] as const] : []))
}
export async function getCatalog() { return (await db()).getAll('catalog') }

export async function searchIds(query: string) {
  const terms = normalize(query).split(' ').filter(Boolean)
  if (!terms.length) return undefined
  const result = new Set<string>()
  const tx = (await db()).transaction('search')
  let lowerBound: IDBKeyRange | undefined
  for (;;) {
    const batch = await tx.store.getAll(lowerBound, 128)
    for (const { id, text } of batch) if (terms.every(term => text.includes(term))) result.add(id)
    if (batch.length < 128) break
    lowerBound = IDBKeyRange.lowerBound(batch[batch.length - 1].id, true)
  }
  await tx.done
  return result
}

export async function dateRecords<K extends 'activity' | 'reviews' | 'attempts'>(key: K, since?: string) {
  return (await db()).getAllFromIndex(key, 'at', since ? IDBKeyRange.lowerBound(since) : undefined) as Promise<Dataset[K]>
}

export async function changeReading(id: string, patch: Partial<Omit<Reading, 'id'>>, activity?: 'view' | 'complete' | 'reading', seconds = 0, connection?: DatabaseConnection) {
  const tx = (connection ?? await db()).transaction(['lessons', 'reading', 'activity'], 'readwrite')
  if (!await tx.objectStore('lessons').getKey(id)) { await tx.done; return }
  const store = tx.objectStore('reading')
  const previous = await store.get(id) ?? emptyReading(id)
  const at = now()
  await store.put({ ...previous, ...patch, id, updatedAt: at, seconds: previous.seconds + seconds })
  if (activity && (activity !== 'complete' || !previous.read)) await tx.objectStore('activity').put({ id: uid(), lessonId: id, type: activity, at, ...(seconds ? { seconds } : {}) })
  await tx.done
  changed(activity ? ['reading', 'activity'] : ['reading'])
}

export async function saveLesson(lesson: Lesson, draftId?: string, connection?: DatabaseConnection) {
  await atomic(async tx => {
    const original = await tx.objectStore('lessons').get(lesson.id)
    const at = now()
    await putLesson(tx, { ...lesson, createdAt: original?.createdAt ?? lesson.createdAt ?? at, updatedAt: at, contentVersion: original ? original.contentVersion + 1 : lesson.contentVersion })
    if (draftId) await tx.objectStore('drafts').delete(draftId)
  }, connection)
}
export async function deleteLesson(id: string) {
  await atomic(async tx => {
    await snapshot(tx, 'Lesson deleted')
    await Promise.all([
      tx.objectStore('lessons').delete(id), tx.objectStore('reading').delete(id),
      tx.objectStore('catalog').delete(id), tx.objectStore('search').delete(id),
    ])
    const store = tx.objectStore('schedules')
    for (let cursor = await store.openCursor(); cursor; cursor = await cursor.continue()) if (cursor.value.lessonId === id) await cursor.delete()
  })
}
export type ImportChange = { lesson: Lesson; target?: string; expected?: string; separate?: boolean }
export async function applyImport(changes: ImportChange[], report: Dataset['imports'][number], connection?: DatabaseConnection) {
  await atomic(async tx => {
    if (changes.length) await snapshot(tx, changes.some(change => change.target) ? 'Before bulk lesson update' : 'Lesson import')
    const catalog = await tx.objectStore('catalog').getAll()
    const ids = new Set(catalog.map(entry => entry.id))
    const titles = new Set(catalog.map(entry => entry.titleKey))
    const fingerprints = new Set(catalog.map(entry => entry.fingerprint))
    const updatedTargets = new Set<string>()
    for (const { lesson, target, expected, separate } of changes) {
      if (target && updatedTargets.has(target)) throw new Error('More than one entry targets the same lesson.')
      if (target) updatedTargets.add(target)
      const original = target ? await tx.objectStore('lessons').get(target) : undefined
      if (target && (!original || JSON.stringify(original) !== expected)) throw new Error('A lesson changed after preview. Review the import again.')
      if (!target && (ids.has(lesson.id) || (!separate && (titles.has(normalize(lesson.title)) || fingerprints.has(fingerprint(lesson.contentMarkdown)))))) {
        throw new Error('A matching lesson was added after preview. Review the import again.')
      }
      const at = now()
      const next = { ...lesson, id: target ?? lesson.id, createdAt: original?.createdAt ?? lesson.createdAt ?? at, updatedAt: at, contentVersion: original ? Math.max(original.contentVersion + 1, lesson.contentVersion) : lesson.contentVersion }
      await putLesson(tx, next)
      ids.add(next.id)
      titles.add(normalize(next.title))
      fingerprints.add(fingerprint(next.contentMarkdown))
    }
    await tx.objectStore('imports').put(report)
  }, connection)
}
export async function addReview(lesson: Lesson, card: Lesson['flashcards'][number], rating: Rating, connection?: DatabaseConnection) {
  const tx = (connection ?? await db()).transaction(['lessons', 'reviews', 'schedules'], 'readwrite')
  const live = (await tx.objectStore('lessons').get(lesson.id))?.flashcards.find(value => value.id === card.id)
  if (!live || cardSignature(live) !== cardSignature(card)) { await tx.done; throw new Error('This flashcard changed. Start a new review session.') }
  const schedules = tx.objectStore('schedules')
  const id = pairId(lesson.id, card.id)
  const previous = await schedules.get(id)
  const signature = cardSignature(card)
  const at = now()
  const review = { id: uid(), at, lessonId: lesson.id, cardId: card.id, signature, rating }
  const next = reschedule(review, previous?.signature === signature ? previous : undefined)
  await schedules.put(next)
  await tx.objectStore('reviews').put(review)
  await tx.done
  changed(['reviews', 'schedules'])
  return { reviewId: review.id, id, previous, next }
}
export async function saveQuizAnswer(lesson: Lesson, question: Question, selected: string) {
  const tx = (await db()).transaction(['lessons', 'attempts'], 'readwrite')
  const live = await tx.objectStore('lessons').get(lesson.id)
  const current = live?.quizQuestions.find(item => item.id === question.id)
  if (!live || !current || questionSignature(current) !== questionSignature(question) || !current.options.includes(selected)) {
    await tx.done
    throw new Error('This question changed. Start a new quiz session.')
  }
  const attempt = scoreQuestion(live, current, selected)
  await tx.objectStore('attempts').put(attempt)
  await tx.done
  changed(['attempts'])
  return attempt
}
export async function updatePreferences(patch: Partial<Preferences>) {
  const tx = (await db()).transaction('preferences', 'readwrite')
  const previous = await tx.store.get('settings')
  const next = preferenceSchema.parse({ ...DEFAULTS, ...previous, ...patch })
  await tx.store.put({ ...next, id: 'settings' })
  await tx.done
  changed(['preferences'])
}

export async function undoReview(review: Awaited<ReturnType<typeof addReview>>) {
  const tx = (await db()).transaction(['reviews', 'schedules'], 'readwrite')
  const schedules = tx.objectStore('schedules')
  const current = await schedules.get(review.id)
  if (JSON.stringify(current) !== JSON.stringify(review.next)) { await tx.done; throw new Error('This flashcard was reviewed again elsewhere.') }
  if (review.previous) await schedules.put(review.previous)
  else await schedules.delete(review.id)
  await tx.objectStore('reviews').delete(review.reviewId)
  await tx.done
  changed(['reviews', 'schedules'])
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical)
  if (value && typeof value === 'object') return Object.fromEntries(
    Object.entries(value).sort(([first], [second]) => first.localeCompare(second)).map(([key, item]) => [key, canonical(item)]),
  )
  return value
}
const sameRecord = (a: unknown, b: unknown) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b))
export type Conflict = { key: string; store: StoreName; id: string; current: RecordOf<StoreName>; incoming: RecordOf<StoreName> }
export function mergeConflicts(existing: Dataset, incoming: Dataset): Conflict[] {
  return STORES.flatMap(store => {
    const index = new Map(existing[store].map(row => [row.id, row]))
    return incoming[store].flatMap(row => {
      const current = index.get(row.id)
      return current && !sameRecord(current, row) ? [{ key: JSON.stringify([store, row.id]), store, id: row.id, current, incoming: row }] : []
    })
  })
}
export async function restore(backup: Backup, mode: 'merge' | 'replace', choices: Record<string, 'current' | 'incoming'> = {}, expected?: Conflict[], connection?: DatabaseConnection) {
  const verified = parseBackup(backup)
  return atomic(async tx => {
    const current = await readDataset(tx)
    const conflicts = mode === 'merge' ? mergeConflicts(current, verified.data) : []
    if (conflicts.some(conflict => !choices[conflict.key]) || (expected && !sameRecord(conflicts, expected))) throw new Error('The data changed or conflicts need resolution. Preview the backup again.')
    await snapshot(tx, 'Before backup restoration', current)
    if (mode === 'replace') {
      await Promise.all([...STORES, 'catalog', 'search'].map(key => tx.objectStore(key as StoreName | 'catalog' | 'search').clear()))
    }
    for (const key of STORES) {
      const existing = new Map(current[key].map(row => [row.id, row]))
      for (const row of verified.data[key]) {
        if (mode === 'merge' && existing.has(row.id) && choices[JSON.stringify([key, row.id])] !== 'incoming') continue
        if (key === 'lessons') await putLesson(tx, row as Lesson)
        else await tx.objectStore(key).put(row)
      }
    }
    parseBackup(wrap(await readDataset(tx)))
  }, connection)
}
export async function snapshots() {
  return (await (await db()).getAll('snapshots')).sort((a, b) => b.at.localeCompare(a.at))
}
export async function reset() {
  await atomic(async tx => {
    await snapshot(tx, 'Before application reset')
    await Promise.all([...STORES, 'catalog', 'search'].map(key => tx.objectStore(key as StoreName | 'catalog' | 'search').clear()))
  })
}

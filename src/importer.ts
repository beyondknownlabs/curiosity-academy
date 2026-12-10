import { type Entry, type ImportChange, toEntry } from './database'
import { lessonSchema, type Lesson, readJson } from './model'

export type ImportRow = {
  index: number; label: string; status: 'new' | 'exact' | 'possible' | 'invalid';
  lesson?: Lesson; match?: Entry; batchMatch?: boolean; issue?: string; fields?: Set<string>
}
const ratio = (first: string[], second: string[]) => {
  const a = new Set(first.filter(Boolean))
  const b = new Set(second.filter(Boolean))
  const shared = [...a].filter(word => b.has(word)).length
  return shared / Math.max(1, a.size + b.size - shared)
}

export function previewImport(text: string, catalog: Entry[]): ImportRow[] {
  const value = readJson(text)
  const wrapper = value && typeof value === 'object' && 'format' in value ? value : undefined
  if (wrapper && (wrapper.format !== 'curiosity-academy-batch' || !('schemaVersion' in wrapper) || wrapper.schemaVersion !== 1 || !('lessons' in wrapper) || !Array.isArray(wrapper.lessons))) {
    throw new Error('Use a version 1 lesson batch. Full backups are restored in the Backup Centre.')
  }
  const source: unknown[] = wrapper && 'lessons' in wrapper ? wrapper.lessons as unknown[] : Array.isArray(value) ? value : [value]
  if (!source.length) throw new Error('This file contains no curiosities.')
  const byId = new Map<string, Entry>()
  const byTitle = new Map<string, Entry>()
  const byContent = new Map<string, Entry>()
  const byKeyword = new Map<string, Entry[]>()
  const permanentIds = new Set(catalog.map(entry => entry.id))
  const repeated = new Set<string>()
  const signatures = new Map<string, string>()
  const parsed = source.map(raw => {
    const result = lessonSchema.safeParse(raw)
    if (!result.success) return { raw, result }
    const entry = toEntry(result.data)
    const previous = signatures.get(entry.id)
    if (previous !== undefined && previous !== entry.signature) repeated.add(entry.id)
    signatures.set(entry.id, entry.signature)
    return { raw, result, entry }
  })
  const seen = new Set<string>()
  const keywords = (entry: Entry) => [...new Set([...entry.titleKey.split(' '), ...entry.tags.map(tag => tag.toLowerCase()), ...entry.words.slice(0, 20)].filter(word => word.length > 3))]
  const add = (entry: Entry) => {
    byId.set(entry.id, entry)
    byTitle.set(entry.titleKey, entry)
    byContent.set(entry.fingerprint, entry)
    for (const word of keywords(entry)) {
      const list = byKeyword.get(word) ?? []
      list.push(entry)
      byKeyword.set(word, list)
    }
  }
  catalog.forEach(add)
  return parsed.map(({ raw, result, entry }, index) => {
    const label = typeof raw === 'object' && raw && 'title' in raw && typeof raw.title === 'string' ? raw.title : `Entry ${index + 1}`
    if (!result.success) return { index, label, status: 'invalid', issue: result.error.issues.map(issue => `${issue.path.join('.') || 'Entry'}: ${issue.message}`).join(' · ') }
    if (!entry) throw new Error('A validated lesson could not be indexed.')
    if (repeated.has(entry.id)) return { index, label, status: 'invalid', issue: 'This ID has different versions in the batch. Keep one version per ID.' }
    if (seen.has(entry.id)) return { index, label, status: 'exact' }
    seen.add(entry.id)
    const lesson = result.data
    const sameId = byId.get(entry.id)
    const sameContent = byContent.get(entry.fingerprint)
    const sameTitle = byTitle.get(entry.titleKey)
    let match = sameId ?? sameContent ?? sameTitle
    if (!match) {
      const candidates = new Set(keywords(entry).flatMap(word => (byKeyword.get(word) ?? []).slice(0, 300)))
      let bestScore = 0
      for (const candidate of candidates) {
        const title = ratio(entry.titleKey.split(' '), candidate.titleKey.split(' '))
        const content = entry.words.length >= 4 && candidate.words.length >= 4 ? ratio(entry.words, candidate.words) : 0
        const tags = ratio(entry.tags, candidate.tags)
        const score = Math.max(title >= 0.67 ? title : 0, content >= 0.64 ? content : 0, title >= 0.35 && tags >= 0.5 ? (title + tags) / 2 : 0)
        if (score > bestScore) { bestScore = score; match = candidate }
      }
    }
    if (!match) add(entry)
    const exact = match?.signature === entry.signature
    return {
      index, label, lesson, match, fields: new Set(Object.keys(raw as object)), batchMatch: Boolean(match && !permanentIds.has(match.id)),
      status: exact ? 'exact' : match ? 'possible' : 'new',
    }
  })
}

export type ImportChoice = 'skip' | 'separate' | 'merge' | 'update'
export type Selections = Record<number, ImportChoice>
type Difference = { label: string; before: unknown; after: unknown; conflict: boolean }
type Update = {
  original: Lesson; merged: Lesson; reviewed: Lesson; differences: Difference[];
  additions: { cards: number; questions: number }; canMerge: boolean; bodyChanged: boolean
}
export type ReviewedRow = Omit<ImportRow, 'status'> & { status: ImportRow['status'] | 'safe'; update?: Update; comparison?: Lesson }

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const metadata = [
  ['title', 'Title'], ['subtitle', 'Subtitle'], ['type', 'Lesson type'], ['category', 'Category'],
  ['subcategory', 'Subcategory'], ['tags', 'Tags'], ['summary', 'Summary'], ['keyTakeaways', 'Key takeaways'],
  ['estimatedReadingMinutes', 'Reading time'], ['difficulty', 'Difficulty'], ['relatedTopics', 'Related topics'],
  ['relatedLessonIds', 'Related lessons'], ['sources', 'Sources'], ['originalPublicationDate', 'Original publication date'],
] as const

function prepareUpdate(original: Lesson, incoming: Lesson, fields: ReadonlySet<string>): Update {
  const merged = { ...original }
  const reviewed = { ...original }
  const differences: Difference[] = []
  const bodyChanged = original.contentMarkdown !== incoming.contentMarkdown
  if (bodyChanged) reviewed.contentMarkdown = incoming.contentMarkdown
  function applyMetadata<K extends typeof metadata[number][0]>(key: K, label: string) {
    if (!fields.has(key)) return
    const before = original[key]
    const value = incoming[key]
    if (Array.isArray(before) && Array.isArray(value)) {
      const seen = new Set<unknown>(before.map(item => JSON.stringify(item)))
      const after = [...before, ...value.filter(item => {
        const identity = JSON.stringify(item)
        if (seen.has(identity)) return false
        seen.add(identity)
        return true
      })] as Lesson[K]
      if (!same(before, after)) {
        merged[key] = reviewed[key] = after
        differences.push({ label, before, after, conflict: false })
      }
    } else if (!same(before, value)) {
      const conflict = before !== undefined && before !== ''
      if (!conflict) merged[key] = value
      reviewed[key] = value
      differences.push({ label, before, after: value, conflict })
    }
  }
  for (const [key, label] of metadata) applyMetadata(key, label)

  function mergeItems<T extends { id: string; question: string; explanation?: string }>(before: T[], after: T[], label: string) {
    const existing = new Map(before.map(item => [item.id, item]))
    const replacements = new Map<string, T>()
    const additions: T[] = []
    for (const incomingItem of after) {
      const item = existing.get(incomingItem.id)
      if (!item) {
        additions.push(incomingItem)
        differences.push({ label: `${label} · ${incomingItem.id}`, before: undefined, after: incomingItem, conflict: false })
        continue
      }
      // Missing explanation text in a study-only export preserves the existing explanation.
      const next = incomingItem.explanation ? incomingItem : { ...incomingItem, ...(item.explanation === undefined ? {} : { explanation: item.explanation }) }
      if (same(item, next)) continue
      const conflict = !same({ ...item, explanation: undefined }, { ...next, explanation: undefined }) || Boolean(item.explanation)
      if (!conflict) existing.set(item.id, next)
      replacements.set(item.id, next)
      differences.push({ label: `${label} · ${item.id}`, before: item, after: next, conflict })
    }
    return {
      merged: [...existing.values(), ...additions],
      reviewed: [...before.map(item => replacements.get(item.id) ?? item), ...additions],
      added: additions.length,
    }
  }
  const cards = mergeItems(original.flashcards, incoming.flashcards, 'Flashcard')
  const questions = mergeItems(original.quizQuestions, incoming.quizQuestions, 'Quiz question')
  merged.flashcards = cards.merged
  reviewed.flashcards = cards.reviewed
  merged.quizQuestions = questions.merged
  reviewed.quizQuestions = questions.reviewed
  merged.contentVersion = reviewed.contentVersion = Math.max(original.contentVersion, incoming.contentVersion)
  return {
    original, merged, reviewed, differences, bodyChanged,
    additions: { cards: cards.added, questions: questions.added },
    canMerge: differences.some(difference => !difference.conflict),
  }
}

export function reviewImport(rows: ImportRow[], originals: ReadonlyMap<string, Lesson>): ReviewedRow[] {
  const inBatch = new Map(rows.flatMap(row => row.lesson ? [[row.lesson.id, row.lesson] as const] : []))
  return rows.map(row => {
    if (!row.match || !row.lesson || !row.fields || row.status === 'exact') return row
    if (row.batchMatch) return { ...row, comparison: inBatch.get(row.match.id) }
    const original = originals.get(row.match.id)
    if (!original) throw new Error('A matched lesson changed after preview. Validate the import again.')
    const update = prepareUpdate(original, row.lesson, row.fields)
    if (!update.differences.length && !update.bodyChanged) {
      return original.id === row.lesson.id ? { ...row, status: 'exact' } : { ...row, comparison: original }
    }
    const conflict = update.bodyChanged || update.differences.some(difference => difference.conflict) || original.id !== row.lesson.id
    return { ...row, status: conflict ? 'possible' : 'safe', update }
  })
}

export function bulkSelections(rows: ReviewedRow[], action: 'auto' | 'update' | 'skip' | 'reset', previous: Selections = {}): Selections {
  const next = action === 'auto' ? { ...previous } : {}
  for (const row of rows) {
    if (row.status === 'safe') next[row.index] = action === 'skip' ? 'skip' : 'merge'
    else if (action === 'update' && row.update?.canMerge && row.lesson?.id === row.update.original.id) next[row.index] = 'merge'
    else if (action === 'skip' && row.status === 'possible') next[row.index] = 'skip'
  }
  return next
}

export function planImport(rows: ReviewedRow[], choices: Selections) {
  const changes: ImportChange[] = []
  const targets = new Set<string>()
  const summary = { added: 0, updated: 0, exact: 0, conflicts: 0, skipped: 0, invalid: 0, cards: 0, questions: 0, separate: 0 }
  let error = ''
  for (const row of rows) {
    if (row.status === 'invalid') { summary.invalid++; continue }
    if (row.status === 'exact') { summary.exact++; continue }
    if (row.status === 'possible') summary.conflicts++
    const choice = choices[row.index]
    let change: ImportChange | undefined
    if (row.lesson && (row.status === 'new' || (choice === 'separate' && row.match?.id !== row.lesson.id))) {
      change = { lesson: row.lesson, separate: choice === 'separate' }
      summary.added++
      if (change.separate) summary.separate++
      summary.cards += row.lesson.flashcards.length
      summary.questions += row.lesson.quizQuestions.length
    } else if (row.update && (choice === 'update' || (choice === 'merge' && row.update.canMerge))) {
      const { original, merged, reviewed, additions } = row.update
      change = { lesson: choice === 'merge' ? merged : reviewed, target: original.id, expected: JSON.stringify(original) }
      summary.updated++
      summary.cards += additions.cards
      summary.questions += additions.questions
    }
    if (!change) { summary.skipped++; continue }
    const id = change.target ?? change.lesson.id
    if (targets.has(id)) error = 'More than one entry is selected for the same lesson. Choose one update before confirming.'
    targets.add(id)
    changes.push(change)
  }
  return { changes, summary, error }
}

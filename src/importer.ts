import { type Entry, type ImportChange, toEntry } from './database'
import { lessonSchema, type Lesson, uid, readJson } from './model'

export type ImportRow = {
  index: number; label: string; status: 'new' | 'exact' | 'possible' | 'invalid';
  lesson?: Lesson; match?: Entry; batchMatch?: boolean; issue?: string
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
  return source.map((raw, index) => {
    const result = lessonSchema.safeParse(raw)
    const label = typeof raw === 'object' && raw && 'title' in raw && typeof raw.title === 'string' ? raw.title : `Entry ${index + 1}`
    if (!result.success) return { index, label, status: 'invalid', issue: result.error.issues.map(issue => `${issue.path.join('.') || 'Entry'}: ${issue.message}`).join(' · ') }
    const lesson = result.data
    const entry = toEntry(lesson)
    const sameId = byId.get(entry.id)
    const sameContent = byContent.get(entry.fingerprint)
    const sameTitle = byTitle.get(entry.titleKey)
    let match = sameId ?? sameContent ?? sameTitle
    if (!match) {
      const candidates = new Set(keywords(entry).flatMap(word => (byKeyword.get(word) ?? []).slice(0, 300)))
      let bestScore = 0
      for (const candidate of candidates) {
        const title = ratio(entry.titleKey.split(' '), candidate.titleKey.split(' '))
        const content = ratio(entry.words, candidate.words)
        const tags = ratio(entry.tags, candidate.tags)
        const score = Math.max(title >= 0.67 ? title : 0, content >= 0.64 ? content : 0, title >= 0.35 && tags >= 0.5 ? (title + tags) / 2 : 0)
        if (score > bestScore) { bestScore = score; match = candidate }
      }
    }
    if (!match) add(entry)
    const exact = match && (match.signature === entry.signature || (match.id !== entry.id && match.fingerprint === entry.fingerprint))
    return {
      index, label, lesson, match, batchMatch: Boolean(match && !permanentIds.has(match.id)),
      status: exact ? 'exact' : match ? 'possible' : 'new',
    }
  })
}

export type ImportChoice = 'skip' | 'separate' | 'update'
export function importChanges(rows: ImportRow[], choices: Record<number, ImportChoice>, originals: Record<number, Lesson>): ImportChange[] {
  return rows.flatMap(row => {
    const { lesson, match, index, status } = row
    if (!lesson || status === 'invalid' || status === 'exact') return []
    if (status === 'new') return [{ lesson }]
    if (choices[index] === 'separate') return [{ lesson: { ...lesson, id: match?.id === lesson.id ? uid() : lesson.id }, separate: true }]
    if (choices[index] === 'update' && match && originals[index]) return [{ lesson, target: match.id, expected: JSON.stringify(originals[index]) }]
    return []
  })
}

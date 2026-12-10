import { z } from 'zod'

export const VERSION = '1.1.0'
export const CATEGORIES = ['Science', 'History', 'Geography', 'Philosophy', 'Psychology', 'Astronomy', 'Biology', 'Technology', 'Language', 'Economics', 'Art and Culture', 'Nature', 'Inventions', 'Mathematics', 'Mysteries and Unsolved Questions', 'Society', 'Human Body', 'Literature']
export const DIFFICULTIES = ['beginner', 'intermediate', 'advanced'] as const
export const RATINGS = ['Again', 'Hard', 'Good', 'Easy'] as const

const required = z.string().refine(value => Boolean(value.trim()), 'Required')
const timestamp = z.iso.datetime({ offset: true })
const safeUrl = z.url({ protocol: /^https?$/ })
const flashcardSchema = z.object({ id: required, question: required, answer: required, explanation: z.string().optional() })
const quizSchema = z.object({
  id: required, question: required, options: z.array(required).min(2), correctAnswer: required,
  explanation: z.string().default(''), type: z.enum(['multiple-choice', 'true-or-false']).default('multiple-choice'),
}).superRefine((value, ctx) => {
  if (!value.options.includes(value.correctAnswer)) ctx.addIssue({ code: 'custom', path: ['correctAnswer'], message: 'Must match an answer option' })
  if (new Set(value.options).size !== value.options.length) ctx.addIssue({ code: 'custom', path: ['options'], message: 'Options must be distinct' })
  if (value.type === 'true-or-false' && (value.options.length !== 2 || !['true', 'false'].every(answer => value.options.some(option => option.toLowerCase() === answer)))) {
    ctx.addIssue({ code: 'custom', path: ['options'], message: 'Use True and False options' })
  }
})
const sourceSchema = z.object({ title: required, author: z.string().optional(), url: safeUrl.optional(), publicationDate: z.iso.date().optional() })

const lessonFields = z.object({
  id: required, schemaVersion: z.literal(1), title: required, subtitle: z.string().optional(),
  type: z.enum(['quick', 'deep']), category: required, subcategory: z.string().optional(),
  tags: z.array(required).default([]), summary: z.string().default(''), contentMarkdown: required,
  keyTakeaways: z.array(required).default([]), estimatedReadingMinutes: z.number().positive().optional(),
  difficulty: z.enum(DIFFICULTIES).optional(), relatedTopics: z.array(required).default([]),
  relatedLessonIds: z.array(required).default([]), flashcards: z.array(flashcardSchema).default([]),
  quizQuestions: z.array(quizSchema).default([]), sources: z.array(sourceSchema).default([]),
  originalPublicationDate: z.iso.date().optional(), createdAt: timestamp.optional(), updatedAt: timestamp.optional(),
  contentVersion: z.number().int().positive().default(1),
})
export const lessonSchema = lessonFields.superRefine((lesson, ctx) => {
  for (const key of ['flashcards', 'quizQuestions'] as const) {
    if (new Set(lesson[key].map(item => item.id)).size !== lesson[key].length) {
      ctx.addIssue({ code: 'custom', path: [key], message: 'Item IDs must be unique within a lesson' })
    }
  }
})

export type Lesson = z.output<typeof lessonSchema>
export type Flashcard = Lesson['flashcards'][number]
export type Question = Lesson['quizQuestions'][number]
export type Rating = typeof RATINGS[number]
export const uid = () => globalThis.crypto.randomUUID()
export const now = () => new Date().toISOString()
export const normalize = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
export const readingMinutes = (lesson: Lesson) => lesson.estimatedReadingMinutes ?? Math.max(1, Math.ceil(lesson.contentMarkdown.trim().split(/\s+/u).length / 220))
export const fingerprint = (value: string) => {
  const normalized = value.normalize('NFC').trim()
  let first = 2166136261
  let second = 0x9e3779b9
  for (let index = 0; index < normalized.length; index += 1) {
    const code = normalized.charCodeAt(index)
    first = Math.imul(first ^ code, 16777619)
    second = Math.imul(second ^ code, 2246822519)
  }
  return [normalized.length, first >>> 0, second >>> 0].map(part => part.toString(36)).join('.')
}

const timeZone = z.string().refine(value => {
  try { new Intl.DateTimeFormat('en', { timeZone: value }); return true } catch { return false }
}, 'Enter a supported IANA timezone')
export const preferenceSchema = z.object({
  theme: z.enum(['system', 'dark', 'light']), textSize: z.number().min(14).max(32), reduceMotion: z.boolean(),
  dailyReading: z.number().int().positive(), dailyCards: z.number().int().positive(),
  quizLength: z.union([z.literal(5), z.literal(10), z.literal(20)]), timezone: timeZone,
  backupInterval: z.number().int().nonnegative().max(365),
})
export type Preferences = z.output<typeof preferenceSchema>
export const DEFAULTS: Preferences = { theme: 'system', textSize: 18, reduceMotion: false, dailyReading: 1, dailyCards: 10, quizLength: 5, timezone: 'Asia/Manila', backupInterval: 14 }
export const readingSchema = z.object({
  id: required, bookmark: z.boolean().default(false), read: z.boolean().default(false), notes: z.string().default(''),
  position: z.number().min(0).max(1).default(0), seconds: z.number().nonnegative().default(0),
  archived: z.boolean().default(false), viewedAt: timestamp.optional(), updatedAt: timestamp.optional(),
})
export type Reading = z.output<typeof readingSchema>
export const emptyReading = (id: string): Reading => ({ id, bookmark: false, read: false, notes: '', position: 0, seconds: 0, archived: false })
export const activitySchema = z.object({ id: required, lessonId: required, at: timestamp, type: z.enum(['view', 'complete', 'reading']), seconds: z.number().nonnegative().optional() })
export const scheduleSchema = z.object({
  id: required, lessonId: required, cardId: required, signature: required, due: timestamp,
  lastReviewed: timestamp, count: z.number().int().nonnegative(), interval: z.number().nonnegative(), ease: z.number().min(1.3),
  lastRating: z.enum(RATINGS),
})
export type Schedule = z.output<typeof scheduleSchema>
export const reviewSchema = z.object({ id: required, at: timestamp, lessonId: required, cardId: required, signature: required, rating: z.enum(RATINGS) })
export const attemptSchema = z.object({ id: required, at: timestamp, lessonId: required, questionId: required, signature: required, category: required, selected: required, correct: z.boolean() })
export const historySchema = z.object({ id: required, at: timestamp, lessons: z.number().int().nonnegative(), cards: z.number().int().nonnegative(), bytes: z.number().int().nonnegative() })
export const importHistorySchema = z.object({ id: required, at: timestamp, added: z.number().int().nonnegative(), updated: z.number().int().nonnegative(), skipped: z.number().int().nonnegative(), invalid: z.number().int().nonnegative(), issues: z.array(z.string()) })
const draftLessonSchema = lessonFields.partial().extend({
  title: z.string().optional(), contentMarkdown: z.string().optional(), summary: z.string().optional(),
  tags: z.array(required).optional(), keyTakeaways: z.array(required).optional(),
  relatedTopics: z.array(required).optional(), relatedLessonIds: z.array(required).optional(),
  contentVersion: z.number().int().positive().optional(),
  flashcards: z.array(z.object({ id: required, question: z.string(), answer: z.string(), explanation: z.string().optional() })).optional(),
  quizQuestions: z.array(z.object({ id: required, question: z.string(), options: z.array(z.string()), correctAnswer: z.string(), explanation: z.string(), type: z.enum(['multiple-choice', 'true-or-false']) })).optional(),
  sources: z.array(z.object({ title: z.string(), author: z.string().optional(), url: z.string().optional(), publicationDate: z.string().optional() })).optional(),
})
export const draftSchema = z.object({ id: required, updatedAt: timestamp, lesson: draftLessonSchema })
export const categorySchema = z.object({ id: required, parent: z.string().optional() })

export const backupSchema = z.object({
  format: z.literal('curiosity-academy-backup'), schemaVersion: z.literal(1), appVersion: required, exportedAt: timestamp,
  data: z.object({
    lessons: z.array(lessonSchema), reading: z.array(readingSchema), activity: z.array(activitySchema),
    schedules: z.array(scheduleSchema), reviews: z.array(reviewSchema), attempts: z.array(attemptSchema),
    drafts: z.array(draftSchema), categories: z.array(categorySchema), preferences: z.array(preferenceSchema.extend({ id: z.literal('settings') })).max(1),
    backups: z.array(historySchema), imports: z.array(importHistorySchema),
  }),
})
export type Backup = z.output<typeof backupSchema>
export type Dataset = Backup['data']
export type StoreName = keyof Dataset
export type RecordOf<K extends StoreName> = Dataset[K][number]
export type DataRow = RecordOf<StoreName>
export const STORES: StoreName[] = ['lessons', 'reading', 'activity', 'schedules', 'reviews', 'attempts', 'drafts', 'categories', 'preferences', 'backups', 'imports']
export const pairId = (lessonId: string, itemId: string) => JSON.stringify([lessonId, itemId])
export const cardSignature = (card: Flashcard) => JSON.stringify([normalize(card.question), card.answer.trim().normalize('NFC')])
export const lessonSignature = (lesson: Lesson) => fingerprint(JSON.stringify({ ...lesson, id: undefined, createdAt: undefined, updatedAt: undefined, contentVersion: undefined }))
export const questionSignature = (question: Question) => JSON.stringify([normalize(question.question), question.correctAnswer.trim().normalize('NFC')])

export function parseBackup(raw: unknown): Backup {
  const backup = backupSchema.parse(raw)
  const { data } = backup
  for (const key of STORES) {
    if (new Set(data[key].map(row => row.id)).size !== data[key].length) throw new Error(`Duplicate IDs in ${key}.`)
  }
  const lessonIds = new Set(data.lessons.map(lesson => lesson.id))
  for (const row of data.reading) if (!lessonIds.has(row.id)) throw new Error(`Reading record references a missing lesson (${row.id}).`)
  for (const row of data.schedules) {
    if (!lessonIds.has(row.lessonId) || row.id !== pairId(row.lessonId, row.cardId)) throw new Error(`Invalid flashcard schedule reference (${row.id}).`)
  }
  const categoryIds = new Set([...CATEGORIES, ...data.categories.map(category => category.id)])
  for (const category of data.categories) if (category.parent && (!categoryIds.has(category.parent) || category.parent === category.id)) throw new Error(`Invalid parent category for ${category.id}.`)
  return backup
}

export function readJson(text: string): unknown {
  const trimmed = text.replace(/^\uFEFF/u, '').trim()
  const fenced = trimmed.match(/^```(?:json)?\s*\n([\s\S]*?)\n?```$/iu)
  return JSON.parse(fenced?.[1] ?? trimmed) as unknown
}

export const TEMPLATE = {
  id: 'example-use-a-stable-unique-id', schemaVersion: 1, title: 'Your lesson title',
  type: 'quick', category: 'Science', tags: ['example'], summary: 'A short overview.',
  contentMarkdown: '## Introduction\n\nPaste the full original lesson here.',
  keyTakeaways: ['A concise takeaway.'],
  flashcards: [{ id: 'card-1', question: 'Question?', answer: 'Answer.' }],
  quizQuestions: [{ id: 'quiz-1', type: 'multiple-choice', question: 'Question?', options: ['Correct option', 'Other option'], correctAnswer: 'Correct option', explanation: 'Why the correct option is correct.' }],
  sources: [], contentVersion: 1,
}

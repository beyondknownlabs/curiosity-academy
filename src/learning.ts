import { pairId, questionSignature, uid, type Dataset, type Lesson, type Question, type Schedule } from './model'

const DAY = 86_400_000
const formatters = new Map<string, Intl.DateTimeFormat>()
export const dayKey = (date: string | Date, timeZone: string) => {
  let formatter = formatters.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    formatters.set(timeZone, formatter)
  }
  const parts = formatter.formatToParts(new Date(date))
  return ['year', 'month', 'day'].map(key => parts.find(part => part.type === key)?.value).join('-')
}
export const shiftDay = (day: string, offset: number) => new Date(Date.parse(day) + offset * DAY).toISOString().slice(0, 10)

export function reschedule(review: Dataset['reviews'][number], previous?: Schedule): Schedule {
  const { at, rating, lessonId, cardId, signature } = review
  const currentInterval = previous?.interval ?? 0
  const currentEase = previous?.ease ?? 2.5
  const interval = {
    Again: 10 / 1440,
    Hard: Math.max(1, Math.round(currentInterval * 1.2)),
    Good: Math.max(currentInterval < 1 ? 1 : 3, Math.round(currentInterval * currentEase)),
    Easy: Math.max(4, Math.round(currentInterval * currentEase * 1.3)),
  }[rating]
  const ease = Math.max(1.3, Math.min(3.5, currentEase + { Again: -0.2, Hard: -0.15, Good: 0, Easy: 0.15 }[rating]))
  return {
    id: pairId(lessonId, cardId), lessonId, cardId, signature, interval, ease, count: (previous?.count ?? 0) + 1,
    lastRating: rating, lastReviewed: at, due: new Date(Date.parse(at) + interval * DAY).toISOString(),
  }
}

export function scoreQuestion(lesson: Lesson, question: Question, selected: string, at = new Date().toISOString()): Dataset['attempts'][number] {
  if (!question.options.includes(selected)) throw new Error('Select one of the available answers.')
  return { id: uid(), at, lessonId: lesson.id, questionId: question.id, signature: questionSignature(question), category: lesson.category, selected, correct: selected === question.correctAnswer }
}

export function shuffled<T>(items: readonly T[]) {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export function streaks(days: Set<string>, today: string) {
  let longest = 0
  let run = 0
  let previous = ''
  for (const day of [...days].sort()) {
    run = previous && shiftDay(previous, 1) === day ? run + 1 : 1
    longest = Math.max(run, longest)
    previous = day
  }
  let current = 0
  let day = days.has(today) ? today : shiftDay(today, -1)
  while (days.has(day)) {
    current += 1
    day = shiftDay(day, -1)
  }
  return { current, longest }
}

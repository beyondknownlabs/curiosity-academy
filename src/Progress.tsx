import { useMemo, useState } from 'react'
import { BarChart3, BookOpen, Brain, Clock3, Flame, Target } from 'lucide-react'
import { dateRecords, type Entry } from './database'
import { dayKey, shiftDay, streaks } from './learning'
import type { Preferences, Reading } from './model'
import { Empty, Notice, Title, formatDate, useStored } from './components'

export function Progress({ entries, reading, preferences, due }: { entries: Entry[]; reading: Map<string, Reading>; preferences: Preferences; due: number }) {
  const [range, setRange] = useState(7)
  const [historyLimit, setHistoryLimit] = useState(12)
  const today = dayKey(new Date(), preferences.timezone)
  const { value: history, error } = useStored(async () => {
    const [activity, reviews, attempts] = await Promise.all([dateRecords('activity'), dateRecords('reviews'), dateRecords('attempts')])
    return { activity, reviews, attempts }
  }, { activity: [], reviews: [], attempts: [] }, [], ['activity', 'reviews', 'attempts'])
  const stats = useMemo(() => {
    const day = (at: string) => dayKey(at, preferences.timezone)
    const start = range ? shiftDay(today, 1 - range) : ''
    const completed = history.activity.filter(item => item.type === 'complete')
    const activeDays = new Set([...completed, ...history.reviews, ...history.attempts].map(item => day(item.at)))
    const dates = new Map<string, { lessons: number; reviews: number; quizzes: number }>()
    for (const [key, rows] of [['lessons', completed], ['reviews', history.reviews], ['quizzes', history.attempts]] as const) {
      for (const row of rows) {
        const at = day(row.at)
        if (at < start) continue
        const counts = dates.get(at) ?? { lessons: 0, reviews: 0, quizzes: 0 }
        counts[key] += 1
        dates.set(at, counts)
      }
    }
    const attempts = history.attempts.filter(row => day(row.at) >= start)
    const missed = new Map<string, number>()
    for (const attempt of attempts) if (!attempt.correct) missed.set(attempt.category, (missed.get(attempt.category) ?? 0) + 1)
    return {
      completedToday: new Set(completed.filter(row => day(row.at) === today).map(row => row.lessonId)).size,
      weekly: [...activeDays].filter(value => value >= shiftDay(today, -6)).length,
      monthly: [...activeDays].filter(value => value >= shiftDay(today, -29)).length,
      reviews: history.reviews.filter(row => day(row.at) >= start).length,
      seconds: history.activity.filter(row => row.type === 'reading' && day(row.at) >= start).reduce((sum, row) => sum + (row.seconds ?? 0), 0),
      accuracy: attempts.length ? Math.round(attempts.filter(row => row.correct).length * 100 / attempts.length) : undefined,
      missed: [...missed].sort((a, b) => b[1] - a[1]), dates,
      recent: [
        ...completed.map(row => ({ ...row, label: 'Lesson completed' })),
        ...history.reviews.map(row => ({ ...row, label: `Flashcard · ${row.rating}` })),
        ...attempts.map(row => ({ ...row, label: row.correct ? 'Quiz · correct' : 'Quiz · incorrect' })),
      ].filter(row => day(row.at) >= start).sort((first, second) => second.at.localeCompare(first.at)),
      streaks: streaks(activeDays, today),
    }
  }, [history, preferences.timezone, range, today])
  const read = entries.filter(entry => reading.get(entry.id)?.read)
  const titles = new Map(entries.map(entry => [entry.id, entry.title]))
  const categoryCounts = new Map<string, number>()
  for (const entry of entries) categoryCounts.set(entry.category, (categoryCounts.get(entry.category) ?? 0) + 1)
  const displayCount = range || Math.min(90, Math.max(7, Math.round((Date.parse(today) - Date.parse([...stats.dates.keys()].sort()[0] ?? today)) / 86_400_000) + 1))
  const timeline = Array.from({ length: displayCount }, (_, index) => {
    const date = shiftDay(today, index + 1 - displayCount)
    const data = stats.dates.get(date)
    return { date, count: data ? data.lessons + data.reviews + data.quizzes : 0 }
  })
  const max = Math.max(1, ...timeline.map(item => item.count))
  return <>
    <Title title="Progress" detail={`Your learning activity in ${preferences.timezone}.`} />
    {error && <Notice error>{error}</Notice>}
    <div className="segmented">{[[7, '7 days'], [30, '30 days'], [90, '90 days'], [0, 'All time']].map(([value, label]) => <button key={value} aria-pressed={range === value} onClick={() => { setRange(Number(value)); setHistoryLimit(12) }}>{label}</button>)}</div>
    <div className="metrics progress-metrics">
      {[
        [BookOpen, `${read.length} / ${entries.length}`, 'Curiosities read'],
        [Brain, stats.reviews, 'Cards reviewed'],
        [Flame, stats.streaks.current, 'Current streak'],
        [Target, stats.accuracy === undefined ? '—' : `${stats.accuracy}%`, 'Quiz accuracy'],
        [Clock3, `${Math.floor(stats.seconds / 60)} min`, 'Measured reading time'],
        [BarChart3, due, 'Flashcards due'],
      ].map(([Icon, value, label]) => { const MetricIcon = Icon as typeof BookOpen; return <div className="metric" key={String(label)}><span className="metric-icon"><MetricIcon size={21} /></span><span><strong>{String(value)}</strong><small>{String(label)}</small></span></div> })}
    </div>
    <section className="panel stack"><div className="section-heading"><h2>Learning activity</h2><small>{!range && 'Latest 90 days · totals show all time'}</small></div>
      <div className="activity-chart" role="img" aria-label={timeline.map(item => `${item.date}: ${item.count}`).join(', ')}>
        {timeline.map(item => <div key={item.date} title={`${item.date} · ${item.count} learning actions`} style={{ height: `${Math.max(3, 100 * item.count / max)}%` }} className={item.count ? 'bar filled' : 'bar'} />)}
      </div><div className="chart-labels"><span>{timeline[0].date}</span><span>{today}</span></div>
      <p>{stats.weekly} active days this week · {stats.monthly} in the last 30 days · {stats.streaks.longest} day longest streak</p>
    </section>
    <div className="two-column">
      <section className="panel stack"><h2>Reading milestones</h2><p>{entries.length - read.length} unread · {read.filter(entry => entry.type === 'quick').length} quick completed · {read.filter(entry => entry.type === 'deep').length} deep completed</p><div className="section-heading"><h3>Today’s reading goal</h3><strong>{stats.completedToday} / {preferences.dailyReading}</strong></div><progress value={Math.min(stats.completedToday, preferences.dailyReading)} max={preferences.dailyReading} aria-label="Daily reading goal" /></section>
      <section className="panel stack"><h2>Frequently missed subjects</h2>{stats.missed.length ? stats.missed.map(([name, count]) => <div className="section-heading" key={name}><span>{name}</span><strong>{count}</strong></div>) : <p>Missed quiz answers will appear here.</p>}</section>
    </div>
    <section className="panel stack"><h2>Knowledge by category</h2>{categoryCounts.size ? [...categoryCounts].sort((a, b) => b[1] - a[1]).map(([name, count]) => <div className="distribution" key={name}><div className="section-heading"><span>{name}</span><strong>{count}</strong></div><progress aria-label={name} value={count} max={entries.length} /></div>) : <Empty title="No categories with lessons yet">The distribution updates as you build your library.</Empty>}</section>
    <section className="panel stack"><h2>Learning history</h2>
      {stats.recent.length ? <>
        {stats.recent.slice(0, historyLimit).map(item => <div key={item.id} className="preview-row">
          <strong>{item.label}</strong><p>{titles.get(item.lessonId) ?? 'Archived or removed lesson'} · {formatDate(item.at)}</p>
        </div>)}
        {historyLimit < stats.recent.length && <button className="button" onClick={() => setHistoryLimit(historyLimit + 12)}>Show more activity</button>}
      </> : <p>Completed lessons, flashcard ratings, and quiz answers will appear here.</p>}
    </section>
  </>
}

import { MarkdownBody } from './MarkdownBody'
import { useEffect, useRef, useState } from 'react'
import { Archive, ArrowLeft, ArrowRight, ArrowUpRight, Bookmark, Check, Download, Pencil, RotateCcw, Trash2 } from 'lucide-react'
import { changeReading, deleteLesson, getLesson, records, type Entry } from './database'
import { emptyReading, readingMinutes, type Lesson, type Preferences } from './model'
import { Back, Confirm, Empty, EntryCard, Notice, downloadJson, errorText, slug, useStored } from './components'

type ReaderProps = { id: string; back: () => void; backLabel: string; open: (id: string) => void; edit: (lesson: Lesson) => void; learn: (lessonId: string, quiz: boolean) => void; entries: Entry[]; preferences: Preferences }
export function Reader(props: ReaderProps) {
  const { value: lesson, error } = useStored(() => getLesson(props.id), undefined, [props.id], ['lessons'])
  return error ? <Notice error>{error}</Notice> : lesson ? <ReaderContent key={lesson.id} {...props} lesson={lesson} /> : <><Back onClick={props.back} /><Empty title="Opening curiosity">The lesson may have been removed from this library.</Empty></>
}

function ReaderContent({ lesson, back, backLabel, open, edit, learn, entries, preferences }: ReaderProps & { lesson: Lesson }) {
  const id = lesson.id
  const { value: allReading } = useStored(() => records('reading'), [], [])
  const record = allReading.find(value => value.id === id) ?? emptyReading(id)
  const [notes, setNotes] = useState('')
  const [editingNotes, setEditingNotes] = useState(false)
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const article = useRef<HTMLElement>(null)
  const initialPosition = useRef<number | undefined>(undefined)
  const latest = useRef({ ratio: 0, elapsed: 0, dirty: false })
  useEffect(() => {
    if (initialPosition.current !== undefined || !allReading.length) return
    const position = allReading.find(value => value.id === id)?.position ?? 0
    initialPosition.current = position
    if (position > 0) requestAnimationFrame(() => {
      const element = article.current
      if (element) window.scrollTo(0, element.getBoundingClientRect().top + window.scrollY + Math.max(0, element.offsetHeight - innerHeight * 0.65) * position - 110)
    })
  }, [allReading, id])
  useEffect(() => {
    let lastInteraction = Date.now()
    let lastTick = Date.now()
    const interact = () => { lastInteraction = Date.now() }
    function update() {
      const element = article.current
      if (!element) return
      const rect = element.getBoundingClientRect()
      const ratio = Math.max(0, Math.min(1, (110 - rect.top) / Math.max(1, rect.height - window.innerHeight * 0.65)))
      latest.current.ratio = ratio
      latest.current.dirty = true
      setProgress(ratio)
    }
    const trackScroll = () => { interact(); update() }
    const save = () => {
      const state = latest.current
      if (!state.dirty && !state.elapsed) return
      const { ratio, elapsed, dirty } = state
      latest.current = { ratio, elapsed: 0, dirty: false }
      void changeReading(id, dirty ? { position: ratio } : {}, elapsed ? 'reading' : undefined, elapsed).catch(reason => setError(errorText(reason)))
    }
    void changeReading(id, { viewedAt: new Date().toISOString() }, 'view').catch(reason => setError(errorText(reason)))
    const timer = window.setInterval(() => {
      const current = Date.now()
      if (document.visibilityState === 'visible' && current - lastInteraction < 120_000) latest.current.elapsed += Math.min(10, Math.round((current - lastTick) / 1000))
      lastTick = current
      if (latest.current.elapsed >= 30 || latest.current.dirty) save()
    }, 5000)
    window.addEventListener('scroll', trackScroll, { passive: true })
    window.addEventListener('pointerdown', interact)
    window.addEventListener('keydown', interact)
    window.addEventListener('pagehide', save)
    document.addEventListener('visibilitychange', save)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('scroll', trackScroll)
      window.removeEventListener('pointerdown', interact)
      window.removeEventListener('keydown', interact)
      window.removeEventListener('pagehide', save)
      document.removeEventListener('visibilitychange', save)
      save()
    }
  }, [id])
  const archived = new Set(allReading.filter(value => value.archived).map(value => value.id))
  const ordered = entries.filter(entry => !archived.has(entry.id))
  const position = ordered.findIndex(entry => entry.id === id)
  const previous = position > 0 ? ordered[position - 1] : undefined
  const next = position >= 0 ? ordered[position + 1] : undefined
  const related = ordered.filter(entry => entry.id !== id && (lesson.relatedLessonIds.includes(entry.id) ||
    [...lesson.tags, ...lesson.relatedTopics].some(tag => entry.tags.some(value => value.toLowerCase() === tag.toLowerCase()) || entry.title.toLowerCase().includes(tag.toLowerCase())))).slice(0, 6)
  const updateReading = (patch: Parameters<typeof changeReading>[1], complete = false) => void changeReading(id, patch, complete ? 'complete' : undefined).catch(reason => setError(errorText(reason)))
  return <div className="reader">
    <div className="reader-top"><Back onClick={back}>{backLabel}</Back><button type="button" className="button" aria-pressed={record.bookmark} onClick={() => updateReading({ bookmark: !record.bookmark })}><Bookmark size={18} fill={record.bookmark ? 'currentColor' : 'none'} />{record.bookmark ? 'Favourited' : 'Favourite'}</button></div>
    <div className="reader-progress" role="progressbar" aria-label="Reading progress" aria-valuenow={Math.round(progress * 100)}><span style={{ width: `${progress * 100}%` }} /></div>
    {error && <Notice error>{error}</Notice>}
    <article className="reading-article" ref={article} style={{ '--reading-size': `${preferences.textSize}px` } as React.CSSProperties}>
      <header><span className="eyebrow">{lesson.category}{lesson.subcategory && ` / ${lesson.subcategory}`}</span>
        <h1>{lesson.title}</h1>{lesson.subtitle && <p className="subtitle">{lesson.subtitle}</p>}
        <div className="entry-meta"><span>{lesson.type === 'quick' ? 'Quick Curiosity' : 'Deep Curiosity'}</span><span>{readingMinutes(lesson)} min read</span>{lesson.difficulty && <span>{lesson.difficulty}</span>}</div>
        {lesson.tags.length > 0 && <div className="chips tags">{lesson.tags.map((tag, index) => <span className="pill" key={index}>{tag}</span>)}</div>}
        {lesson.summary && <p className="reader-summary">{lesson.summary}</p>}
      </header>
      <MarkdownBody>{lesson.contentMarkdown}</MarkdownBody>
      {lesson.keyTakeaways.length > 0 && <aside className="takeaways"><h2>Key takeaways</h2><ul>{lesson.keyTakeaways.map((text, index) => <li key={index}>{text}</li>)}</ul></aside>}
      {lesson.relatedTopics.length > 0 && <p><strong>Related topics</strong> · {lesson.relatedTopics.join(' · ')}</p>}
      {lesson.sources.length > 0 && <section className="sources"><h2>Sources and further reading</h2><ul>{lesson.sources.map((source, index) => <li key={index}>
        {source.url ? <a href={source.url} target="_blank" rel="noopener noreferrer">{source.title} <ArrowUpRight size={15} aria-label="Internet connection required" /></a> : source.title}
        {source.author && ` · ${source.author}`}{source.publicationDate && ` · ${source.publicationDate}`}
      </li>)}</ul>{lesson.sources.some(source => source.url) && <small>External links require an internet connection.</small>}</section>}
    </article>
    <div className="actions reader-actions"><button className="button primary" onClick={() => updateReading({ read: !record.read }, !record.read)}>{record.read ? <RotateCcw size={17} /> : <Check size={17} />}{record.read ? 'Mark unread' : 'Mark as read'}</button>
      {lesson.flashcards.length > 0 && <button className="button" onClick={() => learn(id, false)}>Review {lesson.flashcards.length} flashcards</button>}
      {lesson.quizQuestions.length > 0 && <button className="button" onClick={() => learn(id, true)}>Take lesson quiz</button>}</div>
    <section className="panel stack"><div className="section-heading"><h2>Personal notes</h2>{!editingNotes && <button className="text-button" onClick={() => { setNotes(record.notes); setEditingNotes(true) }}><Pencil size={16} /> {record.notes ? 'Edit notes' : 'Add a note'}</button>}</div>
      {editingNotes ? <><textarea aria-label="Personal notes" rows={5} value={notes} onChange={event => setNotes(event.target.value)} /><div className="actions"><button className="button primary" onClick={async () => { try { await changeReading(id, { notes }); setEditingNotes(false) } catch (reason) { setError(errorText(reason)) } }}>Save notes</button><button className="button" onClick={() => setEditingNotes(false)}>Cancel</button></div></> : <p className="preserve">{record.notes || 'Notes are private and stored on this device.'}</p>}
    </section>
    {related.length > 0 && <section><div className="section-heading"><h2>Related curiosities</h2></div><div className="entry-grid">{related.map(entry => <EntryCard key={entry.id} entry={entry} open={() => open(entry.id)} />)}</div></section>}
    <div className="actions">
      {previous && <button className="button" onClick={() => open(previous.id)}><ArrowLeft size={17} /> Previous lesson</button>}
      {next && <button className="button" onClick={() => open(next.id)}>Next lesson <ArrowRight size={17} /></button>}
    </div>
    <div className="actions">
      <button className="button" onClick={() => edit(lesson)}><Pencil size={17} /> Edit lesson</button>
      <button className="button" onClick={() => downloadJson(`${slug(lesson.title)}.json`, lesson)}><Download size={17} /> Export lesson</button>
      <button className="button" onClick={() => { updateReading({ archived: !record.archived }); if (!record.archived) back() }}><Archive size={17} />{record.archived ? 'Unarchive' : 'Archive'}</button>
      <button className="button" onClick={() => setConfirmDelete(true)}><Trash2 size={17} /> Delete lesson</button>
    </div>
    {confirmDelete && <Confirm title="Delete this lesson?" detail="A recovery snapshot will preserve the lesson and its associated records." label="Delete lesson" busy={busy} onCancel={() => setConfirmDelete(false)} onConfirm={async () => {
      setBusy(true)
      try { await deleteLesson(id); back() } catch (reason) { setError(errorText(reason)); setBusy(false); setConfirmDelete(false) }
    }} />}
  </div>
}

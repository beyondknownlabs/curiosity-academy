import { MarkdownBody } from './MarkdownBody'
import { useState } from 'react'
import { Brain, Check, ArrowRight, Layers, RotateCcw, Target, X } from 'lucide-react'
import { addReview, getLesson, records, saveQuizAnswer, undoReview, type Entry } from './database'
import { RATINGS, cardSignature, fingerprint, now, pairId, questionSignature, type Flashcard, type Lesson, type Preferences, type Question, type Rating } from './model'
import { dayKey, type scoreQuestion, shuffled } from './learning'
import { Empty, Notice, Title, errorText, useStored } from './components'

type CardItem = { lesson: Lesson; card: Flashcard }
type QuizItem = { lesson: Lesson; question: Question }
export function Review({ entries, categories, preferences, selectedLesson, quizFirst, open }: {
  entries: Entry[]; categories: string[]; preferences: Preferences; selectedLesson?: string; quizFirst?: boolean; open: (id: string) => void
}) {
  const [tab, setTab] = useState<'cards' | 'quiz'>(quizFirst ? 'quiz' : 'cards')
  const [category, setCategory] = useState('')
  const [lessonId, setLessonId] = useState(selectedLesson ?? '')
  const [mode, setMode] = useState(selectedLesson ? 'random' : 'due')
  const [quizMode, setQuizMode] = useState('mixed')
  const [length, setLength] = useState<number>(preferences.quizLength)
  const [cards, setCards] = useState<CardItem[]>()
  const [quiz, setQuiz] = useState<QuizItem[]>()
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const { value: reviews } = useStored(() => records('reviews'), [], [], ['reviews'])
  const today = dayKey(new Date(), preferences.timezone)
  const reviewedToday = reviews.filter(review => dayKey(review.at, preferences.timezone) === today).length
  const countField = tab === 'cards' ? 'cards' : 'questions'
  const availableEntries = entries.filter(entry => entry[countField] && (!category || entry.category === category))
  async function start() {
    setBusy(true); setStatus(''); setError('')
    try {
      const relevant = availableEntries.filter(entry => !lessonId || lessonId === entry.id)
      if (tab === 'cards') {
        const schedules = new Map((await records('schedules')).map(schedule => [schedule.id, schedule]))
        const at = now()
        const items: CardItem[] = []
        const candidates = relevant.filter(entry => entry.cardKeys.some(key => {
          const scheduled = schedules.get(key.id)
          const valid = scheduled && fingerprint(scheduled.signature) === key.signature ? scheduled : undefined
          return mode === 'random' || (mode === 'due' && (!valid || valid.due <= at)) || (mode === 'difficult' && valid && (valid.ease < 2.35 || ['Again', 'Hard'].includes(valid.lastRating)))
        }))
        for (const entry of mode === 'random' ? shuffled(candidates) : candidates) {
          const lesson = await getLesson(entry.id)
          if (!lesson) continue
          for (const card of lesson.flashcards) {
            const schedule = schedules.get(pairId(lesson.id, card.id))
            const current = schedule?.signature === cardSignature(card) ? schedule : undefined
            if (mode === 'random' || (mode === 'due' && (!current || current.due <= at)) || (mode === 'difficult' && current && (current.ease < 2.35 || ['Again', 'Hard'].includes(current.lastRating)))) items.push({ lesson, card })
          }
          if (items.length >= 60) break
        }
        const queue = shuffled(items).slice(0, 40)
        if (queue.length) setCards(queue)
        else setStatus('No flashcards match this selection.')
      } else {
        const history = quizMode === 'missed' ? (await records('attempts')).sort((a, b) => a.at.localeCompare(b.at)) : []
        const latest = new Map(history.map(attempt => [pairId(attempt.lessonId, attempt.questionId), attempt]))
        const items: QuizItem[] = []
        for (const entry of shuffled(relevant)) {
          const lesson = await getLesson(entry.id)
          if (!lesson) continue
          for (const question of lesson.quizQuestions) {
            const attempt = latest.get(pairId(lesson.id, question.id))
            if (quizMode !== 'missed' || (attempt && (!attempt.correct || attempt.signature !== questionSignature(question)))) items.push({ lesson, question })
          }
          if (items.length >= length * 3) break
        }
        const queue = shuffled(items).slice(0, length).map(item => quizMode === 'challenge' ? { ...item, question: { ...item.question, options: shuffled(item.question.options) } } : item)
        if (queue.length) setQuiz(queue)
        else setStatus('No quiz questions match this selection.')
      }
    } catch (reason) { setError(errorText(reason)) } finally { setBusy(false) }
  }
  const clear = () => { setCards(undefined); setQuiz(undefined); setStatus('') }
  if (cards) return <CardSession items={cards} close={clear} />
  if (quiz) return <QuizSession items={quiz} close={clear} open={open} />
  return <>
    <Title title="Review" detail="Practice recall and make what you learn stick." />
    <div className="segmented"><button aria-pressed={tab === 'cards'} onClick={() => { setTab('cards'); setStatus(''); setLessonId('') }}><Layers size={19} /> Flashcards</button><button aria-pressed={tab === 'quiz'} onClick={() => { setTab('quiz'); setStatus(''); setLessonId('') }}><Target size={19} /> Quizzes</button></div>
    {tab === 'cards' && <section className="panel stack"><div className="section-heading"><h2>Daily flashcard target</h2><strong>{reviewedToday} / {preferences.dailyCards}</strong></div><progress value={Math.min(reviewedToday, preferences.dailyCards)} max={preferences.dailyCards} aria-label="Daily flashcard target" /></section>}
    {entries.some(entry => entry[countField]) ? <section className="panel stack">
      <h2>{tab === 'cards' ? 'Start a flashcard session' : 'Start a quiz'}</h2>
      <div className="two-column">
        <label>Category<select value={category} onChange={event => { setCategory(event.target.value); setLessonId('') }}><option value="">All categories</option>{categories.map(value => <option key={value}>{value}</option>)}</select></label>
        <label>Lesson<select value={lessonId} onChange={event => setLessonId(event.target.value)}><option value="">All lessons</option>{availableEntries.map(entry => <option key={entry.id} value={entry.id}>{entry.title}</option>)}</select></label>
        {tab === 'cards' ? <label>Practice mode<select value={mode} onChange={event => setMode(event.target.value)}><option value="due">Cards due</option><option value="difficult">Difficult cards</option><option value="random">Random practice</option></select></label> : <>
          <label>Quiz mode<select value={quizMode} onChange={event => setQuizMode(event.target.value)}><option value="mixed">Mixed knowledge</option><option value="missed">Previously missed or changed</option><option value="challenge">Random challenge</option></select></label>
          <label>Questions<select value={length} onChange={event => setLength(Number(event.target.value))}><option>5</option><option>10</option><option>20</option></select></label>
        </>}
      </div>
      <div><button className="button primary" disabled={busy} onClick={() => void start()}>{busy ? 'Preparing…' : 'Start session'} <ArrowRight size={17} /></button></div>
      {status && <Notice>{status}</Notice>}{error && <Notice error>{error}</Notice>}
    </section> : <Empty icon="spark" title={tab === 'cards' ? 'No flashcards yet' : 'No quiz questions yet'}>Add or import a curiosity with {tab === 'cards' ? 'flashcards' : 'quiz questions'} to start practicing.</Empty>}
  </>
}
function CardSession({ items, close }: { items: CardItem[]; close: () => void }) {
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [ratings, setRatings] = useState<Rating[]>([])
  const [undo, setUndo] = useState<Awaited<ReturnType<typeof addReview>>>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const current = items[index]
  async function rate(rating: Rating) {
    setBusy(true); setError('')
    try {
      setUndo(await addReview(current.lesson, current.card, rating))
      setRatings(previous => [...previous, rating]); setIndex(index + 1); setRevealed(false)
    } catch (reason) { setError(errorText(reason)) } finally { setBusy(false) }
  }
  async function revert() {
    if (!undo) return
    setBusy(true); setError('')
    try {
      await undoReview(undo)
      setUndo(undefined); setRatings(previous => previous.slice(0, -1)); setIndex(index - 1); setRevealed(true)
    } catch (reason) { setError(errorText(reason)) } finally { setBusy(false) }
  }
  return <>
    <Title title={current ? 'Flashcard review' : 'Session complete'} detail={current ? `Card ${index + 1} of ${items.length}` : `${ratings.length} cards reviewed`} action={<button className="button" onClick={close}>Finish</button>} />
    <progress value={index} max={items.length} aria-label="Flashcard session progress" />
    {current ? <section className="panel flashcard">
      <span className="eyebrow">{current.lesson.title}</span><h2>{current.card.question}</h2>
      {revealed ? <><div className="card-answer"><MarkdownBody>{current.card.answer}</MarkdownBody>{current.card.explanation && <p>{current.card.explanation}</p>}</div>
        <div className="ratings">{RATINGS.map(rating => <button className="button" key={rating} disabled={busy} onClick={() => void rate(rating)}>{rating}</button>)}</div></> : <button className="button primary" onClick={() => setRevealed(true)}><Brain size={18} /> Reveal answer</button>}
    </section> : <section className="panel stack"><h2>Review ratings</h2><div className="ratings">{RATINGS.map(rating => <div className="pill" key={rating}>{rating} · {ratings.filter(value => rating === value).length}</div>)}</div></section>}
    {undo && <button className="button" disabled={busy} onClick={() => void revert()}><RotateCcw size={17} /> Undo last rating</button>}
    {error && <Notice error>{error}</Notice>}
  </>
}
function QuizSession({ items, close, open }: { items: QuizItem[]; close: () => void; open: (id: string) => void }) {
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<ReturnType<typeof scoreQuestion>[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const item = items[index]
  const answer = answers[index]
  async function select(option: string) {
    if (answer || busy) return
    setBusy(true); setError('')
    try {
      const scored = await saveQuizAnswer(item.lesson, item.question, option)
      setAnswers(previous => [...previous, scored])
    } catch (reason) { setError(errorText(reason)) } finally { setBusy(false) }
  }
  const correct = answers.filter(value => value.correct).length
  const missed = [...new Set(answers.filter(value => !value.correct).map(value => value.category))]
  return <>
    <Title title={item ? 'Knowledge quiz' : 'Quiz results'} detail={item ? `Question ${index + 1} of ${items.length}` : `${correct} of ${answers.length} correct · ${Math.round(correct / Math.max(1, answers.length) * 100)}% accuracy`} action={<button className="button" onClick={close}>{item ? 'End session' : 'Done'}</button>} />
    <progress value={answers.length} max={items.length} aria-label="Quiz progress" />
    {item ? <section className="panel stack quiz-card">
      <span className="eyebrow">{item.lesson.category}</span><h2>{item.question.question}</h2>
      <div className="quiz-options">{item.question.options.map(option => <button className={`button ${answer && option === item.question.correctAnswer ? 'correct' : answer?.selected === option ? 'incorrect' : ''}`} disabled={busy || Boolean(answer)} key={option} onClick={() => void select(option)}>{option}{answer && option === item.question.correctAnswer && <Check size={18} />}{answer && !answer.correct && answer.selected === option && <X size={18} />}</button>)}</div>
      {answer && <><Notice>{answer.correct ? 'Correct' : `Correct answer: ${item.question.correctAnswer}`}{item.question.explanation && <p>{item.question.explanation}</p>}</Notice><div className="actions"><button className="button primary" onClick={() => setIndex(index + 1)}>{index + 1 === items.length ? 'Show results' : 'Next question'} <ArrowRight size={17} /></button><button className="button" onClick={() => open(item.lesson.id)}>Open original lesson</button></div></>}
      {error && <Notice error>{error}</Notice>}
    </section> : <section className="panel stack"><h2>{correct} correct · {answers.length - correct} incorrect</h2>
      {missed.length > 0 && <p>Topics to review · {missed.join(', ')}</p>}
      {answers.map((response, answerIndex) => <div className="preview-row" key={response.id}><strong>{response.correct ? '✓' : '✕'} {items[answerIndex].question.question}</strong><p>{response.correct ? 'Correct' : `You chose ${response.selected}. Correct answer: ${items[answerIndex].question.correctAnswer}.`}</p></div>)}
    </section>}
  </>
}

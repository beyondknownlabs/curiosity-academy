import { MarkdownBody } from './MarkdownBody'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ClipboardPaste, FileJson, FileUp, Pencil, Plus, Save, Trash2 } from 'lucide-react'
import { applyImport, getCatalog, getLessons, removeDraft, saveLesson, saveRecord } from './database'
import { bulkSelections, planImport, previewImport, reviewImport, type ImportChoice, type ReviewedRow, type Selections } from './importer'
import { CATEGORIES, DIFFICULTIES, TEMPLATE, lessonSchema, now, uid, type Lesson } from './model'
import { Back, Notice, Title, downloadJson, errorText } from './components'

type Props = { back: () => void; categories: string[]; initial?: Partial<Lesson>; existing?: boolean; done: (id: string) => void }
export function Add({ back, categories, initial, existing, done }: Props) {
  const [tab, setTab] = useState(initial ? 'manual' : 'paste')
  const [raw, setRaw] = useState('')
  const [rows, setRows] = useState<ReviewedRow[]>()
  const [choices, setChoices] = useState<Selections>({})
  const [report, setReport] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [filename, setFilename] = useState('')
  const [issuesOnly, setIssuesOnly] = useState(false)
  const [previewLimit, setPreviewLimit] = useState(60)
  const previewTitle = useRef<HTMLHeadingElement>(null)
  const visibleRows = rows?.filter(row => !issuesOnly || row.status === 'invalid' || row.status === 'possible') ?? []
  const plan = useMemo(() => planImport(rows ?? [], choices), [rows, choices])
  const { summary } = plan
  useEffect(() => {
    if (rows) previewTitle.current?.focus()
  }, [rows])
  async function preview(input: string | File) {
    setError(''); setReport(''); setRows(undefined); setChoices({}); setIssuesOnly(false); setPreviewLimit(60); setBusy(true)
    try {
      const text = typeof input === 'string' ? input : await input.text()
      const matched = previewImport(text, await getCatalog())
      const originals = await getLessons(matched.flatMap(row => row.status === 'possible' && row.match && !row.batchMatch ? [row.match.id] : []))
      const next = reviewImport(matched, originals)
      setChoices(bulkSelections(next, 'reset'))
      setRows(next)
    } catch (reason) { setError(errorText(reason)) } finally { setBusy(false) }
  }
  async function confirmImport() {
    if (!rows || plan.error || busy) return
    setBusy(true); setError('')
    try {
      const issues = rows.flatMap(row => row.issue ? [`${row.label}: ${row.issue}`] : [])
      const { added, updated, exact, skipped, invalid, cards, questions } = summary
      await applyImport(plan.changes, { id: uid(), at: now(), added, updated, skipped: skipped + exact, invalid, issues })
      setReport(`${added} added · ${updated} updated · ${skipped + exact} skipped · ${invalid} invalid. ${cards} flashcards and ${questions} quiz questions added. Details are in Import history.`)
      setRows(undefined)
    } catch (reason) { setError(errorText(reason)) } finally { setBusy(false) }
  }
  return <>
    <Back onClick={back} />
    <Title title={existing ? 'Edit curiosity' : 'Add Curiosity'} detail="Bring something worth remembering into your library." />
    {!initial && <div className="segmented" aria-label="Add method">
      {[['paste', 'Paste JSON', ClipboardPaste], ['file', 'Import file', FileUp], ['manual', 'Create manually', Pencil]].map(([key, label, Icon]) => {
        const MethodIcon = Icon as typeof Pencil
        return <button key={String(key)} disabled={busy} aria-pressed={tab === key} onClick={() => { setTab(String(key)); setRows(undefined); setError(''); setReport('') }}><MethodIcon size={17} />{String(label)}</button>
      })}
    </div>}
    {tab === 'manual' ? <Editor initial={initial} existing={existing} categories={categories} done={done} back={back} /> : <>
      <section className="panel stack">
        {tab === 'paste' ? <>
          <label htmlFor="json-input">Lesson or batch JSON</label>
          <textarea id="json-input" className="code-input" rows={9} disabled={busy} value={raw} onChange={event => { setRaw(event.target.value); setRows(undefined) }} placeholder="Paste JSON here. Markdown code fences are accepted." />
          <div className="actions"><button className="button primary" disabled={busy || !raw.trim()} onClick={() => void preview(raw)}>Validate and preview</button><TemplateButton /></div>
        </> : <>
          <label htmlFor="lesson-file">Choose a JSON file</label>
          <input id="lesson-file" type="file" accept=".json,application/json" onChange={event => {
            const file = event.target.files?.[0]
            if (!file) return
            setFilename(file.name)
            event.target.value = ''
            void preview(file)
          }} disabled={busy} />
          {filename && <small>{filename}</small>}<TemplateButton />
        </>}
      </section>
      {error && !rows && <Notice error>{error}</Notice>}{report && <Notice>{report}</Notice>}
      {rows && <section className="panel stack">
        <h2 ref={previewTitle} tabIndex={-1}>Import preview</h2>
        <div className="import-bulk" role="group" aria-label="Bulk import controls">
          {([
            ['update', 'Update all matching lessons'], ['skip', 'Skip all matching lessons'],
            ['auto', 'Auto-resolve safe updates'], ['reset', 'Reset selections'],
          ] as const).map(([action, label]) => <button key={action} className="button" disabled={busy} onClick={() => setChoices(current => bulkSelections(rows, action, current))}>{label}</button>)}
        </div>
        <p>Bulk updates apply safe additions to matching IDs. Review conflicts individually to replace existing material.</p>
        <dl className="import-summary" aria-label="Import summary" aria-live="polite">
          {([
            ['New lessons', summary.added], ['Selected for update', summary.updated],
            ['Exact duplicates', summary.exact], ['Possible conflicts', summary.conflicts],
            ['Skipped lessons', summary.skipped], ['Invalid entries', summary.invalid],
            ['New flashcards', summary.cards], ['New quiz questions', summary.questions],
          ] as const).map(([label, count]) => <div key={label}><dt>{label}</dt><dd>{count}</dd></div>)}
        </dl>
        <label className="check-label"><input type="checkbox" checked={issuesOnly} onChange={event => { setIssuesOnly(event.target.checked); setPreviewLimit(60) }} /> Show conflicts and invalid entries</label>
        {visibleRows.length === 0 && <p>No conflicts or invalid entries.</p>}
        {visibleRows.slice(0, previewLimit).map(row => <ImportPreviewRow key={row.index} row={row} choice={choices[row.index] ?? 'skip'} disabled={busy} setChoice={choice => setChoices(current => ({ ...current, [row.index]: choice }))} />)}
        {visibleRows.length > previewLimit && <button className="button" onClick={() => setPreviewLimit(previewLimit + 60)}>Show more entries ({previewLimit} of {visibleRows.length})</button>}
        {plan.error && <Notice error>{plan.error}</Notice>}
        <div className="import-confirmation">
          <p>{summary.updated} existing updated · {summary.added} new · {summary.cards} cards added · {summary.questions} questions added · {summary.separate} overlaps imported separately</p>
          <div className="actions">
            <button className="button primary" disabled={busy || Boolean(plan.error) || !plan.changes.length} onClick={() => void confirmImport()}>Confirm import</button>
            <button className="button" disabled={busy} onClick={() => setRows(undefined)}>Cancel import</button>
          </div>
          {error && <p className="error-text" role="alert">{error}</p>}
        </div>
      </section>}
    </>}
  </>
}
function ImportPreviewRow({ row, choice, disabled, setChoice }: { row: ReviewedRow; choice: ImportChoice; disabled: boolean; setChoice: (choice: ImportChoice) => void }) {
  const [open, setOpen] = useState(false)
  const { update, comparison, lesson } = row
  const original = update?.original ?? comparison
  const separate = lesson && row.match?.id !== lesson.id
  return <div className="preview-row">
    <div><strong>{row.label}</strong> <span className="pill">{{ new: 'New', exact: 'Exact duplicate · skipped', possible: 'Possible conflict', safe: 'Safe update', invalid: 'Invalid' }[row.status]}</span></div>
    {row.issue && <p className="error-text">{row.issue}</p>}
    {(row.status === 'safe' || row.status === 'possible') && <>
      {update && <p>{update.additions.cards} new flashcards · {update.additions.questions} new quiz questions{update.bodyChanged ? ' · Lesson body differs' : ''}</p>}
      {original && lesson && <details onToggle={event => setOpen(event.currentTarget.open)}>
        <summary>Compare with {original.title}{row.batchMatch ? ' in this batch' : ''}</summary>
        {open && <>
          {original.id !== lesson.id && <p>Different lesson IDs. Review whether these describe the same lesson.</p>}
          {(update?.bodyChanged || comparison) && <div className="two-column compare">
            <div><h4>Existing lesson body</h4><MarkdownBody>{original.contentMarkdown}</MarkdownBody></div>
            <div><h4>Incoming lesson body</h4><MarkdownBody>{lesson.contentMarkdown}</MarkdownBody></div>
          </div>}
          {update?.differences.map(difference => <div className="preview-row" key={difference.label}>
            <strong>{difference.label} · {difference.conflict ? 'Replacement requires review' : 'Safe addition'}</strong>
            <div className="two-column compare">
              <div><h4>Existing</h4><pre>{displayValue(difference.before)}</pre></div>
              <div><h4>Incoming result</h4><pre>{displayValue(difference.after)}</pre></div>
            </div>
          </div>)}
          {update && row.status === 'possible' && <button className="button" aria-pressed={choice === 'update'} disabled={disabled} onClick={() => setChoice('update')}>Use reviewed update</button>}
        </>}
      </details>}
      <label>Resolution<select value={choice} disabled={disabled} onChange={event => setChoice(event.target.value as ImportChoice)}>
        <option value="skip">Skip</option>
        {update?.canMerge && <option value="merge">Apply safe additions only</option>}
        {separate && <option value="separate">Import as a separate lesson</option>}
        {choice === 'update' && <option value="update">Use reviewed update</option>}
      </select></label>
    </>}
  </div>
}

function displayValue(value: unknown) {
  if (value === undefined) return 'None'
  return typeof value === 'string' ? value || 'Empty' : JSON.stringify(value, null, 2)
}

function TemplateButton() {
  const [copied, setCopied] = useState(false)
  return <button className="button" onClick={async () => {
    try { await navigator.clipboard.writeText(JSON.stringify(TEMPLATE, null, 2)); setCopied(true) }
    catch { downloadJson('curiosity-lesson-template.json', TEMPLATE) }
  }}><FileJson size={17} />{copied ? 'Template copied' : 'Copy JSON template'}</button>
}

export function Editor({ categories, initial, existing = false, done, back }: Omit<Props, 'initial'> & { initial?: Partial<Lesson> }) {
  const [form, setForm] = useState<Partial<Lesson>>(() => ({
    id: uid(), schemaVersion: 1, type: 'quick', category: CATEGORIES[0], title: '', summary: '',
    contentMarkdown: '', tags: [], keyTakeaways: [], flashcards: [], quizQuestions: [], sources: [], ...initial,
  }))
  const [previewing, setPreviewing] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  function field<K extends keyof Lesson>(key: K, value: Lesson[K]) { setForm(current => ({ ...current, [key]: value })) }
  const flashcards = form.flashcards ?? []
  const questions = form.quizQuestions ?? []
  const sources = form.sources ?? []
  const updateCard = (index: number, patch: Partial<Lesson['flashcards'][number]>) => field('flashcards', flashcards.map((item, i) => i === index ? { ...item, ...patch } : item))
  const updateQuestion = (index: number, patch: Partial<Lesson['quizQuestions'][number]>) => field('quizQuestions', questions.map((item, i) => i === index ? { ...item, ...patch } : item))
  const updateSource = (index: number, patch: Partial<Lesson['sources'][number]>) => field('sources', sources.map((item, i) => i === index ? { ...item, ...patch } : item))
  async function save(draft: boolean) {
    setError(''); setMessage(''); setBusy(true)
    try {
      if (draft) {
        await saveRecord('drafts', { id: form.id!, updatedAt: now(), lesson: form })
        setMessage('Draft saved on this device.')
      } else {
        const result = lessonSchema.safeParse(form)
        if (!result.success) throw new Error(result.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`).join(' · '))
        await saveLesson(result.data, form.id)
        done(result.data.id)
      }
    } catch (reason) { setError(errorText(reason)) } finally { setBusy(false) }
  }
  return <form className="panel stack editor" onSubmit={event => { event.preventDefault(); void save(false) }}>
    <label>Title<input required value={form.title} onChange={event => field('title', event.target.value)} /></label>
    <label>Subtitle<input value={form.subtitle ?? ''} onChange={event => field('subtitle', event.target.value)} /></label>
    <div className="three-column">
      <label>Lesson type<select value={form.type} onChange={event => field('type', event.target.value as Lesson['type'])}><option value="quick">Quick Curiosity</option><option value="deep">Deep Curiosity</option></select></label>
      <label>Category<select value={form.category} onChange={event => field('category', event.target.value)}>{[...new Set([...categories, form.category ?? CATEGORIES[0]])].map(value => <option key={value}>{value}</option>)}</select></label>
      <label>Subcategory<input value={form.subcategory ?? ''} onChange={event => field('subcategory', event.target.value)} /></label>
    </div>
    <div className="three-column">
      <label>Difficulty<select value={form.difficulty ?? ''} onChange={event => field('difficulty', (event.target.value || undefined) as Lesson['difficulty'])}><option value="">Unspecified</option>{DIFFICULTIES.map(value => <option key={value}>{value}</option>)}</select></label>
      <label>Reading time in minutes<input type="number" min="0.5" step="0.5" value={form.estimatedReadingMinutes ?? ''} onChange={event => field('estimatedReadingMinutes', event.target.value ? Number(event.target.value) : undefined)} /></label>
      <label>Original publication date<input type="date" value={form.originalPublicationDate ?? ''} onChange={event => field('originalPublicationDate', event.target.value || undefined)} /></label>
    </div>
    <label>Tags <small>Comma separated</small><input defaultValue={form.tags?.join(', ')} onChange={event => field('tags', event.target.value.split(',').map(value => value.trim()).filter(Boolean))} /></label>
    <label>Related topics <small>Comma separated</small><input defaultValue={form.relatedTopics?.join(', ')} onChange={event => field('relatedTopics', event.target.value.split(',').map(value => value.trim()).filter(Boolean))} /></label>
    <label>Summary<textarea rows={3} value={form.summary} onChange={event => field('summary', event.target.value)} /></label>
    <div className="section-heading"><h2>Lesson content</h2><button className="button small" type="button" onClick={() => setPreviewing(!previewing)}>{previewing ? 'Edit Markdown' : 'Preview Markdown'}</button></div>
    {previewing ? <MarkdownBody>{form.contentMarkdown || 'Nothing to preview yet.'}</MarkdownBody> : <textarea aria-label="Lesson content" required rows={12} value={form.contentMarkdown} onChange={event => field('contentMarkdown', event.target.value)} />}
    <label>Key takeaways <small>One per line</small><textarea rows={3} defaultValue={form.keyTakeaways?.join('\n')} onChange={event => field('keyTakeaways', event.target.value.split('\n').map(value => value.trim()).filter(Boolean))} /></label>
    <div className="section-heading"><h2>Flashcards</h2><button className="button small" type="button" onClick={() => field('flashcards', [...flashcards, { id: uid(), question: '', answer: '' }])}><Plus size={15} /> Add flashcard</button></div>
    {flashcards.map((card, index) => <fieldset key={card.id} className="field-group"><legend>Flashcard {index + 1}</legend>
      <label>Question<input value={card.question} onChange={event => updateCard(index, { question: event.target.value })} /></label>
      <label>Answer<textarea rows={2} value={card.answer} onChange={event => updateCard(index, { answer: event.target.value })} /></label>
      <label>Explanation<input value={card.explanation ?? ''} onChange={event => updateCard(index, { explanation: event.target.value })} /></label>
      <button className="button small" type="button" onClick={() => field('flashcards', flashcards.filter(item => item.id !== card.id))}><Trash2 size={15} /> Remove flashcard</button>
    </fieldset>)}
    <div className="section-heading"><h2>Quiz questions</h2><button className="button small" type="button" onClick={() => field('quizQuestions', [...questions, { id: uid(), question: '', options: ['', ''], correctAnswer: '', explanation: '', type: 'multiple-choice' }])}><Plus size={15} /> Add question</button></div>
    {questions.map((question, index) => <fieldset key={question.id} className="field-group"><legend>Question {index + 1}</legend>
      <label>Question<input value={question.question} onChange={event => updateQuestion(index, { question: event.target.value })} /></label>
      <label>Question type<select value={question.type} onChange={event => {
        const type = event.target.value as typeof question.type
        updateQuestion(index, { type, ...(type === 'true-or-false' ? { options: ['True', 'False'], correctAnswer: 'True' } : {}) })
      }}><option value="multiple-choice">Multiple choice</option><option value="true-or-false">True or false</option></select></label>
      {question.type === 'multiple-choice' && <label>Answer options <small>One per line</small><textarea rows={3} value={question.options.join('\n')} onChange={event => updateQuestion(index, { options: event.target.value.split('\n') })} /></label>}
      <label>Correct answer<select value={question.correctAnswer} onChange={event => updateQuestion(index, { correctAnswer: event.target.value })}><option value="">Choose an answer</option>{question.options.map((value, optionIndex) => value && <option key={optionIndex}>{value}</option>)}</select></label>
      <label>Explanation<textarea rows={2} value={question.explanation} onChange={event => updateQuestion(index, { explanation: event.target.value })} /></label>
      <button className="button small" type="button" onClick={() => field('quizQuestions', questions.filter(item => item.id !== question.id))}><Trash2 size={15} /> Remove question</button>
    </fieldset>)}
    <div className="section-heading"><h2>Sources</h2><button className="button small" type="button" onClick={() => field('sources', [...sources, { title: '' }])}><Plus size={15} /> Add source</button></div>
    {sources.map((source, index) => <fieldset key={index} className="field-group"><legend>Source {index + 1}</legend>
      <label>Title<input value={source.title} onChange={event => updateSource(index, { title: event.target.value })} /></label>
      <label>Author or organization<input value={source.author ?? ''} onChange={event => updateSource(index, { author: event.target.value })} /></label>
      <label>URL<input type="url" value={source.url ?? ''} onChange={event => updateSource(index, { url: event.target.value || undefined })} /></label>
      <label>Publication date<input type="date" value={source.publicationDate ?? ''} onChange={event => updateSource(index, { publicationDate: event.target.value || undefined })} /></label>
      <button className="button small" type="button" onClick={() => field('sources', sources.filter((_, i) => i !== index))}><Trash2 size={15} /> Remove source</button>
    </fieldset>)}
    {message && <Notice>{message}</Notice>}{error && <Notice error>{error}</Notice>}
    <div className="actions"><button className="button primary" disabled={busy}><Save size={18} />{existing ? 'Save changes' : 'Save curiosity'}</button><button type="button" className="button" disabled={busy} onClick={() => void save(true)}>Save draft</button>
      {initial && !existing && <button className="button" type="button" onClick={async () => { if (window.confirm('Discard this saved draft?')) { await removeDraft(form.id!); back() } }}>Discard draft</button>}
    </div>
  </form>
}

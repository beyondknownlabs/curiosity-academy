import { MarkdownBody } from './MarkdownBody'
import { useState } from 'react'
import { ClipboardPaste, FileJson, FileUp, Pencil, Plus, Save, Trash2 } from 'lucide-react'
import { applyImport, getCatalog, getLesson, removeDraft, saveLesson, saveRecord } from './database'
import { importChanges, previewImport, type ImportChoice, type ImportRow } from './importer'
import { CATEGORIES, DIFFICULTIES, TEMPLATE, lessonSchema, now, uid, type Lesson } from './model'
import { Back, Notice, Title, downloadJson, errorText } from './components'

type Props = { back: () => void; categories: string[]; initial?: Partial<Lesson>; existing?: boolean; done: (id: string) => void }
export function Add({ back, categories, initial, existing, done }: Props) {
  const [tab, setTab] = useState(initial ? 'manual' : 'paste')
  const [raw, setRaw] = useState('')
  const [rows, setRows] = useState<ImportRow[]>()
  const [choices, setChoices] = useState<Record<number, ImportChoice>>({})
  const [originals, setOriginals] = useState<Record<number, Lesson>>({})
  const [report, setReport] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [filename, setFilename] = useState('')
  const [issuesOnly, setIssuesOnly] = useState(false)
  const [previewLimit, setPreviewLimit] = useState(60)
  const visibleRows = rows?.filter(row => !issuesOnly || row.status === 'invalid' || row.status === 'possible') ?? []
  async function preview(text: string) {
    setError(''); setReport(''); setRows(undefined); setChoices({}); setOriginals({}); setIssuesOnly(false); setPreviewLimit(60); setBusy(true)
    try {
      const next = previewImport(text, await getCatalog())
      const matches = await Promise.all(next.filter(row => row.match && !row.batchMatch && row.status === 'possible').map(async row => [row.index, await getLesson(row.match!.id)] as const))
      setOriginals(Object.fromEntries(matches.filter((item): item is readonly [number, Lesson] => Boolean(item[1]))))
      setRows(next)
    } catch (reason) { setError(errorText(reason)) } finally { setBusy(false) }
  }
  async function confirmImport() {
    if (!rows) return
    setBusy(true); setError('')
    try {
      const changes = importChanges(rows, choices, originals)
      const updated = changes.filter(change => change.target).length
      const issues = rows.flatMap(row => row.issue ? [`${row.label}: ${row.issue}`] : [])
      const added = changes.length - updated
      const skipped = rows.length - changes.length - issues.length
      await applyImport(changes, { id: uid(), at: now(), added, updated, skipped, invalid: issues.length, issues })
      setReport(`${added} added · ${updated} updated · ${skipped} skipped · ${issues.length} invalid. Details are in Import history.`)
      setRows(undefined)
    } catch (reason) { setError(errorText(reason)) } finally { setBusy(false) }
  }
  return <>
    <Back onClick={back} />
    <Title title={existing ? 'Edit curiosity' : 'Add Curiosity'} detail="Bring something worth remembering into your library." />
    {!initial && <div className="segmented" aria-label="Add method">
      {[['paste', 'Paste JSON', ClipboardPaste], ['file', 'Import file', FileUp], ['manual', 'Create manually', Pencil]].map(([key, label, Icon]) => {
        const MethodIcon = Icon as typeof Pencil
        return <button key={String(key)} aria-pressed={tab === key} onClick={() => { setTab(String(key)); setRows(undefined); setError(''); setReport('') }}><MethodIcon size={17} />{String(label)}</button>
      })}
    </div>}
    {tab === 'manual' ? <Editor initial={initial} existing={existing} categories={categories} done={done} back={back} /> : <>
      <section className="panel stack">
        {tab === 'paste' ? <>
          <label htmlFor="json-input">Lesson or batch JSON</label>
          <textarea id="json-input" className="code-input" rows={9} value={raw} onChange={event => { setRaw(event.target.value); setRows(undefined) }} placeholder="Paste JSON here. Markdown code fences are accepted." />
          <div className="actions"><button className="button primary" disabled={busy || !raw.trim()} onClick={() => void preview(raw)}>Validate and preview</button><TemplateButton /></div>
        </> : <>
          <label htmlFor="lesson-file">Choose a JSON file</label>
          <input id="lesson-file" type="file" accept=".json,application/json" onChange={async event => {
            const file = event.target.files?.[0]
            if (!file) return
            setFilename(file.name)
            try { await preview(await file.text()) } catch (reason) { setError(errorText(reason)) }
            event.target.value = ''
          }} disabled={busy} />
          {filename && <small>{filename}</small>}<TemplateButton />
        </>}
      </section>
      {error && <Notice error>{error}</Notice>}{report && <Notice>{report}</Notice>}
      {rows && <section className="panel stack">
        <h2>Import preview</h2>
        <p>{rows.filter(row => row.status === 'new').length} new · {rows.filter(row => row.status === 'exact' || row.status === 'possible').length} duplicates or overlaps · {rows.filter(row => row.status === 'invalid').length} invalid</p>
        <label className="check-label"><input type="checkbox" checked={issuesOnly} onChange={event => { setIssuesOnly(event.target.checked); setPreviewLimit(60) }} /> Show invalid entries and possible overlaps</label>
        <div className="preview-list">{visibleRows.slice(0, previewLimit).map(row => <div className="preview-row" key={row.index}>
          <div><strong>{row.label}</strong> <span className="pill">{{ new: 'New', exact: 'Exact duplicate · skipped', possible: 'Possible overlap', invalid: 'Invalid' }[row.status]}</span></div>
          {row.issue && <p className="error-text">{row.issue}</p>}
          {row.match && row.status === 'possible' && <>
            <details><summary>Compare with {row.match.title}{row.batchMatch ? ' in this batch' : ''}</summary>
              <div className="two-column compare"><div><h4>Existing</h4><p>{row.match.title}</p><p>{row.match.summary}</p>{originals[row.index] && <MarkdownBody>{originals[row.index].contentMarkdown}</MarkdownBody>}</div>
              <div><h4>Incoming</h4><p>{row.lesson!.title}</p><p>{row.lesson!.summary}</p><MarkdownBody>{row.lesson!.contentMarkdown}</MarkdownBody></div></div>
            </details>
            <label>Resolution<select value={choices[row.index] ?? 'skip'} onChange={event => setChoices({ ...choices, [row.index]: event.target.value as ImportChoice })}>
              <option value="skip">Skip</option><option value="separate">Import as a separate lesson</option>{originals[row.index] && <option value="update">Update existing lesson</option>}
            </select></label>
          </>}
        </div>)}</div>
        {visibleRows.length > previewLimit && <button className="button" onClick={() => setPreviewLimit(previewLimit + 60)}>Show more entries ({previewLimit} of {visibleRows.length})</button>}
        <div className="actions"><button className="button primary" disabled={busy} onClick={() => void confirmImport()}>Confirm import</button><button className="button" disabled={busy} onClick={() => setRows(undefined)}>Cancel import</button></div>
      </section>}
    </>}
  </>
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

import { useEffect, useState } from 'react'
import { Archive, ArrowDownToLine, Database as DatabaseIcon, FileUp, HardDrive, Info, Moon, RotateCcw, Share, Smartphone, Target } from 'lucide-react'
import { fullBackup, mergeConflicts, records, reset, restore, saveRecord, snapshots, updatePreferences, type Conflict } from './database'
import { parseBackup, readJson, VERSION, uid, preferenceSchema, type Backup, type Dataset, type Preferences } from './model'
import { Back, Confirm, Empty, Notice, Title, downloadJson, errorText, formatDate, useStored } from './components'

export async function exportEducation() {
  downloadJson('curiosity-academy-lessons.json', { format: 'curiosity-academy-batch', schemaVersion: 1, lessons: await records('lessons') })
}

export function Settings({ preferences, categories, backup, add, imports }: { preferences: Preferences; categories: string[]; backup: () => void; add: () => void; imports: () => void }) {
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [confirmReset, setConfirmReset] = useState(false)
  const [busy, setBusy] = useState(false)
  const [storage, setStorage] = useState('')
  const [category, setCategory] = useState('')
  const [parent, setParent] = useState('')
  async function setting<K extends keyof Preferences>(key: K, value: Preferences[K]) {
    setError('')
    const candidate = preferenceSchema.safeParse({ ...preferences, [key]: value })
    if (!candidate.success) { setError(candidate.error.issues.map(issue => issue.message).join(' · ')); return }
    try { await updatePreferences({ [key]: value }) } catch (reason) { setError(errorText(reason)) }
  }
  async function storageInfo(request = false) {
    try {
      const storageManager = navigator.storage
      const persistent = request ? await storageManager?.persist?.() : await storageManager?.persisted?.()
      const estimate = await storageManager?.estimate?.()
      setStorage(`${persistent ? 'Persistent storage granted.' : 'Persistent storage has not been granted.'}${estimate?.usage !== undefined ? ` Browser storage estimate: ${Math.round(estimate.usage / 1024)} KB.` : ''}`)
    } catch (reason) { setError(errorText(reason)) }
  }
  useEffect(() => { void storageInfo() }, [])
  return <>
    <Title title="Settings" detail="Make Curiosity Academy your own." />
    {error && <Notice error>{error}</Notice>}{message && <Notice>{message}</Notice>}
    <section className="panel stack settings-panel"><h2><Moon size={20} /> Appearance</h2>
      <div className="segmented">{(['system', 'dark', 'light'] as const).map(theme => <button key={theme} aria-pressed={preferences.theme === theme} onClick={() => void setting('theme', theme)}>{{ system: 'Follow system', dark: 'Dark', light: 'Light' }[theme]}</button>)}</div>
      <label>Reading text size <output>{preferences.textSize} px</output><input type="range" min={14} max={32} value={preferences.textSize} onChange={event => void setting('textSize', Number(event.target.value))} /></label>
      <label className="check-label"><input type="checkbox" checked={preferences.reduceMotion} onChange={event => void setting('reduceMotion', event.target.checked)} /> Reduce animations</label>
    </section>
    <section className="panel stack settings-panel"><h2><Target size={20} /> Learning preferences</h2>
      <div className="two-column">
        <label>Daily reading goal<input key={preferences.dailyReading} type="number" min={1} defaultValue={preferences.dailyReading} onBlur={event => void setting('dailyReading', Number(event.target.value))} /></label>
        <label>Daily flashcard target<input key={preferences.dailyCards} type="number" min={1} defaultValue={preferences.dailyCards} onBlur={event => void setting('dailyCards', Number(event.target.value))} /></label>
        <label>Preferred quiz length<select value={preferences.quizLength} onChange={event => void setting('quizLength', Number(event.target.value) as Preferences['quizLength'])}><option>5</option><option>10</option><option>20</option></select></label>
        <label>Learning timezone<input key={preferences.timezone} defaultValue={preferences.timezone} onBlur={event => void setting('timezone', event.target.value.trim())} placeholder="Asia/Manila" /></label>
      </div>
    </section>
    <section className="panel stack settings-panel"><h2><DatabaseIcon size={20} /> Data management</h2>
      <div className="actions"><button className="button primary" onClick={backup}>Backup Centre &amp; restore</button><button className="button" onClick={add}>Add Curiosity</button><button className="button" onClick={imports}>Import history</button><button className="button" onClick={() => void exportEducation().catch(reason => setError(errorText(reason)))}>Export educational content</button></div>
      <h3>Categories</h3>
      <form className="category-form" onSubmit={async event => {
        event.preventDefault()
        const id = category.trim()
        if (!id || categories.some(value => value.toLowerCase() === id.toLowerCase())) { setError('Enter a new category name.'); return }
        try { await saveRecord('categories', { id, ...(parent ? { parent } : {}) }); setCategory(''); setParent(''); setError(''); setMessage(`Added ${id}.`) } catch (reason) { setError(errorText(reason)) }
      }}><label>New category<input value={category} onChange={event => setCategory(event.target.value)} required /></label><label>Parent category<select value={parent} onChange={event => setParent(event.target.value)}><option value="">None</option>{categories.map(value => <option key={value}>{value}</option>)}</select></label><button className="button">Add category</button></form>
      <h3>Storage on this device</h3>
      <p>{storage} Clearing website data or removing the installed app can erase your local library. Keep a copy of a full backup outside the app.</p>
      <div className="actions"><button className="button" onClick={() => void storageInfo(true)}><HardDrive size={16} /> Request persistent storage</button></div>
    </section>
    <section className="panel stack settings-panel"><h2><Info size={20} /> About</h2>
      <p>Curiosity Academy {VERSION} · Local reading, review, imports, and backups.</p>
      <p><Smartphone size={17} /> On iPhone, open the app in Safari, tap Share, choose Add to Home Screen, then tap Add.</p>
      <p>After the first successful load, the installed app can open your library, review cards, run quizzes, and export backups offline.</p>
      <p>Lessons and private activity live on this device. The app has no accounts, analytics, or telemetry.</p>
      <details><summary>Version history</summary><p>1.1.0 added safe bulk updates and import comparisons.</p><p>1.0.0 introduced the Curiosity Academy library, lesson imports, study sessions, progress, and local data tools.</p></details>
      <div><button className="button danger" onClick={() => setConfirmReset(true)}>Reset application</button></div>
    </section>
    {confirmReset && <Confirm title="Reset Curiosity Academy?" detail="This clears the active library, preferences, and local progress. You can export a full backup first. A recovery snapshot will also be created on this device." label="Reset local data" busy={busy} onCancel={() => setConfirmReset(false)} onConfirm={async () => {
      setBusy(true)
      try { await reset(); setConfirmReset(false); setMessage('Local data reset. A recovery snapshot is available in the Backup Centre.') } catch (reason) { setError(errorText(reason)); setConfirmReset(false) } finally { setBusy(false) }
    }} />}
  </>
}
export function ImportHistory({ back, imports }: { back: () => void; imports: Dataset['imports'] }) {
  return <><Back onClick={back}>Settings</Back><Title title="Import history" detail="Review every confirmed import and its validation report." />
    {imports.length ? <section className="panel stack">{[...imports].sort((a, b) => b.at.localeCompare(a.at)).map(item => <div className="preview-row" key={item.id}>
      <strong>{formatDate(item.at)}</strong><p>{item.added} added · {item.updated} updated · {item.skipped} skipped · {item.invalid} invalid</p>
      {item.issues.length > 0 && <details><summary>Validation details</summary><ul>{item.issues.map((issue, index) => <li key={index}>{issue}</li>)}</ul></details>}
    </div>)}</section> : <Empty icon="file" title="No confirmed imports">Import reports appear here after you confirm an import.</Empty>}
  </>
}

const fileSize = (size: number) => size > 1024 * 1024 ? `${(size / (1024 * 1024)).toFixed(2)} MB` : `${Math.ceil(size / 1024)} KB`
export function BackupCentre({ preferences, back }: { preferences: Preferences; back: () => void }) {
  const { value: history } = useStored(async () => (await records('backups')).sort((a, b) => b.at.localeCompare(a.at)), [])
  const { value: recovery } = useStored(snapshots, [])
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [shareFile, setShareFile] = useState<File>()
  const [incoming, setIncoming] = useState<Backup>()
  const [mode, setMode] = useState<'merge' | 'replace'>('merge')
  const [conflicts, setConflicts] = useState<Conflict[]>([])
  const [choices, setChoices] = useState<Record<string, 'current' | 'incoming'>>({})
  const [confirmation, setConfirmation] = useState(false)
  const [filename, setFilename] = useState('')
  async function createBackup() {
    setBusy(true); setError(''); setMessage('')
    try {
      const backup = await fullBackup()
      const timestamp = backup.exportedAt.slice(0, 16).replace('T', '-').replace(':', '')
      const { bytes, file } = downloadJson(`curiosity-academy-backup-${timestamp}.json`, backup)
      const cards = backup.data.lessons.reduce((count, lesson) => count + lesson.flashcards.length, 0)
      await saveRecord('backups', { id: uid(), at: backup.exportedAt, lessons: backup.data.lessons.length, cards, bytes })
      setShareFile(file)
      setMessage('Backup generated and handed to your browser for download. Check Files or Downloads to verify it was saved.')
    } catch (reason) { setError(errorText(reason)) } finally { setBusy(false) }
  }
  async function validate(raw: unknown, name: string) {
    setIncoming(undefined); setError(''); setMessage(''); setChoices({}); setMode('merge'); setFilename(name)
    try {
      const backup = parseBackup(raw)
      setConflicts(mergeConflicts((await fullBackup()).data, backup.data))
      setIncoming(backup)
    } catch (reason) { setError(errorText(reason)) }
  }
  async function performRestore() {
    if (!incoming) return
    setBusy(true); setError('')
    try {
      await restore(incoming, mode, choices, mode === 'merge' ? conflicts : undefined)
      setIncoming(undefined); setMessage(`Backup restored using ${mode} mode. A local snapshot preserves the previous dataset.`)
    } catch (reason) { setError(errorText(reason)) } finally { setBusy(false); setConfirmation(false) }
  }
  return <>
    <Back onClick={back}>Settings</Back>
    <Title title="Backup Centre" detail="Keep a copy of your library and learning progress." />
    {message && <Notice>{message}</Notice>}{error && <Notice error>{error}</Notice>}
    <div className="two-column">
      <section className="panel stack"><h2><ArrowDownToLine size={21} /> Create a full backup</h2><p>Download lessons, personal notes, review history, drafts, settings, and progress in a single JSON file.</p>
        <div className="actions"><button className="button primary" disabled={busy} onClick={() => void createBackup()}>Create Full Backup</button>
          {shareFile && navigator.canShare?.({ files: [shareFile] }) && <button className="button" onClick={async () => {
            try { await navigator.share({ files: [shareFile], title: 'Curiosity Academy backup' }) } catch (reason) { if (!(reason instanceof DOMException && reason.name === 'AbortError')) setError(errorText(reason)) }
          }}><Share size={16} /> Share file</button>}</div>
        <small>Last generated backup · {formatDate(history[0]?.at)}</small>
      </section>
      <section className="panel stack"><h2><Archive size={21} /> Educational content</h2><p>Export lessons, flashcards, quiz questions, and sources without your private activity or notes.</p><div><button className="button" onClick={() => void exportEducation().catch(reason => setError(errorText(reason)))}>Export Educational Content</button></div></section>
    </div>
    <section className="panel stack"><h2><FileUp size={21} /> Restore from backup</h2><label htmlFor="backup-file">Choose a full backup JSON file</label><input id="backup-file" type="file" accept=".json,application/json" disabled={busy} onChange={async event => {
      const file = event.target.files?.[0]
      if (file) try { await validate(readJson(await file.text()), file.name) } catch (reason) { setIncoming(undefined); setError(errorText(reason)) }
      event.target.value = ''
    }} />
    {incoming && <div className="stack restore-preview">
      <h3>{filename}</h3><p>Created {formatDate(incoming.exportedAt)} · App {incoming.appVersion} · Schema {incoming.schemaVersion}</p>
      <p>{incoming.data.lessons.length} lessons · {incoming.data.lessons.reduce((sum, lesson) => sum + lesson.flashcards.length, 0)} flashcards · {incoming.data.reading.length} reading records · {incoming.data.reviews.length} reviews · {incoming.data.attempts.length} quiz answers · {incoming.data.drafts.length} drafts</p>
      <div className="segmented"><button aria-pressed={mode === 'merge'} onClick={() => setMode('merge')}>Merge</button><button aria-pressed={mode === 'replace'} onClick={() => setMode('replace')}>Replace</button></div>
      {mode === 'merge' ? <><p>{conflicts.length ? `${conflicts.length} conflicting records require a choice.` : 'No conflicting record IDs found.'}</p>
        {conflicts.length > 0 && <div className="actions"><button className="button small" onClick={() => setChoices(Object.fromEntries(conflicts.map(item => [item.key, 'current'])))}>Keep all local</button><button className="button small" onClick={() => setChoices(Object.fromEntries(conflicts.map(item => [item.key, 'incoming'])))}>Use all backup records</button></div>}
        <div className="preview-list">{conflicts.map(item => <div className="preview-row" key={item.key}>
          <details><summary>{item.store} · {'title' in item.current ? item.current.title : item.id}</summary>
            <div className="two-column compare"><div><h4>Local</h4><pre>{JSON.stringify(item.current, null, 2)}</pre></div><div><h4>Backup</h4><pre>{JSON.stringify(item.incoming, null, 2)}</pre></div></div></details>
          <label>Conflict resolution<select value={choices[item.key] ?? ''} onChange={event => setChoices({ ...choices, [item.key]: event.target.value as 'current' | 'incoming' })}><option value="">Choose a version</option><option value="current">Keep local record</option><option value="incoming">Use backup record</option></select></label>
        </div>)}</div></> : <Notice>Replace clears the active dataset before restoring the selected file. <button className="text-button" disabled={busy} onClick={() => void createBackup()}>Export the current data first</button></Notice>}
      <div className="actions"><button className="button primary" disabled={busy || (mode === 'merge' && conflicts.some(item => !choices[item.key]))} onClick={() => mode === 'replace' ? setConfirmation(true) : void performRestore()}>{mode === 'replace' ? 'Continue to replace' : 'Confirm merge'}</button><button className="button" disabled={busy} onClick={() => setIncoming(undefined)}>Cancel restore</button></div>
    </div>}</section>
    {confirmation && <Confirm title="Replace all local data?" detail="The selected backup will become the active dataset. A local recovery snapshot will preserve the previous data on this device." label="Replace local data" busy={busy} onCancel={() => setConfirmation(false)} onConfirm={() => void performRestore()} />}
    <section className="panel stack"><h2>Backup history</h2>
      {history.length ? <div className="preview-list">{history.map(item => <div className="preview-row" key={item.id}><strong>{formatDate(item.at)}</strong><p>{item.lessons} lessons · {item.cards} flashcards · {fileSize(item.bytes)} · File generated</p></div>)}</div> : <p>No full backups have been generated yet.</p>}
    </section>
    <section className="panel stack"><h2><RotateCcw size={20} /> Local recovery snapshots</h2>
      <p>Recent snapshots are kept on this device. Keep external backups for recovery if browser storage is cleared.</p>
      {recovery.length ? recovery.map(item => <div className="preview-row" key={item.id}><strong>{item.reason}</strong><p>{formatDate(item.at)} · {item.backup.data.lessons.length} lessons</p><div className="actions"><button className="button small" onClick={() => void validate(item.backup, item.reason)}>Preview snapshot</button><button className="button small" onClick={() => downloadJson(`curiosity-academy-recovery-${item.at.slice(0, 10)}.json`, item.backup)}>Download snapshot</button></div></div>) : <p>No local snapshots yet.</p>}
    </section>
    <section className="panel stack"><h2>Backup reminders</h2><p>Reminders appear in the app. They use your most recent generated backup date.</p>
      <label>Reminder interval<select value={preferences.backupInterval} onChange={async event => {
        try { await updatePreferences({ backupInterval: Number(event.target.value) }) } catch (reason) { setError(errorText(reason)) }
      }}><option value="0">Off</option><option value="7">Every week</option><option value="14">Every two weeks</option><option value="30">Every month</option><option value="90">Every three months</option></select></label>
      <small>Backup file format 1 · Application {VERSION}</small>
    </section>
  </>
}

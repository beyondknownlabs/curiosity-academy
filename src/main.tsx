import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Atom, BarChart3, BookOpen, Brain, Compass, Download, Settings2, WifiOff, X } from 'lucide-react'
import { DEFAULTS, CATEGORIES, fingerprint, type Lesson } from './model'
import { getCatalog, records } from './database'
import { Discover, Library, type LibrarySelection } from './Library'
import { Notice, useStored } from './components'
import './style.css'

const Add = lazy(() => import('./Add').then(module => ({ default: module.Add })))

const Reader = lazy(() => import('./Reader').then(module => ({ default: module.Reader })))

const Review = lazy(() => import('./Review').then(module => ({ default: module.Review })))

const Progress = lazy(() => import('./Progress').then(module => ({ default: module.Progress })))

const BackupCentre = lazy(() => import('./Settings').then(module => ({ default: module.BackupCentre })))

const ImportHistory = lazy(() => import('./Settings').then(module => ({ default: module.ImportHistory })))

const Settings = lazy(() => import('./Settings').then(module => ({ default: module.Settings })))

const tabs = [
  ['discover', 'Discover', Compass], ['library', 'Library', BookOpen], ['review', 'Review', Brain],
  ['progress', 'Progress', BarChart3], ['settings', 'Settings', Settings2],
] as const
type Tab = typeof tabs[number][0]
type Overlay = { type: 'add'; lesson?: Partial<Lesson>; existing?: boolean; returnTo?: string } |
  { type: 'reader'; id: string } | { type: 'backup' } | { type: 'imports' }

function App() {
  const [tab, setTab] = useState<Tab>('discover')
  const [overlay, setOverlay] = useState<Overlay>()
  const [selection, setSelection] = useState<LibrarySelection>({})
  const [version, setVersion] = useState(0)
  const [review, setReview] = useState<{ selectedLesson?: string; quizFirst?: boolean }>({})
  const [online, setOnline] = useState(navigator.onLine)
  const [at, setAt] = useState(() => new Date().toISOString())
  const { needRefresh: [update], offlineReady: [offlineReady, setOfflineReady], updateServiceWorker } = useRegisterSW()
  const catalog = useStored(getCatalog, [], [], ['lessons'])
  const pref = useStored(() => records('preferences'), [], [], ['preferences'])
  const readings = useStored(() => records('reading'), [], [], ['reading'])
  const categories = useStored(() => records('categories'), [], [], ['categories'])
  const schedules = useStored(() => records('schedules'), [], [], ['schedules'])
  const drafts = useStored(() => records('drafts'), [], [tab, overlay?.type], ['drafts'])
  const backups = useStored(() => records('backups'), [], [], ['backups'])
  const imports = useStored(() => overlay?.type === 'imports' ? records('imports') : Promise.resolve([]), [], [overlay?.type], ['imports'])
  const preferences = pref.value[0] ?? DEFAULTS
  const reading = useMemo(() => new Map(readings.value.map(record => [record.id, record])), [readings.value])
  const categoryNames = useMemo(() => [...new Set([...CATEGORIES, ...categories.value.map(category => category.id), ...catalog.value.map(entry => entry.category)])], [categories.value, catalog.value])
  const active = useMemo(() => catalog.value.filter(entry => !reading.get(entry.id)?.archived), [catalog.value, reading])
  const due = useMemo(() => {
    const lookup = new Map(schedules.value.map(schedule => [schedule.id, schedule]))
    let count = 0
    for (const entry of active) for (const key of entry.cardKeys) {
      const schedule = lookup.get(key.id)
      if (!schedule || fingerprint(schedule.signature) !== key.signature || schedule.due <= at) count += 1
    }
    return count
  }, [active, schedules.value, at])
  const lastBackup = useMemo(() => backups.value.map(backup => backup.at).sort().at(-1), [backups.value])
  const reminder = preferences.backupInterval > 0 && (lastBackup ? Date.now() - Date.parse(lastBackup) >= preferences.backupInterval * 86_400_000 : catalog.value.length > 0)
  const dbError = [catalog, pref, readings, categories, schedules, drafts, backups, imports].find(result => result.error)?.error
  useEffect(() => {
    const updateOnline = () => setOnline(navigator.onLine)
    const timer = window.setInterval(() => setAt(new Date().toISOString()), 30_000)
    window.addEventListener('online', updateOnline); window.addEventListener('offline', updateOnline)
    return () => { window.clearInterval(timer); window.removeEventListener('online', updateOnline); window.removeEventListener('offline', updateOnline) }
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = preferences.theme
    document.documentElement.dataset.motion = preferences.reduceMotion ? 'reduced' : 'normal'
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const setColor = () => document.querySelector('meta[name="theme-color"]')?.setAttribute('content', preferences.theme === 'dark' || (preferences.theme === 'system' && media.matches) ? '#111827' : '#f8fafc')
    setColor()
    media.addEventListener('change', setColor)
    return () => media.removeEventListener('change', setColor)
  }, [preferences.theme, preferences.reduceMotion])
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const keyboard = () => {
      const editing = document.activeElement instanceof HTMLElement && document.activeElement.matches('textarea, input:not([type=checkbox]):not([type=file]):not([type=range])')
      document.documentElement.dataset.keyboard = editing && window.innerHeight - viewport.height > 125 ? 'open' : 'closed'
    }
    viewport.addEventListener('resize', keyboard)
    document.addEventListener('focusin', keyboard)
    document.addEventListener('focusout', keyboard)
    return () => {
      viewport.removeEventListener('resize', keyboard)
      document.removeEventListener('focusin', keyboard)
      document.removeEventListener('focusout', keyboard)
    }
  }, [])
  useEffect(() => { window.scrollTo(0, 0) }, [tab, overlay, version])
  useEffect(() => {
    if (!offlineReady) return
    const timeout = window.setTimeout(() => setOfflineReady(false), 6000)
    return () => window.clearTimeout(timeout)
  }, [offlineReady, setOfflineReady])
  const go = (next: Tab) => {
    setOverlay(undefined)
    if (next === 'library') setSelection({})
    if (next === 'review') setReview({})
    setVersion(current => current + 1)
    setTab(next)
  }
  const library = (next?: LibrarySelection) => { go('library'); setSelection(next ?? {}) }
  const open = (id: string) => setOverlay({ type: 'reader', id })
  const add = () => setOverlay({ type: 'add' })
  const backup = () => setOverlay({ type: 'backup' })
  const close = () => setOverlay(undefined)
  const edit = (lesson: Lesson) => setOverlay({ type: 'add', lesson, existing: true, returnTo: lesson.id })
  const learn = (selectedLesson: string, quizFirst: boolean) => { go('review'); setReview({ selectedLesson, quizFirst }) }
  const shared = { entries: catalog.value, reading, categories: categoryNames, open, add }
  return <>
    <header className="app-header"><div className="header-inner">
      <button className="brand" aria-label="Curiosity Academy home" onClick={() => go('discover')}><span className="brand-mark"><Atom size={23} /></span><span>Curiosity <strong>Academy</strong></span></button>
      <div className="header-actions">{!online && <span className="offline"><WifiOff size={17} /> Offline</span>}<button className="header-backup" onClick={backup} aria-label="Open Backup Centre"><Download size={18} /><span>Backups</span></button></div>
    </div></header>
    <main id="main" className="app-main">
      {dbError && <Notice error>Local data could not be opened. {dbError}</Notice>}
      {!overlay && update && tab !== 'review' && <Notice>A new version is ready. <button className="text-button" onClick={() => void updateServiceWorker(true)}>Update now</button></Notice>}
      {!overlay && offlineReady && <div className="notice between" role="status">Curiosity Academy is ready to use offline. <button className="icon-button" aria-label="Dismiss offline notice" onClick={() => setOfflineReady(false)}><X size={17} /></button></div>}
      <Suspense fallback={<Notice>Opening Curiosity Academy…</Notice>}>
      {!overlay && tab === 'discover' && <>
        <Discover {...shared} library={library} backup={backup} lastBackup={lastBackup} due={due} review={() => go('review')} />
        {reminder && <Notice>{lastBackup ? 'Your next manual backup is due.' : 'Generate your first backup to protect your library.'} <button className="text-button" onClick={backup}>Open Backup Centre</button></Notice>}
      </>}
      {tab === 'library' && <div className="screen" hidden={Boolean(overlay)}><Library key={version} {...shared} selection={selection} drafts={drafts.value} editDraft={lesson => setOverlay({ type: 'add', lesson, existing: catalog.value.some(entry => entry.id === lesson.id) })} /></div>}
      {tab === 'review' && <div className="screen" hidden={Boolean(overlay)}><Review key={version} entries={active} categories={categoryNames} preferences={preferences} {...review} open={open} /></div>}
      {!overlay && tab === 'progress' && <Progress entries={active} reading={reading} preferences={preferences} due={due} />}
      {!overlay && tab === 'settings' && <Settings preferences={preferences} categories={categoryNames} backup={backup} add={add} imports={() => setOverlay({ type: 'imports' })} />}
      {overlay?.type === 'reader' && <Reader key={overlay.id} id={overlay.id} back={close} backLabel={tabs.find(item => item[0] === tab)?.[1] ?? 'Back'} open={open} edit={edit} learn={learn} entries={catalog.value} preferences={preferences} />}
      {overlay?.type === 'add' && <Add back={() => overlay.returnTo ? open(overlay.returnTo) : close()} categories={categoryNames} initial={overlay.lesson} existing={overlay.existing} done={open} />}
      {overlay?.type === 'backup' && <BackupCentre preferences={preferences} back={close} />}
      {overlay?.type === 'imports' && <ImportHistory back={close} imports={imports.value} />}
      </Suspense>
    </main>
    <nav className="bottom-nav" aria-label="Main navigation"><div className="nav-inner">{tabs.map(([key, label, Icon]) => <button key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => go(key)}><Icon size={22} strokeWidth={tab === key ? 2.2 : 1.75} /><span>{label}</span></button>)}</div></nav>
  </>
}

createRoot(document.getElementById('root')!).render(<App />)

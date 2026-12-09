import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, Bookmark, BookOpen, Check, ChevronRight, Clock3, FileJson, Plus, Sparkles } from 'lucide-react'
import { subscribe, type Entry } from './database'
import type { Reading, StoreName } from './model'

export function useStored<T>(load: () => Promise<T>, initial: T, deps: readonly unknown[] = [], stores?: StoreName[]) {
  const [value, setValue] = useState(initial)
  const [error, setError] = useState('')
  useEffect(() => {
    let mounted = true
    let revision = 0
    const refresh = () => {
      const current = ++revision
      void load().then(next => {
        if (mounted && current === revision) { setValue(next); setError('') }
      }).catch(reason => { if (mounted && current === revision) setError(errorText(reason)) })
    }
    const unsubscribe = subscribe(keys => { if (!stores || !keys || keys.some(key => stores.includes(key))) refresh() })
    refresh()
    return () => { mounted = false; unsubscribe() }
    // The caller supplies the dependencies used by its loader.
  }, deps)
  return { value, error }
}
export const errorText = (reason: unknown) => reason instanceof Error ? reason.message : String(reason)
export const formatDate = (value?: string) => value ? new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Never'
export function downloadJson(filename: string, data: unknown) {
  const json = JSON.stringify(data, null, 2)
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
  return { bytes: blob.size, file: new File([blob], filename, { type: 'application/json' }) }
}
export const slug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'lesson'

export function Title({ title, detail, action }: { title: string; detail?: string; action?: ReactNode }) {
  return <div className="section-title"><div><h1>{title}</h1>{detail && <p>{detail}</p>}</div>{action}</div>
}
export function Back({ onClick, children = 'Back' }: { onClick: () => void; children?: ReactNode }) {
  return <button className="back" onClick={onClick}><ArrowLeft size={17} />{children}</button>
}
export function Notice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return <div className={`notice ${error ? 'error' : ''}`} role={error ? 'alert' : 'status'}>{children}</div>
}
export function Empty({ title, children, action, icon = 'book' }: { title: string; children: ReactNode; action?: ReactNode; icon?: 'book' | 'spark' | 'file' }) {
  const Icon = { book: BookOpen, spark: Sparkles, file: FileJson }[icon]
  return <div className="empty"><span className="empty-icon"><Icon size={24} /></span><h3>{title}</h3><p>{children}</p>{action}</div>
}
export function AddButton({ onClick }: { onClick: () => void }) {
  return <button className="button primary" onClick={onClick}><Plus size={19} /> Add Curiosity</button>
}
export function EntryCard({ entry, reading, open }: { entry: Entry; reading?: Reading; open: () => void }) {
  return <button className="entry-card" onClick={open}>
    <div className="entry-content"><span className="eyebrow">{entry.category}{entry.subcategory && ` / ${entry.subcategory}`}</span>
      <h3>{entry.title}</h3>{entry.summary && <p>{entry.summary}</p>}
      <div className="entry-meta"><span>{entry.type === 'quick' ? 'Quick Curiosity' : 'Deep Curiosity'}</span><span><Clock3 size={13} /> {entry.minutes} min</span>{reading?.read && <span><Check size={14} /> Read</span>}{reading?.bookmark && <span><Bookmark size={14} /> Favourited</span>}</div>
    </div><ChevronRight className="entry-arrow" size={19} />
  </button>
}
export function Confirm({ title, detail, label, onCancel, onConfirm, busy = false }: { title: string; detail: string; label: string; onCancel: () => void; onConfirm: () => void; busy?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])
  return <dialog ref={dialog} className="confirm" aria-labelledby="confirm-title" onCancel={event => { event.preventDefault(); if (!busy) onCancel() }}>
    <h2 id="confirm-title">{title}</h2><p>{detail}</p>
    <div className="actions"><button autoFocus className="button" onClick={onCancel} disabled={busy}>Cancel</button><button className="button danger" onClick={onConfirm} disabled={busy}>{label}</button></div>
  </dialog>
}

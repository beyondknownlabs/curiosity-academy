import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDownToLine, ArrowRight, Atom, BookOpen, Bookmark, Brain, ChevronRight, Clock3, Globe2,
  Landmark, Leaf, Lightbulb, Orbit, Search, Shuffle, Sparkles, Telescope,
} from 'lucide-react'
import { searchIds, type Entry } from './database'
import type { Dataset, Reading } from './model'
import { AddButton, Empty, EntryCard, Notice, Title, errorText, formatDate } from './components'

export type Filter = 'all' | 'quick' | 'deep' | 'unread' | 'read' | 'favourites' | 'recent' | 'viewed' | 'archived' | 'drafts'
export type LibrarySelection = { filter?: Filter; category?: string }
export type LibraryData = { entries: Entry[]; reading: Map<string, Reading>; categories: string[]; open: (id: string) => void; add: () => void }

const categoryArt = [Atom, Landmark, Globe2, Lightbulb, Brain, Telescope, Leaf, Orbit]
const categoryColors = ['#f4c16e', '#f0a98a', '#72d6bd', '#c2a7fb', '#f3a7c4', '#a1b8ff', '#a9d987', '#9dd9ec']

function OrbitArt() {
  return <svg className="orbit-art" viewBox="0 0 520 300" fill="none" aria-hidden="true">
    <defs>
      <radialGradient id="orb-glow"><stop stopColor="#e9a83e" stopOpacity=".22"/><stop offset="1" stopColor="#b3752e" stopOpacity="0"/></radialGradient>
      <radialGradient id="orb-core" cx=".38" cy=".3" r=".72"><stop stopColor="#f5d08f"/><stop offset=".4" stopColor="#ce8a39"/><stop offset="1" stopColor="#63401f"/></radialGradient>
      <pattern id="star-field" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="3" cy="4" r=".7" fill="#d8aa69" opacity=".45"/></pattern>
    </defs>
    <path fill="url(#star-field)" opacity=".5" d="M0 0h520v300H0z" />
    <ellipse cx="308" cy="156" rx="184" ry="145" fill="url(#orb-glow)" />
    <g stroke="#b4854e"><circle opacity=".22" cx="310" cy="150" r="116" strokeDasharray="2 6"/><circle opacity=".17" cx="310" cy="150" r="135"/><circle opacity=".19" cx="310" cy="150" r="89"/>
      <path opacity=".17" d="M310 10v280M140 150h340M220 60l180 180m0-180L220 240"/>
    </g>
    <g stroke="#dcb070" strokeWidth="1.15" opacity=".72">
      <ellipse cx="310" cy="150" rx="145" ry="48" transform="rotate(-26 310 150)"/>
      <ellipse cx="310" cy="150" rx="145" ry="48" transform="rotate(34 310 150)"/>
      <ellipse cx="310" cy="150" rx="145" ry="48" transform="rotate(94 310 150)"/>
    </g>
    <circle cx="310" cy="150" r="38" fill="url(#orb-core)" stroke="#e8b878" strokeOpacity=".65" />
    <g stroke="#f5ca84" strokeOpacity=".43">
      <ellipse cx="310" cy="150" rx="25" ry="38" transform="rotate(24 310 150)"/>
      <ellipse cx="310" cy="150" rx="10" ry="38" transform="rotate(24 310 150)"/>
      <ellipse cx="310" cy="150" rx="38" ry="15" transform="rotate(24 310 150)"/>
      <path d="m276 135 68 30"/>
    </g>
    <g fill="#ffd88e"><circle cx="433" cy="88" r="5"/><circle cx="305" cy="279" r="4"/><circle cx="205" cy="82" r="3.5"/><circle cx="474" cy="188" r="2.5"/><circle cx="159" cy="182" r="2"/><circle cx="361" cy="25" r="2" /></g>
    <g stroke="#ffd88e" opacity=".7"><path d="M466 119v12m-6-6h12M218 217v12m-6-6h12M383 218v8m-4-4h8M181 118v8m-4-4h8"/></g>
  </svg>
}

export function Discover({ entries, reading, categories, open, add, library, backup, lastBackup, due, review }: LibraryData & {
  library: (selection?: LibrarySelection) => void; backup: () => void; lastBackup?: string; due: number; review: () => void
}) {
  const active = entries.filter(entry => !reading.get(entry.id)?.archived)
  const newest = [...active].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
  const continuing = active.filter(entry => {
    const record = reading.get(entry.id)
    return record?.viewedAt && !record.read
  }).sort((a, b) => (reading.get(b.id)?.viewedAt ?? '').localeCompare(reading.get(a.id)?.viewedAt ?? ''))
  const featured = active.length ? active[Math.floor(Date.now() / 86_400_000) % active.length] : undefined
  const unread = active.filter(entry => !reading.get(entry.id)?.read).length
  const counts = new Map<string, number>()
  for (const entry of active) counts.set(entry.category, (counts.get(entry.category) ?? 0) + 1)
  const [allCategories, setAllCategories] = useState(false)
  return <div className="discover">
    <section className="hero">
      <OrbitArt />
      <div className="hero-content">
        <span className="hero-motto"><Sparkles size={15} /> Discover. Understand. Remember.</span>
        <h1>Never stop<br /><em>wondering.</em></h1>
        <p>A personal library for the things that make you curious.</p>
        <AddButton onClick={add} />
      </div>
    </section>
    <div className="metrics">
      {[
        [BookOpen, active.length, 'Curiosities', () => library()],
        [Bookmark, unread, 'Unread', () => library({ filter: 'unread' })],
        [Brain, due, 'Cards due', review],
      ].map(([Icon, count, label, action]) => {
        const MetricIcon = Icon as typeof BookOpen
        return <button className="metric" key={String(label)} onClick={action as () => void}><span className="metric-icon"><MetricIcon size={19} /></span><span><strong>{String(count)}</strong><small>{String(label)}</small></span><ChevronRight size={16} className="metric-chevron" /></button>
      })}
    </div>
    <div className="discover-grid">
      <section>
        <div className="section-heading"><h2>{featured ? 'Featured curiosity' : 'Your learning journey'}</h2>{featured && <button className="text-button" onClick={() => open(active[Math.floor(Math.random() * active.length)].id)}><Shuffle size={16} /> Random</button>}</div>
        {featured ? <EntryCard entry={featured} reading={reading.get(featured.id)} open={() => open(featured.id)} /> : <Empty title="Start with a question" icon="spark" action={<button className="text-button" onClick={add}>Import your first curiosity <ArrowRight size={16} /></button>}>Paste a lesson, import a JSON file, or write something of your own.</Empty>}
      </section>
      <section>
        <div className="section-heading"><h2>Quick access</h2></div>
        <div className="quick-links panel">
          <button onClick={() => library({ filter: 'favourites' })}><span className="quick-icon"><Bookmark size={18} /></span><span><strong>Favourites</strong><small>Your bookmarked curiosities</small></span><ChevronRight size={17} /></button>
          <button onClick={backup}><span className="quick-icon"><ArrowDownToLine size={18} /></span><span><strong>Backup Centre</strong><small>{lastBackup ? `Last export ${formatDate(lastBackup)}` : 'No backup exported yet'}</small></span><ChevronRight size={17} /></button>
        </div>
      </section>
    </div>
    <section>
      <div className="section-heading"><h2>Explore categories</h2><button className="text-button" onClick={() => setAllCategories(!allCategories)}>{allCategories ? 'Show fewer' : 'View all'} <ArrowRight size={16} /></button></div>
      <div className="category-grid">{(allCategories ? categories : categories.slice(0, 8)).map((category, index) => {
        const Icon = categoryArt[index % categoryArt.length]
        return <button className="category-card" key={category} onClick={() => library({ category })}><Icon size={21} color={categoryColors[index % categoryColors.length]} /><strong>{category}</strong><small>{counts.get(category) ?? 0} curiosities</small></button>
      })}</div>
    </section>
    {continuing.length > 0 && <section><div className="section-heading"><h2>Continue reading</h2><button className="text-button" onClick={() => library({ filter: 'viewed' })}>Reading history <ArrowRight size={16} /></button></div><div className="entry-grid">{continuing.slice(0, 3).map(entry => <EntryCard key={entry.id} entry={entry} reading={reading.get(entry.id)} open={() => open(entry.id)} />)}</div></section>}
    {newest.length > 0 && <section><div className="section-heading"><h2>Recently added</h2><button className="text-button" onClick={() => library({ filter: 'recent' })}>See library <ArrowRight size={16} /></button></div><div className="entry-grid">{newest.slice(0, 4).map(entry => <EntryCard key={entry.id} entry={entry} reading={reading.get(entry.id)} open={() => open(entry.id)} />)}</div></section>}
  </div>
}

const filterLabels: Record<Filter, string> = { all: 'All', quick: 'Quick', deep: 'Deep', unread: 'Unread', read: 'Read', favourites: 'Favourites', recent: 'Added in last 30 days', viewed: 'Recently viewed', archived: 'Archived', drafts: 'Drafts' }
export function Library({ entries, reading, categories, open, add, selection, drafts, editDraft }: LibraryData & {
  selection: LibrarySelection; drafts: Dataset['drafts']; editDraft: (lesson: Dataset['drafts'][number]['lesson']) => void
}) {
  const [filter, setFilter] = useState<Filter>(selection.filter ?? 'all')
  const [category, setCategory] = useState(selection.category ?? '')
  const [subcategory, setSubcategory] = useState('')
  const [query, setQuery] = useState('')
  const [matches, setMatches] = useState<Set<string>>()
  const [searchError, setSearchError] = useState('')
  const [searching, setSearching] = useState(false)
  const [tag, setTag] = useState('')
  const [difficulty, setDifficulty] = useState('')
  const [sort, setSort] = useState('newest')
  const [limit, setLimit] = useState(24)
  const tags = useMemo(() => [...new Set(entries.flatMap(entry => entry.tags))].sort((a, b) => a.localeCompare(b)), [entries])
  const subcategories = useMemo(() => [...new Set(entries.filter(entry => !category || entry.category === category).flatMap(entry => entry.subcategory ? [entry.subcategory] : []))].sort(), [entries, category])
  useEffect(() => {
    let active = true
    const timer = window.setTimeout(() => {
      void searchIds(query).then(result => { if (active) { setMatches(result); setSearching(false); setSearchError('') } }).catch(reason => { if (active) { setSearchError(errorText(reason)); setSearching(false) } })
    }, 180)
    return () => { active = false; window.clearTimeout(timer) }
  }, [query, entries])
  const filtered = useMemo(() => entries.filter(entry => {
    const record = reading.get(entry.id)
    const archiveMatch = filter === 'archived' ? record?.archived : !record?.archived
    if (!archiveMatch || (category && entry.category !== category) || (subcategory && entry.subcategory !== subcategory) || (tag && !entry.tags.includes(tag)) || (difficulty && entry.difficulty !== difficulty) || (matches && !matches.has(entry.id))) return false
    switch (filter) {
      case 'quick': case 'deep': return entry.type === filter
      case 'read': return record?.read
      case 'unread': return !record?.read
      case 'favourites': return record?.bookmark
      case 'viewed': return Boolean(record?.viewedAt)
      case 'recent': return Boolean(entry.createdAt && Date.now() - Date.parse(entry.createdAt) <= 30 * 86_400_000)
      default: return true
    }
  }).sort((a, b) => {
    if (sort === 'alphabetical') return a.title.localeCompare(b.title)
    if (sort === 'time') return a.minutes - b.minutes
    if (sort === 'viewed' || filter === 'viewed') return (reading.get(b.id)?.viewedAt ?? '').localeCompare(reading.get(a.id)?.viewedAt ?? '')
    return sort === 'oldest' ? (a.createdAt ?? '').localeCompare(b.createdAt ?? '') : (b.createdAt ?? '').localeCompare(a.createdAt ?? '')
  }), [entries, reading, filter, category, subcategory, matches, tag, difficulty, sort])
  return <>
    <Title title="Library" detail="Find and revisit what you’ve learned." action={<AddButton onClick={add} />} />
    <section className="panel stack library-filters" aria-label="Library filters">
      <label className="search-field"><Search size={20} /><input type="search" aria-label="Search curiosities" placeholder="Search titles, topics, or lesson text" value={query} onChange={event => { setSearching(true); setQuery(event.target.value); setLimit(24) }} /></label>
      <div className="chips">{Object.entries(filterLabels).map(([key, label]) => <button key={key} aria-pressed={filter === key} onClick={() => { setFilter(key as Filter); setLimit(24); if (key === 'recent') setSort('newest') }}>{label}</button>)}</div>
      {filter !== 'drafts' && <div className="filters">
        <label>Category<select value={category} onChange={event => { setCategory(event.target.value); setSubcategory(''); setLimit(24) }}><option value="">All categories</option>{categories.map(value => <option key={value}>{value}</option>)}</select></label>
        {subcategories.length > 0 && <label>Subcategory<select value={subcategory} onChange={event => { setSubcategory(event.target.value); setLimit(24) }}><option value="">All subcategories</option>{subcategories.map(value => <option key={value}>{value}</option>)}</select></label>}
        <label>Tag<select value={tag} onChange={event => { setTag(event.target.value); setLimit(24) }}><option value="">All tags</option>{tags.map(value => <option key={value}>{value}</option>)}</select></label>
        <label>Difficulty<select value={difficulty} onChange={event => { setDifficulty(event.target.value); setLimit(24) }}><option value="">All difficulties</option><option>beginner</option><option>intermediate</option><option>advanced</option></select></label>
        <label>Sort by<select value={sort} onChange={event => setSort(event.target.value)}><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="alphabetical">Alphabetical</option><option value="time">Reading time</option><option value="viewed">Recently viewed</option></select></label>
      </div>}
    </section>
    {searchError && <Notice error>{searchError}</Notice>}
    {filter === 'drafts' ? drafts.length ? <div className="entry-grid">{drafts.filter(draft => !query || draft.lesson.title?.toLowerCase().includes(query.toLowerCase())).map(draft => <button key={draft.id} className="entry-card" onClick={() => editDraft(draft.lesson)}><div><h3>{draft.lesson.title || 'Untitled draft'}</h3><p>Saved {formatDate(draft.updatedAt)}</p></div><ChevronRight size={19} /></button>)}</div> : <Empty title="No saved drafts" action={<AddButton onClick={add} />}>Save a draft in the lesson editor to pick it up later.</Empty> : <>
      <div className="result-line" role="status">{searching ? 'Searching…' : `${filtered.length} ${filtered.length === 1 ? 'curiosity' : 'curiosities'}`}</div>
      {!filtered.length && !searching && <Empty title={entries.length ? 'No matching curiosities' : 'Your library is empty'} action={entries.length ? <button className="button" onClick={() => { setFilter('all'); setCategory(''); setSubcategory(''); setTag(''); setQuery(''); setDifficulty('') }}>Clear filters</button> : <AddButton onClick={add} />}>{entries.length ? 'Try a different search or clear the filters.' : 'Import a lesson or create your first curiosity.'}</Empty>}
      <div className="entry-grid">{filtered.slice(0, limit).map(entry => <EntryCard key={entry.id} entry={entry} reading={reading.get(entry.id)} open={() => open(entry.id)} />)}</div>
      {filtered.length > limit && <button className="button load-more" onClick={() => setLimit(limit + 24)}>Show more curiosities <Clock3 size={16} /></button>}
    </>}
  </>
}

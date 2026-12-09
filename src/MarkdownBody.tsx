import { ArrowUpRight } from 'lucide-react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

export function MarkdownBody({ children }: { children: string }) {
  return <div className="markdown"><Markdown remarkPlugins={[remarkGfm]} skipHtml components={{
    a: ({ href, children: label }) => href?.startsWith('#') ? <a href={href}>{label}</a> : href && /^https?:\/\//iu.test(href) ? <a href={href} target="_blank" rel="noopener noreferrer" title="Internet connection required">{label} <ArrowUpRight size={14} aria-label="Internet connection required" /></a> : <span>{label}</span>,
    img: ({ alt }) => <span>{alt}</span>,
    table: ({ children: cells }) => <div className="table-scroll" tabIndex={0} role="region" aria-label="Lesson table"><table>{cells}</table></div>,
  }}>{children}</Markdown></div>
}

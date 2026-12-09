import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'

const root = resolve('dist')
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }
let revision = 0
createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost')
  if (url.pathname === '/test-worker-revision' && request.method === 'POST') {
    revision += 1
    response.writeHead(204).end()
    return
  }
  const prefix = '/curiosity-academy/'
  if (!url.pathname.startsWith(prefix)) { response.writeHead(404).end(); return }
  const relative = url.pathname.slice(prefix.length) || 'index.html'
  const filePath = resolve(root, relative)
  if (!filePath.startsWith(`${root}${sep}`)) { response.writeHead(404).end(); return }
  try {
    const data = await readFile(filePath)
    response.writeHead(200, { 'Content-Type': mime[extname(filePath)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' })
    response.end(relative === 'sw.js' ? `${data}\n/* Test worker revision ${revision} */\n` : data)
  } catch {
    response.writeHead(404).end()
  }
}).listen(4175, '127.0.0.1')

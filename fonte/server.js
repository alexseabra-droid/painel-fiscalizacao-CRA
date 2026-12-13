import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(fileURLToPath(new URL('./dist', import.meta.url)))
const port = Number(process.env.PORT || 3000)
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon' }

const server = createServer(async (request, response) => {
  const pathname = decodeURIComponent(new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`).pathname)
  const requested = normalize(join(root, pathname === '/' ? 'index.html' : pathname.slice(1)))
  const safe = requested === root || requested.startsWith(`${root}/`)
  if (!safe) { response.writeHead(403); response.end('Forbidden'); return }
  let target = requested
  try { await stat(target) } catch { target = join(root, 'index.html') }
  try {
    const body = await readFile(target)
    response.writeHead(200, { 'Content-Type': mime[extname(target)] || 'application/octet-stream', 'Cache-Control': extname(target) === '.html' ? 'no-cache' : 'public, max-age=31536000' })
    response.end(body)
  } catch { response.writeHead(404); response.end('Not found') }
})

server.listen(port, '0.0.0.0', () => console.log(`FiscFlux listening on ${port}`))

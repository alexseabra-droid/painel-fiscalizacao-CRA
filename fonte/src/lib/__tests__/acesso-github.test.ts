import { describe, expect, it } from 'vitest'
import { normalizeRepo, pushStaticList } from '../acesso'

const mk = (existing: string | null, putStatus = 200) => {
  const calls: { method: string; body?: any }[] = []
  const f = (async (_u: string, init: any = {}) => {
    const method = init.method || 'GET'
    calls.push({ method, body: init.body ? JSON.parse(init.body) : undefined })
    if (method === 'GET') return existing === null ? { ok: false, status: 404 } : { ok: true, status: 200, json: async () => ({ sha: 'abc', content: btoa(existing) }) }
    return { ok: putStatus === 200, status: putStatus }
  }) as any
  return { f, calls }
}
const g = { repo: 'https://github.com/dono/repo.git', token: 'ghp_x' }
describe('acesso.json automático no GitHub', () => {
  it('normaliza o repositório', () => expect(normalizeRepo(g.repo)).toBe('dono/repo'))
  it('grava quando mudou, com o sha anterior', async () => {
    const { f, calls } = mk(JSON.stringify({ codes: { a: 'consulta' } }))
    const r = await pushStaticList({ users: {}, codes: { a: 'consulta', b: 'completo' } }, g, f)
    expect(r.changed).toBe(true)
    expect(calls[1].method).toBe('PUT'); expect(calls[1].body.sha).toBe('abc')
    expect(JSON.parse(atob(calls[1].body.content)).codes.b).toBe('completo')
  })
  it('não grava de novo se nada mudou', async () => {
    const { f, calls } = mk(JSON.stringify({ codes: { a: 'consulta' } }))
    const r = await pushStaticList({ users: {}, codes: { a: 'consulta' } }, g, f)
    expect(r.changed).toBe(false); expect(calls.length).toBe(1)
  })
  it('cria o arquivo se não existe e avisa token sem permissão', async () => {
    const a = mk(null); expect((await pushStaticList({ users: {}, codes: {} }, g, a.f)).changed).toBe(true); expect(a.calls[1].body.sha).toBeUndefined()
    const b = mk(null, 403); expect((await pushStaticList({ users: {}, codes: {} }, g, b.f)).ok).toBe(false)
  })
})

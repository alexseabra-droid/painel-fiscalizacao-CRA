import { afterEach, describe, expect, it } from 'vitest'
import { canDownload, canView, parseList, resolveAccess } from '../acesso'

const g = globalThis as unknown as { window?: unknown }
function env(opts: { owner?: boolean; id?: string | null; list?: unknown; noUser?: boolean; noDb?: boolean }) {
  const user = { isOwner: async () => Boolean(opts.owner), id: async () => opts.id ?? null }
  const db = { doc: () => ({ get: async () => ({ exists: opts.list !== undefined, data: () => opts.list }) }) }
  return { claude: { use: async (n: string) => (n === 'user' ? (opts.noUser ? null : user) : opts.noDb ? null : db) } }
}
afterEach(() => { delete g.window })

describe('lista de autorizados', () => {
  it('dono sempre tem acesso completo', async () => {
    g.window = env({ owner: true }); const s = await resolveAccess()
    expect(s.status).toBe('owner'); expect(canDownload(s)).toBe(true)
  })
  it('completo baixa; consulta só vê', async () => {
    g.window = env({ id: 'a', list: { users: { a: 'completo', b: 'consulta' } } })
    let s = await resolveAccess(); expect(canView(s)).toBe(true); expect(canDownload(s)).toBe(true)
    g.window = env({ id: 'b', list: { users: { a: 'completo', b: 'consulta' } } })
    s = await resolveAccess(); expect(canView(s)).toBe(true); expect(canDownload(s)).toBe(false)
  })
  it('quem não está na lista, sem conta ou sem lista é bloqueado', async () => {
    g.window = env({ id: 'x', list: { users: { a: 'completo' } } }); expect(await resolveAccess()).toEqual({ status: 'denied', reason: 'not_listed' })
    g.window = env({ id: 'x' }); expect(canView(await resolveAccess())).toBe(false)
    g.window = env({ noUser: true }); expect(canView(await resolveAccess())).toBe(false)
    g.window = env({ id: 'x', noDb: true }); expect(canView(await resolveAccess())).toBe(false)
    g.window = { claude: { use: async () => { throw new Error('x') } } }; expect(canView(await resolveAccess())).toBe(false)
  })
  it('bloqueio geral: ninguém entra além do dono', async () => {
    const list = { users: { a: 'completo' }, bloqueado: true }
    g.window = env({ id: 'a', list }); expect(await resolveAccess()).toEqual({ status: 'denied', reason: 'blocked' })
    g.window = env({ owner: true, list }); expect((await resolveAccess()).status).toBe('owner')
  })
  it('nível inválido não vale', () => {
    expect(parseList({ users: { a: 'admin', b: 'consulta' } })).toEqual({ b: 'consulta' })
  })
  it('fora do Claude (uso local) libera', async () => {
    g.window = {}; expect(canDownload(await resolveAccess())).toBe(true)
  })
})

describe('abas do nível Só consulta', () => {
  it('só as abas pedidas', async () => {
    const { tabAllowed } = await import('../acesso')
    const c = { status: 'granted', level: 'consulta' } as const
    for (const t of ['bases', 'fiscais', 'mensal', 'motivos', 'processos']) expect(tabAllowed(c, t)).toBe(true)
    // Visão geral e Metas do setor saíram do nível consulta (pedido de 11/12/2026)
    for (const t of ['geral', 'setor', 'pagas', 'inad', 'relatorios', 'criterios']) expect(tabAllowed(c, t)).toBe(false)
    const { landingTab } = await import('../acesso')
    expect(landingTab(c)).toBe('fiscais')
    expect(landingTab({ status: 'owner' })).toBe('geral')
    expect(tabAllowed({ status: 'owner' }, 'pagas')).toBe(true)
  })
})

describe('cadastro e código de acesso', () => {
  it('valida CPF, e-mail e CRA', async () => {
    const { validCpf, personErrors, formatCpf } = await import('../acesso')
    expect(validCpf('529.982.247-25')).toBe(true)
    expect(validCpf('111.111.111-11')).toBe(false)
    expect(validCpf('529.982.247-24')).toBe(false)
    expect(formatCpf('52998224725')).toBe('529.982.247-25')
    expect(personErrors({ nome: 'Maria Teste', cpf: '52998224725', email: 'm@x.com', cra: 'CRA-BA' })).toEqual([])
    expect(personErrors({ nome: 'M', cpf: '1', email: 'x', cra: '' }).length).toBe(4)
    const reg = { a: { nome: 'Outra', cpf: '529.982.247-25', email: 'o@x.com', cra: 'CRA-PE', nivel: 'consulta' as const, criadoEm: '' } }
    expect(personErrors({ nome: 'Maria Teste', cpf: '52998224725', email: 'm@x.com', cra: 'CRA-BA' }, reg)).toContain('Já existe uma pessoa com este CPF.')
  })
  it('lista pública não leva nome, CPF, e-mail nem código', async () => {
    const { publicFrom } = await import('../acesso')
    const reg = { a: { nome: 'Maria Teste', cpf: '529.982.247-25', email: 'm@x.com', cra: 'CRA-BA', nivel: 'completo' as const, conta: 'u7', codigo: 'ABCDE-FGHJK', criadoEm: '' } }
    const pub = await publicFrom(reg, { old: 'consulta' })
    const text = JSON.stringify(pub)
    for (const s of ['Maria', '529', 'm@x.com', 'ABCDE', 'CRA-BA']) expect(text).not.toContain(s)
    expect(pub.users).toEqual({ old: 'consulta', u7: 'completo' })
    expect(Object.values(pub.codes)).toEqual(['completo'])
  })
  it('outro CRA tem nível regional (vê tudo, sem baixar); o do próprio regional segue o nível escolhido', async () => {
    const { publicFrom, effectiveLevel } = await import('../acesso')
    const reg = {
      a: { nome: 'Pessoa Teste PE', cpf: '', email: '', cra: 'CRA-PE', nivel: 'consulta' as const, conta: 'pe1', criadoEm: '' },
      b: { nome: 'Pessoa Teste BA', cpf: '', email: '', cra: 'CRA-BA', nivel: 'consulta' as const, conta: 'ba1', criadoEm: '' },
    }
    expect(effectiveLevel(reg.a)).toBe('regional')
    expect(effectiveLevel(reg.b)).toBe('consulta')
    const pub = await publicFrom(reg, {})
    expect(pub.users).toEqual({ pe1: 'regional', ba1: 'consulta' })
  })
  it('código válido libera e fica guardado no navegador; inválido não', async () => {
    const { publicFrom, tryCode, resolveAccess } = await import('../acesso')
    const pub = await publicFrom({ a: { nome: 'X Y Z', cpf: '', email: '', cra: 'CRA-BA', nivel: 'consulta', codigo: 'ABCDE-FGHJK', criadoEm: '' } }, {})
    const store: Record<string, string> = {}
    const localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v }, removeItem: (k: string) => { delete store[k] } }
    const user = { isOwner: async () => false, id: async () => null }
    const db = { doc: () => ({ get: async () => ({ exists: true, data: () => pub }) }) }
    g.window = { localStorage, claude: { use: async (n: string) => (n === 'user' ? user : db) } }
    expect(await tryCode('ZZZZZ-ZZZZZ')).toBeNull()
    expect(await tryCode('abcde fghjk')).toEqual({ status: 'granted', level: 'consulta', via: 'codigo' })
    expect(await resolveAccess()).toEqual({ status: 'granted', level: 'consulta', via: 'codigo' })
  })
})

describe('link pessoal com código', () => {
  it('entra direto pelo link e guarda o código', async () => {
    const { publicFrom, resolveAccess } = await import('../acesso')
    const { wantsSummary } = await import('../route')
    expect(wantsSummary('#codigo=ABCDEFGHJK', true)).toBe(false)
    const pub = await publicFrom({ a: { nome: 'X Y Z', cpf: '', email: '', cra: 'CRA-BA', nivel: 'consulta', codigo: 'ABCDE-FGHJK', criadoEm: '' } }, {})
    const store: Record<string, string> = {}
    const localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v }, removeItem: (k: string) => { delete store[k] } }
    const location = { hash: '#codigo=ABCDEFGHJK', search: '', pathname: '/' }
    const history = { replaceState: () => { location.hash = '#completo' } }
    const db = { doc: () => ({ get: async () => ({ exists: true, data: () => pub }) }) }
    g.window = { localStorage, location, history, claude: { use: async (n: string) => (n === 'user' ? { isOwner: async () => false, id: async () => null } : db) } }
    expect(await resolveAccess()).toEqual({ status: 'granted', level: 'consulta', via: 'codigo' })
    expect(location.hash).toBe('#completo')
    expect(await resolveAccess()).toEqual({ status: 'granted', level: 'consulta', via: 'codigo' })
  })
})

describe('versão GitHub (fora do Claude)', () => {
  it('lê acesso.json; sem código ou sem lista bloqueia; localhost libera', async () => {
    const { publicFrom, resolveAccess, staticListJson, initialAccess } = await import('../acesso')
    const pub = await publicFrom({ a: { nome: 'X Y Z', cpf: '', email: '', cra: 'CRA-BA', nivel: 'completo', codigo: 'ABCDE-FGHJK', criadoEm: '' } }, { idClaude: 'consulta' })
    const json = staticListJson(pub)
    expect(json).not.toContain('idClaude')
    const store: Record<string, string> = {}
    const localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v }, removeItem: (k: string) => { delete store[k] } }
    const location = { protocol: 'https:', hostname: 'alguem.github.io', hash: '', search: '', pathname: '/painel/' }
    const g2 = globalThis as unknown as { fetch: unknown }
    const realFetch = g2.fetch
    let served: string | null = json
    g2.fetch = async () => (served ? { ok: true, json: async () => JSON.parse(served as string) } : { ok: false })
    try {
      g.window = { localStorage, location, history: { replaceState: () => { location.hash = '#completo' } } }
      expect(initialAccess()).toEqual({ status: 'loading' })
      expect(await resolveAccess()).toEqual({ status: 'denied', reason: 'not_listed' })
      location.hash = '#codigo=ABCDEFGHJK'
      expect(await resolveAccess()).toEqual({ status: 'granted', level: 'completo', via: 'codigo' })
      expect(await resolveAccess()).toEqual({ status: 'granted', level: 'completo', via: 'codigo' })
      // Bloqueio geral: nem o código já guardado entra.
      served = staticListJson(await publicFrom({ a: { nome: 'X Y Z', cpf: '', email: '', cra: 'CRA-BA', nivel: 'completo', codigo: 'ABCDE-FGHJK', criadoEm: '' } }, {}, true))
      expect(served).not.toContain('completo')
      expect(await resolveAccess()).toEqual({ status: 'denied', reason: 'blocked' })
      served = json
      expect(await resolveAccess()).toEqual({ status: 'granted', level: 'completo', via: 'codigo' })
      served = null; delete store['fiscflux:codigo-acesso']
      expect(await resolveAccess()).toEqual({ status: 'denied', reason: 'unavailable' })
      location.hostname = 'localhost'
      expect(await resolveAccess()).toEqual({ status: 'local' })
    } finally { g2.fetch = realFetch }
  })
})

import { tabAllowed as tabAllowedConsulta } from '../acesso'
it('consulta abre o Panorama dos processos (14/12/2026), mas não a Cobrança', () => {
  const s = { status: 'granted', level: 'consulta' } as const
  expect(tabAllowedConsulta(s, 'panorama')).toBe(true)
  expect(tabAllowedConsulta(s, 'cobranca')).toBe(false)
})

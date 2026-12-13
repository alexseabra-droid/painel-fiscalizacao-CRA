import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { filterEntries, loadLocal, mergeEntries, openByMeta, persistDiario, visible, type DiarioEntry } from '../diario'
import { tabAllowed, type AccessState } from '../acesso'

const store: Record<string, string> = {}
const g = globalThis as unknown as { localStorage?: unknown; window?: unknown }
beforeEach(() => { for (const k of Object.keys(store)) delete store[k]; g.localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v }, removeItem: (k: string) => { delete store[k] } } })
afterEach(() => { delete g.localStorage; delete g.window })

const e = (id: string, over: Partial<DiarioEntry> = {}): DiarioEntry => ({ id, date: '2026-12-10', text: 'SisDoc fora do ar', categoria: 'Sistema (SISCAF / SisDoc)', metas: ['Meta 1'], gravidade: 'media', status: 'aberto', via: 'digitado', criadoEm: '2026-12-10T10:00:00Z', atualizadoEm: '2026-12-10T10:00:00Z', ...over })

describe('Diário de bordo (pedido de 12/12/2026)', () => {
  it('só o dono (ou uso local) abre a aba; acesso completo e consulta não', () => {
    const st = (s: AccessState) => tabAllowed(s, 'diario')
    expect(st({ status: 'owner' })).toBe(true)
    expect(st({ status: 'local' })).toBe(true)
    expect(st({ status: 'granted', level: 'completo' })).toBe(false)
    expect(st({ status: 'granted', level: 'consulta' })).toBe(false)
    expect(tabAllowed({ status: 'granted', level: 'completo' }, 'outras')).toBe(true) // as outras abas seguem como antes
  })
  it('junta por id e vale o mais recente; apagado some da lista', () => {
    const a = [e('1'), e('2', { text: 'antigo', atualizadoEm: '2026-12-10T10:00:00Z' })]
    const b = [e('2', { text: 'novo', atualizadoEm: '2026-12-11T10:00:00Z' }), e('3', { removido: true })]
    const m = mergeEntries(a, b)
    expect(m).toHaveLength(3)
    expect(m.find((x) => x.id === '2')!.text).toBe('novo')
    expect(visible(m).map((x) => x.id).sort()).toEqual(['1', '2'])
  })
  it('guarda no navegador (sem banco) e relê', async () => {
    const r = await persistDiario([e('1')])
    expect(r.remote).toBe(false)
    expect(loadLocal().map((x) => x.id)).toEqual(['1'])
  })
  it('grava no documento do dono juntando com o que já tinha (outro aparelho)', async () => {
    let doc: Record<string, unknown> | undefined = { 'CRA-BA': [e('de-outro-aparelho')] }
    const db = { doc: () => ({ get: async () => ({ exists: Boolean(doc), data: () => doc }), set: async (d: Record<string, unknown>) => { doc = d } }) }
    g.window = { claude: { use: async () => db } }
    const r = await persistDiario([e('daqui')])
    expect(r.remote).toBe(true)
    expect(r.entries.map((x) => x.id).sort()).toEqual(['daqui', 'de-outro-aparelho'])
    expect((doc!['CRA-BA'] as DiarioEntry[]).length).toBe(2)
  })
  it('filtros e metas mais afetadas (só abertos)', () => {
    const list = [e('1', { metas: ['Meta 1', 'Meta 2'], gravidade: 'alta' }), e('2', { metas: ['Meta 1'] }), e('3', { metas: ['Meta 3'], status: 'resolvido' }), e('4', { text: 'falta de pessoal', metas: [] })]
    expect(filterEntries(list, { status: 'aberto', meta: '', categoria: '', q: '' }).map((x) => x.id).sort()).toEqual(['1', '2', '4'])
    expect(filterEntries(list, { status: 'todos', meta: 'Meta 3', categoria: '', q: '' }).map((x) => x.id)).toEqual(['3'])
    expect(filterEntries(list, { status: 'todos', meta: '', categoria: '', q: 'PESSOAL' }).map((x) => x.id)).toEqual(['4'])
    const o = openByMeta(list)
    expect(o[0]).toEqual({ meta: 'Meta 1', total: 2, altas: 1 })
    expect(o.find((x) => x.meta === 'Sem meta indicada')!.total).toBe(1)
    expect(o.some((x) => x.meta === 'Meta 3')).toBe(false)
  })
})

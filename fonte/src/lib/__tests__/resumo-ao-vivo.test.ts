import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MobileSummary, publishSummary, subscribeSummary, SummaryState } from '../summary'

const resumo = (active: number): MobileSummary => ({ version: 2, updatedAt: '2026-12-02T10:00:00.000Z', files: ['a.xlsx'], overview: { year: 2026, cards: [] }, carteira: { period: 'processos de 2026', asOf: '02/12/2026', rows: [], sum: { active, finalized: 5, total: active + 5 } } })

function fakeDb(rejectWith?: { code: string }) {
  let data: Record<string, unknown> | undefined
  const listeners = new Set<(s: unknown) => void>()
  const snap = () => ({ exists: data !== undefined, data: () => data, metadata: { fromCache: false } })
  return {
    use: async (name: string) => (name === 'db' ? { doc: () => ({
      set: async (d: Record<string, unknown>) => { if (rejectWith) throw rejectWith; data = d; listeners.forEach((l) => l(snap())) },
      get: async () => snap(),
      onSnapshot: (next: (s: unknown) => void) => { listeners.add(next); setTimeout(() => next(snap()), 0); return () => listeners.delete(next) }
    }) } : null),
    listeners: () => listeners.size
  }
}
const wait = () => new Promise((r) => setTimeout(r, 15))

describe('resumo ao vivo (celular acompanha o computador)', () => {
  let fake: ReturnType<typeof fakeDb>
  beforeEach(() => { fake = fakeDb(); (globalThis as unknown as { window: unknown }).window = { claude: { use: fake.use } } })
  afterEach(() => { delete (globalThis as unknown as { window?: unknown }).window })

  it('cada publicação chega sozinha ao celular, sem recarregar', async () => {
    const estados: SummaryState[] = []
    const stop = subscribeSummary((e) => estados.push(e))
    await wait()
    expect(estados[estados.length - 1]).toMatchObject({ loading: false, summary: null, unavailable: false })
    expect(await publishSummary(resumo(10))).toBeNull(); await wait()
    expect(estados[estados.length - 1].summary?.carteira.sum.active).toBe(10)
    expect(await publishSummary(resumo(7))).toBeNull(); await wait()
    expect(estados[estados.length - 1].summary?.carteira.sum.active).toBe(7)
    expect(fake.listeners()).toBe(1)
    stop(); expect(fake.listeners()).toBe(0)
    const n = estados.length
    await publishSummary(resumo(1)); await wait()
    expect(estados).toHaveLength(n)
  })
  it('sem permissão de gravação, informa o motivo', async () => {
    const f = fakeDb({ code: 'not_granted' }); (globalThis as unknown as { window: unknown }).window = { claude: { use: f.use } }
    expect(await publishSummary(resumo(1))).toContain('Sem permissão')
  })
  it('sem o recurso de dados, informa que não está disponível', async () => {
    (globalThis as unknown as { window: unknown }).window = { claude: { use: async () => null } }
    expect(await publishSummary(resumo(1))).toContain('não está disponível')
  })
})

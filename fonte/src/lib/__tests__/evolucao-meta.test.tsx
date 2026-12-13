import { existsSync, readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import { ManagerOverview } from '../../components/ManagerOverview'
import { TARGET_PERCENT } from '../config'
import { computeFiscalGoalEvolution } from '../dashboards'
import { buildDataset, parseFile, ProcessingResult } from '../processData'

const arquivo = 'bases-referencia/AcompanhamentodeEtapasdeProcessos(58).xlsx'
const hoje = new Date(2026, 11, 1)

describe.skipIf(!existsSync(arquivo))('evolução da meta por fiscal — base 58', () => {
  let r: ProcessingResult
  beforeAll(async () => { const p = await parseFile(new File([readFileSync(arquivo)], 'b.xlsx')); r = buildDataset(p.rows, p.extraMotives, hoje) })

  it('um cartão por fiscal; meta = 70% do total; último mês fecha com os finalizados atuais', () => {
    const rows = computeFiscalGoalEvolution(r, hoje)
    expect(rows.length).toBe(r.reports.filter((x) => x.metrics.total > 0).length)
    for (const row of rows) {
      const rep = r.reports.find((x) => x.fiscal === row.fiscal)!
      const fin = rep.metrics.archived + rep.metrics.debtNotice + rep.metrics.appeal
      expect(row.total).toBe(rep.metrics.total); expect(row.finalized).toBe(fin)
      expect(row.target).toBe(Math.ceil(TARGET_PERCENT * rep.metrics.total))
      expect(row.months.length).toBeGreaterThan(0); expect(row.months.length).toBeLessThanOrEqual(12)
      expect(row.months[row.months.length - 1].cumulative).toBe(fin)
      expect(row.months[row.months.length - 1].month).toBe('2026-12')
      expect(row.reached).toBe(fin >= row.target)
      expect(row.missing).toBe(Math.max(0, row.target - fin))
      const cum = row.months.map((m) => m.cumulative)
      expect(cum).toEqual([...cum].sort((a, b) => a - b))
    }
  })
  it('o acumulado é coerente com o finalizados por mês', () => {
    for (const row of computeFiscalGoalEvolution(r, hoje)) {
      const first = row.months[0]
      const before = first.cumulative - first.finalized
      expect(before).toBeGreaterThanOrEqual(0)
      expect(before + row.months.reduce((a, m) => a + m.finalized, 0)).toBe(row.finalized)
    }
  })
  it('a tela mostra meta, fiscal e meses', () => {
    const html = renderToStaticMarkup(<ManagerOverview result={r} onPick={() => undefined} mode="meta" />)
    expect(html).toContain('Meta de 70% dos processos abertos em 2026'); expect(html).toContain('Ofício'); expect(html).toContain('Abertos em 2026'); expect(html).not.toContain('30/09'); expect(html).not.toContain('OPÇÃO 2'); expect(html).toContain('Conferência de Ofício Recurso ao CFA')
    expect(html).not.toContain('% acumulado')
    
  })
})

describe('regras da projeção', () => {
  const fake = (finalized: number, total: number, months: Record<string, number>) => ({
    reports: [{ fiscal: 'F', metrics: { total, archived: finalized, debtNotice: 0, appeal: 0 } }],
    monthlyFinalizedAll: Object.entries(months).map(([month, n]) => ({ fiscal: 'F', month, finalized: n }))
  }) as unknown as ProcessingResult
  it('meta atingida: sem projeção', () => {
    const [row] = computeFiscalGoalEvolution(fake(80, 100, { '2026-10': 40, '2026-11': 40 }), hoje)
    expect(row).toMatchObject({ reached: true, missing: 0, monthsToGoal: 0, target: 70 })
  })
  it('abaixo da meta: projeta pelo ritmo dos últimos 3 meses', () => {
    const [row] = computeFiscalGoalEvolution(fake(30, 100, { '2026-10': 6, '2026-11': 6, '2026-12': 6 }), hoje)
    expect(row).toMatchObject({ reached: false, missing: 40, pace: 6, monthsToGoal: 7 })
  })
  it('sem finalizações recentes: não projeta', () => {
    const [row] = computeFiscalGoalEvolution(fake(10, 100, { '2026-05': 10 }), hoje)
    expect(row.monthsToGoal).toBeNull(); expect(row.pace).toBe(0)
  })
})

describe('filtros de fiscal e ano', () => {
  const fake2 = (records: { fiscal: string; month: string; finalized: number }[], totals: Record<string, number>) => ({
    reports: Object.entries(totals).map(([fiscal, total]) => ({ fiscal, metrics: { total, archived: records.filter((r) => r.fiscal === fiscal).reduce((a, r) => a + r.finalized, 0), debtNotice: 0, appeal: 0 } })),
    monthlyFinalizedAll: records
  }) as unknown as ProcessingResult
  const data = fake2([
    { fiscal: 'A', month: '2025-11', finalized: 4 }, { fiscal: 'A', month: '2026-02', finalized: 3 }, { fiscal: 'A', month: '2026-10', finalized: 5 },
    { fiscal: 'B', month: '2026-03', finalized: 2 }, { fiscal: 'B', month: '2026-10', finalized: 1 }
  ], { A: 40, B: 10 })

  it('"Todos os fiscais" soma os fiscais e vem primeiro', () => {
    const rows = computeFiscalGoalEvolution(data, hoje, 12, 2026, true)
    expect(rows[0]).toMatchObject({ fiscal: 'Todos os fiscais', total: 50, finalized: 15 })
    expect(rows[0].months.find((m) => m.month === '2026-10')?.finalized).toBe(6)
    expect(rows.slice(1).map((r) => r.fiscal)).toEqual(['A', 'B'])
  })
  it('ano: janela de janeiro a dezembro; acumulado parte do que já estava finalizado antes', () => {
    const [todos] = computeFiscalGoalEvolution(data, hoje, 12, 2026, true)
    expect(todos.months.map((m) => m.month)).toEqual(Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`))
    expect(todos.months[0].cumulative).toBe(4) // 4 finalizados em nov/2025
    expect(todos.months[11].cumulative).toBe(15)
    const [y2025] = computeFiscalGoalEvolution(data, hoje, 12, 2025, true)
    expect(y2025.months.at(-1)).toMatchObject({ month: '2025-12', cumulative: 4 })
  })
  it('ano futuro não tem meses; sem ano usa os últimos 12 meses', () => {
    expect(computeFiscalGoalEvolution(data, hoje, 12, 2030, true)).toEqual([])
    const [todos] = computeFiscalGoalEvolution(data, hoje, 12, null, true)
    expect(todos.months).toHaveLength(12); expect(todos.months.at(-1)?.month).toBe('2026-12')
  })
})

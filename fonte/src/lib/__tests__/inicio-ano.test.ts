import { existsSync, readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { computeAbertosPorMes, computeInicioAno } from '../inicioAno'
import { computeOverview } from '../overview'
import { computeStatusDashboardRows } from '../dashboards'
import { buildDataset, parseFile, ProcessingResult, RawRow } from '../processData'

const arquivo = 'bases-referencia/Acompanhamento_10.xlsx'
describe.skipIf(!existsSync(arquivo))('quadro 01/01 → hoje (pedido de 12/12/2026)', () => {
  let r: ProcessingResult; let rows: RawRow[]; let extras: Record<string, string[]>
  beforeAll(async () => {
    const p = await parseFile(new File([readFileSync(arquivo)], 'b.xlsx'))
    rows = p.rows; extras = p.extraMotives; r = buildDataset(rows, extras, new Date(2026, 11, 12))
  }, 120000)
  it('as contas fecham e "ativos hoje" bate com o quadro Situação da aba Processos', () => {
    const I = computeInicioAno(r, extras)
    for (const k of ['ia', 'semIa', 'total'] as const) {
      expect(I.start[k] - I.finalized[k]).toBe(I.stay[k])
      expect(I.stay[k] + I.opened[k]).toBe(I.today[k])
    }
    expect(I.start.ia + I.start.semIa).toBe(I.start.total)
    const st = computeStatusDashboardRows(r)
    expect(I.today.total).toBe(st.find((x) => x.tone === 'all')!.active)
    expect(I.today.ia).toBe(st.find((x) => x.tone === 'ai')!.active)
  })
  it('aparece na Visão geral com o mesmo quadro', () => {
    const c = computeOverview(r, rows, extras, [], null, [], () => true).cards.find((x) => x.key === 'inicio')!
    const I = computeInicioAno(r, extras)
    expect(c.table![1]).toEqual(['Ativos em 01/01/2026', String(I.start.ia), String(I.start.semIa), String(I.start.total)].map((x, i) => (i ? Number(x).toLocaleString('pt-BR') : x)))
    expect(c.table![5][0]).toBe('= Ativos hoje')
  })
})

describe.skipIf(!existsSync(arquivo))('abertos no ano por mês (pedido de 13/12/2026)', () => {
  it('soma dos meses = total e ativos <= abertos', async () => {
    const p = await parseFile(new File([readFileSync(arquivo)], 'b.xlsx'))
    const r = buildDataset(p.rows, p.extraMotives, new Date(2026, 11, 13))
    const A = computeAbertosPorMes(r, p.extraMotives)
    expect(A.months.reduce((s, m) => s + m.total, 0)).toBe(A.total)
    for (const m of A.months) { expect(m.ia + m.semIa).toBe(m.total); expect(m.ativos).toBeLessThanOrEqual(m.total) }
  }, 120000)
})

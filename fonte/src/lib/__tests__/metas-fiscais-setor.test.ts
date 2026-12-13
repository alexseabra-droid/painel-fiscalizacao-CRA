import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildDataset, parseFile } from '../processData'
import { computeSectorGoals } from '../sectorGoals'
import { fiscalGoalMatrix, minimo } from '../fiscalSectorGoals'

describe('meta mínima arredonda para cima', () => {
  it('sem erro de ponto flutuante', () => {
    expect(minimo(100 * 0.7)).toBe(70)
    expect(minimo(552 / 3)).toBe(184)
    expect(minimo(191 * 0.8)).toBe(153)
  })
})

const BASE = 'bases-referencia/Acompanhamento_10.xlsx'
describe.skipIf(!existsSync(BASE))('Metas dos Fiscais: metas individuais proporcionais (pedido de 11/12/2026)', () => {
  it('metas 1-3 = setor ÷ fiscais; 4 = 70% de 1+2+3; 7 = 80% da 1; 8 = 80% da 2', async () => {
    const p = await parseFile(new File([readFileSync(BASE)], 'b.xlsx'))
    const r = buildDataset(p.rows, p.extraMotives, new Date(2026, 11, 10))
    const goals = computeSectorGoals(p.rows, p.extraMotives, r, new Date(2026, 11, 10))
    const m = fiscalGoalMatrix(goals, r)
    expect(m.cols.map((c) => c.id)).toEqual([1, 2, 3, 4, 7, 8])
    expect(m.fiscais).toBe(m.rows.length)
    const g = (id: number) => goals.find((x) => x.id === id)!
    for (const id of [1, 2, 3, 7, 8]) expect(m.cols.find((c) => c.id === id)!.totalDone).toBe(g(id).done)
    for (const row of m.rows) {
      const c = row.cells
      for (const id of [1, 2, 3]) expect(c[id]!.target).toBe(Math.ceil(g(id).planned! / m.fiscais))
      expect(c[4]!.target).toBe(Math.ceil((c[1]!.done + c[2]!.done + c[3]!.done) * 0.7 - 1e-9))
      expect(c[4]!.done).toBeLessThanOrEqual(c[1]!.done + c[2]!.done + c[3]!.done)
      expect(c[7]!.target).toBe(Math.ceil(c[1]!.done * 0.8 - 1e-9))
      expect(c[8]!.target).toBe(Math.ceil(c[2]!.done * 0.8 - 1e-9))
    }
    // sem a meta geral do setor no quadro
    expect(JSON.stringify(m.cols)).not.toContain('planned')
  }, 120000)
  it('base com um fiscal só: continua dividindo pelos 3 fiscais do setor (pedido de 11/12/2026)', async () => {
    const p = await parseFile(new File([readFileSync(BASE)], 'b.xlsx'))
    const um = p.rows.find((r) => r.nomeFiscal.startsWith('EBER'))!.nomeFiscal
    const rows = p.rows.filter((r) => r.nomeFiscal === um)
    const r = buildDataset(rows, p.extraMotives, new Date(2026, 11, 10))
    const m = fiscalGoalMatrix(computeSectorGoals(rows, p.extraMotives, r, new Date(2026, 11, 10)), r)
    expect(m.rows).toHaveLength(1)
    expect(m.naBase).toBe(1)
    expect(m.fiscais).toBe(3)
    expect(m.rows[0].cells[1]!.target).toBe(184)
    expect(m.rows[0].cells[2]!.target).toBe(50)
    expect(m.rows[0].cells[3]!.target).toBe(40)
  }, 120000)
})

describe.skipIf(!existsSync(BASE))('Metas do setor com base parcial (pedido de 11/12/2026)', () => {
  it('base de um fiscal: metas 1, 2, 3 e 9 proporcionais; 7 e 8 = 80% do realizado', async () => {
    const p = await parseFile(new File([readFileSync(BASE)], 'b.xlsx'))
    const um = p.rows.find((r) => r.nomeFiscal.startsWith('EBER'))!.nomeFiscal
    const rows = p.rows.filter((r) => r.nomeFiscal === um)
    const r = buildDataset(rows, p.extraMotives, new Date(2026, 11, 10))
    const g = computeSectorGoals(rows, p.extraMotives, r, new Date(2026, 11, 10))
    const by = (id: number) => g.find((x) => x.id === id)!
    expect(by(1).planned).toBe(184); expect(by(1).fullPlanned).toBe(552); expect(by(1).title).toContain('184')
    expect(by(2).planned).toBe(50); expect(by(3).planned).toBe(40); expect(by(9).planned).toBe(234)
    expect(by(7).planned).toBe(Math.ceil(by(1).done! * 0.8 - 1e-9)); expect(by(8).planned).toBe(Math.ceil(by(2).done! * 0.8 - 1e-9))
    expect(by(1).partial).toEqual({ naBase: 1, total: 3 })
    // base completa: nada muda
    const rf = buildDataset(p.rows, p.extraMotives, new Date(2026, 11, 10))
    const gf = computeSectorGoals(p.rows, p.extraMotives, rf, new Date(2026, 11, 10))
    expect(gf.find((x) => x.id === 1)!.planned).toBe(552); expect(gf.find((x) => x.id === 1)!.partial).toBeUndefined()
  }, 120000)
})

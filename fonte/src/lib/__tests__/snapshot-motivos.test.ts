import { existsSync, readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { PF_MOTIVE } from '../config'
import { computeMotives } from '../dashboards'
import { makeSnapshot } from '../snapshot'
import { buildDataset, parseFile, ProcessingResult } from '../processData'

const arquivo = 'bases-referencia/AcompanhamentodeEtapasdeProcessos(59).xlsx'
describe.skipIf(!existsSync(arquivo))('base 59', () => {
  let r: ProcessingResult
  beforeAll(async () => { const p = await parseFile(new File([readFileSync(arquivo)], 'b.xlsx')); r = buildDataset(p.rows, p.extraMotives, new Date(2026, 11, 1)) })
  it('totais da carga batem com os indicadores', () => {
    const s = makeSnapshot(r, ['b.xlsx'], new Date(2026, 11, 1))
    expect(s).toMatchObject({ active: 229, finalized: 1516, overdue: 229, pf: 40, pj: 318 })
    expect(Object.values(s.fiscals).reduce((a, f) => a + f.active, 0)).toBe(229)
  })
  it('motivos: todos os processos (arquivados inclusive); soma = total; PF concentrado em Falta de Registro Profissional', () => {
    const m = computeMotives(r)
    expect(m.total).toBe(1745) // 229 ativos + 1516 finalizados = processos da base
    expect(m.total).toBe(r.processRecords.length)
    expect(m.rows.reduce((a, row) => a + row.total, 0)).toBe(1745)
    const pf = m.rows.find((row) => row.motive === PF_MOTIVE)
    expect(pf?.pf).toBeGreaterThanOrEqual(40); expect(pf?.pj).toBe(0)
  })
})

describe('motivos por ano', () => {
  it('filtra pelo ano do número do processo', () => {
    const p = (num: string, motive: string, personType: string) => ({ processNumber: num, motive, personType, latestDate: null })
    const r = { allProcesses: [p('1/2026', 'A', 'PF'), p('2/2026', 'A', 'PJ'), p('3/2025', 'B', 'PJ')] } as never
    expect(computeMotives(r, '2026')).toMatchObject({ total: 2, rows: [{ motive: 'A', pf: 1, pj: 1, total: 2 }] })
    expect(computeMotives(r, '2025').total).toBe(1)
    expect(computeMotives(r).total).toBe(3)
  })
})

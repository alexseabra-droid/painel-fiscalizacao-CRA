import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildDataset, parseFile } from '../processData'
import { computeTempoFechamento } from '../tempoFechamento'

describe('tempo de fechamento', () => {
  it('média e mediana em dias; recorte pelos fechados a partir da data', () => {
    const rec = (fiscal: string, a: string, f: string | null) => ({ number: '1/2026', year: 2026, fiscal, closed: Boolean(f), firstDate: new Date(a + 'T12:00:00'), finalDate: f ? new Date(f + 'T12:00:00') : null })
    const result = { processRecords: [rec('FISCAL A', '2026-01-10', '2026-03-21'), rec('FISCAL A', '2026-02-01', '2026-10-15'), rec('FISCAL A', '2026-03-01', null)] } as any
    const d = computeTempoFechamento(result, new Date(2026, 9, 1))
    expect(d.rows[0].year).toEqual({ closed: 2, avg: Math.round((70 + 256) / 2), median: Math.round((70 + 256) / 2) })
    expect(d.rows[0].since).toEqual({ closed: 1, avg: 256, median: 256 })
  })
})

const BASE = 'bases-referencia/Acompanhamento_10.xlsx'
describe.skipIf(!existsSync(BASE))('tempo de fechamento — base real', () => {
  it('bate com a conta exploratória (Eber 201 fechados, média 87, mediana 77)', async () => {
    const p = await parseFile(new File([readFileSync(BASE)], 'b.xlsx'))
    const d = computeTempoFechamento(buildDataset(p.rows, p.extraMotives, new Date(2026, 11, 10)), new Date(2026, 9, 1))
    const eber = d.rows.find((r) => r.fiscal.startsWith('EBER'))!
    expect(eber.year).toMatchObject({ closed: 201, avg: 87 })
    expect(d.total.year.closed).toBe(517)
    expect(d.rows.reduce((a, r) => a + (r.ia ? 0 : r.since.closed), 0)).toBe(d.total.since.closed)
  }, 120000)
})

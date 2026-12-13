import { existsSync, readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { computeStatusMetrics } from '../dashboards'
import { buildDataset, parseFile, ProcessingResult, RawRow } from '../processData'
import { rowsOfYear } from '../yearFilter'

const arquivo = 'bases-referencia/Acompanhamento_10.xlsx'
describe.skipIf(!existsSync(arquivo))('filtro de ano global (sem recarregar a base)', () => {
  let rows: RawRow[]; let full: ProcessingResult
  const now = new Date(2026, 11, 4)
  beforeAll(async () => { const p = await parseFile(new File([readFileSync(arquivo)], 'a.xlsx')); rows = p.rows; full = buildDataset(rows, p.extraMotives, now) }, 120000)

  it('cada ano gera só os processos daquele ano e a soma dos anos fecha com o total', () => {
    const years = [...new Set(full.processRecords.map((r) => r.year))]
    let ativos = 0, finalizados = 0, total = 0
    for (const y of years) {
      const r = buildDataset(rowsOfYear(rows, String(y)), {}, now)
      expect(r.processRecords.every((x) => x.year === y)).toBe(true)
      const s = computeStatusMetrics(r)
      expect(s.active + s.finalized).toBe(s.total); expect(s.total).toBe(r.processRecords.length)
      ativos += s.active; finalizados += s.finalized; total += s.total
    }
    const all = computeStatusMetrics(full)
    expect({ ativos, finalizados, total }).toEqual({ ativos: all.active, finalizados: all.finalized, total: all.total })
    expect(total).toBe(4625)
  }, 120000)
  it('2026 tem 1.306 processos', () => {
    expect(buildDataset(rowsOfYear(rows, '2026'), {}, now).processRecords).toHaveLength(1306)
  }, 60000)
})

describe.skipIf(!existsSync(arquivo))('fase Enviado CI ao Financeiro', () => {
  it('17 processos estão nessa fase (último andamento é o envio da CI) e o filtro os encontra', async () => {
    const p = await parseFile(new File([readFileSync(arquivo)], 'a.xlsx'))
    const r = buildDataset(p.rows, p.extraMotives, new Date(2026, 11, 4))
    const { defaultFilters, filterProcesses } = await import('../filters')
    const found = filterProcesses(r.allProcesses, { ...defaultFilters, phase: 'Enviado CI ao Financeiro' })
    expect(found).toHaveLength(17)
    expect(found.every((x) => /CI AO FINANCEIRO/i.test(x.latestStatus) || x.currentPhase === 'Enviado CI ao Financeiro')).toBe(true)
  }, 120000)
})

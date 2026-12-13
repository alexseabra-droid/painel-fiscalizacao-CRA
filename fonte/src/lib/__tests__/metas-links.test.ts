import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { buildDataset, parseFile } from '../processData'
import { computeSectorGoals } from '../sectorGoals'
import { defaultFilters, filterProcesses } from '../filters'

const BASE = 'bases-referencia/Acompanhamento_10.xlsx'
/** Link das Metas do setor para a aba Processos: cada número por fiscal abre exatamente esses processos. */
describe.skipIf(!existsSync(BASE))('metas do setor → aba Processos', () => {
  it('quantidade do link = número mostrado na meta, por fiscal e no total', async () => {
    const p = await parseFile(new File([readFileSync(BASE)], 'base.xlsx'))
    const r = buildDataset(p.rows, p.extraMotives, new Date(2026, 11, 10))
    const rows = [...r.allProcesses, ...(r.archivedProcesses || [])]
    const goals = computeSectorGoals(p.rows, p.extraMotives, r, new Date(2026, 11, 10))
    let checked = 0
    for (const g of goals) {
      if (!g.fiscalNumbers || !g.byFiscal) continue
      for (const row of g.byFiscal.rows) {
        const nums = g.fiscalNumbers[String(row[0])]
        expect(nums?.length ?? 0).toBe(row[1])
        expect(filterProcesses(rows, { ...defaultFilters, numbers: nums }).length).toBe(row[1])
        checked++
      }
    }
    expect(checked).toBeGreaterThan(10)
  }, 120000)
})

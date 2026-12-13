import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { buildDataset, parseFile } from '../processData'
import { defaultFilters, filterProcesses } from '../filters'
import { computeMotives } from '../dashboards'

const BASE = existsSync('/tmp/f14.xlsx') ? '/tmp/f14.xlsx' : 'bases-referencia/Acompanhamento_10.xlsx'

/** Aba Processos (e Motivos) = todos os processos da base, arquivados inclusive (pedido de 10/12/2026). */
describe.skipIf(!existsSync(BASE))('aba Processos com todos os processos', () => {
  it('por fiscal e ano, a tabela tem os mesmos processos da base (= abertos da meta)', async () => {
    const p = await parseFile(new File([readFileSync(BASE)], 'base.xlsx'))
    const r = buildDataset(p.rows, p.extraMotives, new Date(2026, 11, 10))
    const rows = [...r.allProcesses, ...(r.archivedProcesses || [])]
    expect(rows.length).toBe(r.processRecords.length)
    expect(new Set(rows.map((x) => x.processNumber)).size).toBe(rows.length)
    expect(computeMotives(r).total).toBe(rows.length)
    for (const fiscal of new Set(r.processRecords.map((x) => x.fiscal))) {
      const recs = r.processRecords.filter((x) => x.fiscal === fiscal && x.year === 2026).length
      expect(filterProcesses(rows, { ...defaultFilters, view: 'Ambos', fiscal, year: '2026' }).length).toBe(recs)
    }
    expect(filterProcesses(rows, { ...defaultFilters, view: 'Finalizados' }).length).toBe(r.processRecords.filter((x) => x.closed).length)
  }, 120000)
})

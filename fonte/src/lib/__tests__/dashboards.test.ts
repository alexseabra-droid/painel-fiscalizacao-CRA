import { existsSync, readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { computeGlobalMetrics, computeMonthlyFinalized, computeMonthlyStock, computeStatusDashboardRows, computeStatusMetrics } from '../dashboards'
import { ALL_FISCALS, defaultFilters, filterProcesses } from '../filters'
import { buildDataset, ProcessingResult, parseFile } from '../processData'

const arquivo = 'bases-referencia/AcompanhamentodeEtapasdeProcessos(59).xlsx'

describe.skipIf(!existsSync(arquivo))('dashboards — base 59 (data-base 01/12/2026)', () => {
  let r: ProcessingResult
  beforeAll(async () => {
    const p = await parseFile(new File([readFileSync(arquivo)], 'base59.xlsx'))
    r = buildDataset(p.rows, p.extraMotives, new Date(2026, 11, 1))
  })

  it('métricas globais e de status (arquivados contam como finalizados)', () => {
    const g = computeGlobalMetrics(r)
    expect(g.total).toBe(1745)
    expect(g.overdue).toBe(229)
    expect(g.completed).toBeCloseTo(1516 / 1745, 4)
    expect(g.missing).toBe(0)
    expect(computeStatusMetrics(r)).toEqual({ active: 229, finalized: 1516, total: 1745 })
  })

  it('recortes com e sem Alexandre', () => {
    const rows = computeStatusDashboardRows(r).map(({ label, active, finalized, total }) => ({ label, active, finalized, total }))
    expect(rows).toEqual([
      { label: 'Com Alexandre', active: 229, finalized: 1516, total: 1745 },
      { label: 'Sem Alexandre', active: 140, finalized: 975, total: 1115 },
      // Criados pela IA = processos do Alexandre com número /2025 em diante (366; recontagem em Python). Sem a IA = todos − IA.
      { label: 'Sem a IA', active: 161, finalized: 1218, total: 1379 },
      { label: 'Alexandre — criados pela IA', active: 68, finalized: 298, total: 366 },
      { label: 'Alexandre — antes da IA', active: 21, finalized: 243, total: 264 }
    ])
  })

  it('dashboards mensais sempre trazem out/nov/dez', () => {
    expect(computeMonthlyFinalized(r, 2026).map((m) => m.month)).toEqual(expect.arrayContaining(['2026-10', '2026-11', '2026-12']))
    expect(computeMonthlyStock(r, 2026).map((m) => m.month)).toEqual(['2026-10', '2026-11', '2026-12'])
  })

  it('filtros: sem filtro devolve tudo; finalizados ficam por último; fiscal restringe', () => {
    const todos = filterProcesses(r.allProcesses, defaultFilters)
    expect(todos).toHaveLength(r.allProcesses.length)
    const ativos = filterProcesses(r.allProcesses, { ...defaultFilters, view: 'Ativos' })
    const finalizados = filterProcesses(r.allProcesses, { ...defaultFilters, view: 'Finalizados' })
    expect(ativos.length + finalizados.length).toBe(todos.length)
    const fiscal = r.reports[0].fiscal
    expect(filterProcesses(r.allProcesses, { ...defaultFilters, fiscal }).every((row) => row.fiscal === fiscal)).toBe(true)
    expect(defaultFilters.fiscal).toBe(ALL_FISCALS)
  })
})

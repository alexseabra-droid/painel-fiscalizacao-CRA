import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { computeStatusDashboardRows, computeStatusMetrics } from '../dashboards'
import { computeMeta, computeSectorMeta4, computeStockMeta } from '../meta'
import { buildDataset, parseFile } from '../processData'
import { computeSectorGoals } from '../sectorGoals'
import { BASE_TESTE } from './base-teste'

/**
 * Conferente de números: o app tem de bater com a recontagem independente em Python (conferencia/conferir.py),
 * que segue as regras do CLAUDE.md sem usar o código do app. Se algo divergir, a mudança não vai para o ar.
 */
const temPython = spawnSync('python3', ['-c', 'import pandas']).status === 0
const HOJE = new Date(2026, 11, 8)

describe.skipIf(!temPython || !existsSync(BASE_TESTE))('conferente de números (recontagem independente)', () => {
  it('app e recontagem em Python dão os mesmos números', async () => {
    const p = await parseFile(new File([readFileSync(BASE_TESTE)], 'base.xlsx'))
    const r = buildDataset(p.rows, p.extraMotives, HOJE)
    const status = computeStatusMetrics(r)
    const ia = computeStatusDashboardRows(r).find((row) => row.tone === 'ai')!
    const meta = computeStockMeta(r, HOJE)!
    const ano = computeMeta(r, HOJE)!
    const m4 = computeSectorMeta4(r, HOJE)!
    const app = {
      total: status.total, ativos: status.active, finalizados: status.finalized, ia_total: ia.total, ia_ativos: ia.active,
      meta_estoque: meta.total.base, meta_alvo: meta.total.target, meta_finalizados: meta.total.finalized,
      por_fiscal: Object.fromEntries(meta.rows.map((m) => [m.fiscal, { estoque: m.base, finalizados: m.finalized }])),
      meta_ano: { abertos: ano.total.base, alvo: ano.total.target, finalizados: ano.total.finalized, por_fiscal: Object.fromEntries(ano.rows.map((m) => [m.fiscal, { abertos: m.base, finalizados: m.finalized }])) },
      meta4: { abertos: m4.total.base, alvo: m4.total.target, finalizados: m4.total.finalized, por_fiscal: Object.fromEntries(m4.rows.map((m) => [m.fiscal, { abertos: m.base, finalizados: m.finalized }])) }
    }
    // Metas do setor (1, 2, 3, 7, 8: realizado e por fiscal; 9: realizado) e aba Processos (arquivados inclusive).
    const goals = computeSectorGoals(p.rows, p.extraMotives, r, HOJE)
    const setor: Record<string, unknown> = {}
    for (const g of goals) {
      if ([1, 2, 3, 7, 8].includes(g.id)) setor[g.id] = { total: g.done, por_fiscal: Object.fromEntries((g.byFiscal?.rows || []).filter((row) => row[0] !== 'Total').map((row) => [String(row[0]), Number(row[1])]).sort((a, b) => String(a[0]).localeCompare(String(b[0])))) }
      if (g.id === 9) setor[9] = { total: g.done }
    }
    Object.assign(app, { processos_aba: r.allProcesses.length + (r.archivedProcesses?.length || 0), setor })
    const py = JSON.parse(execFileSync('python3', ['conferencia/conferir.py', '--data', '2026-12-08', BASE_TESTE], { encoding: 'utf8', maxBuffer: 1 << 24 }))
    delete py.registros
    expect(app).toEqual(py)
  }, 120000)
})

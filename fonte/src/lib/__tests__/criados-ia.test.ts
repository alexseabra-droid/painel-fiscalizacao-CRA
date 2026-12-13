import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { buildDataset, parseFile } from '../processData'
import { computeStatusDashboardRows } from '../dashboards'
import { BASE_TESTE } from './base-teste'

it('criados com a IA: total, ativos e finalizados fecham com os demais cartões', async () => {
  const p = await parseFile(new File([readFileSync(BASE_TESTE)], 'a.xlsx'))
  const rows = computeStatusDashboardRows(buildDataset(p.rows, p.extraMotives, new Date(2026, 11, 8)))
  const all = rows.find((r) => r.tone === 'all')!, ia = rows.find((r) => r.tone === 'ai')!, semIa = rows.find((r) => r.tone === 'without-ai')!
  expect(ia.total).toBe(ia.active + ia.finalized)
  expect(ia.active + semIa.active).toBe(all.active)
  expect(ia.total).toBeGreaterThan(0)
}, 60000)

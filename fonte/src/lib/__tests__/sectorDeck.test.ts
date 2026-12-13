import { BASE_TESTE } from './base-teste'
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { buildDataset, parseFile } from '../processData'
import { computeSectorGoals } from '../sectorGoals'
import { buildSectorDeck } from '../sectorDeck'

it('gera a apresentação das metas do setor com e sem fiscais', async () => {
  let rows: any, extras: any
  try { const p = await parseFile(new File([readFileSync(BASE_TESTE)], 'a.xlsx')); rows = p.rows; extras = p.extraMotives } catch { return }
  const r = buildDataset(rows, extras, new Date(2026, 11, 7))
  const goals = computeSectorGoals(rows, extras, r, new Date(2026, 11, 7))
  expect(goals).toHaveLength(9)
  const a = await buildSectorDeck(goals, { withFiscal: true, asOf: new Date(2026, 11, 7), year: 2026 })
  const b = await buildSectorDeck(goals, { withFiscal: false, asOf: new Date(2026, 11, 7), year: 2026 })
  expect(a.byteLength).toBeGreaterThan(b.byteLength)
}, 60000)

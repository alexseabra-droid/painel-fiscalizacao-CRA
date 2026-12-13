import { readFileSync, existsSync } from 'node:fs'
import { expect, it } from 'vitest'
import { buildDataset, parseFile } from '../processData'
import { computeMeta, computeSectorMeta4, computeStockFlow, computeStockMeta, META_END, metaClosed, metaCutoff } from '../meta'
import { computeSectorGoals } from '../sectorGoals'

it('limita a meta a 31/12 do ano da meta', () => {
  expect(metaClosed(new Date(2026, 11, 31, 22))).toBe(false)
  expect(metaClosed(new Date(2027, 0, 1, 0, 1))).toBe(true)
  expect(metaCutoff(new Date(2027, 2, 10)).getTime()).toBe(META_END.getTime())
})

const BASE = 'bases-referencia/Acompanhamento_10.xlsx'
it.skipIf(!existsSync(BASE))('em 2027 a meta de 2026 fica congelada em 31/12/2026', async () => {
  const p = await parseFile(new File([readFileSync(BASE)], 'a.xlsx'))
  const r = buildDataset(p.rows, p.extraMotives, new Date(2026, 11, 8))
  // Simula finalizações em janeiro de 2027: a meta não pode mudar.
  const dec31 = computeMeta(r, new Date(2026, 11, 31, 23, 59))!
  const jan = computeMeta(r, new Date(2027, 0, 20))!
  expect(jan.total.finalized).toBe(dec31.total.finalized)
  expect(jan.months).toHaveLength(12); expect(jan.months.at(-1)).toBe('2026-12')
  // Estoque de 30/09 (fluxo do estoque) também congela.
  const stockDec = computeStockMeta(r, new Date(2026, 11, 31, 23, 59))!, stockJan = computeStockMeta(r, new Date(2027, 0, 20))!
  expect(stockJan.total.finalized).toBe(stockDec.total.finalized)
  expect(stockJan.months).toEqual(['2026-10', '2026-11', '2026-12'])
  const flow = computeStockFlow(r, new Date(2027, 0, 20))
  expect(flow.at(-1)!.ending).toBe(stockJan.total.base - stockJan.total.finalized)
  const g4 = computeSectorGoals(p.rows, p.extraMotives, r, new Date(2027, 0, 20)).find((g) => g.id === 4)!
  const m4 = computeSectorMeta4(r, new Date(2026, 11, 31, 23, 59))!
  expect(g4.done).toBe(m4.total.finalized); expect(g4.planned).toBe(m4.total.target)
  expect(g4.lines.some((l) => /31\/12\/2026 \(resultado final\)/.test(l.label))).toBe(true)
}, 60000)

it('finalização em janeiro de 2027 não conta na meta de 2026', () => {
  const row = (n: string, a: string, d: string) => ({ numeroProcesso: n, nomeFiscal: 'Eber Teste', nomeFiscalizado: 'X', numeroCNPJ: '12345678000199', andamento: a, dataAndamento: new Date(d), sourceFile: 't', sourceSheet: 't', sourceRow: 1 })
  const rows = [
    row('00001/2026', 'FISC - TERMO DE ABERTURA', '2026-05-01T12:00:00'), row('00001/2026', 'ARQUIVADO', '2026-11-10T12:00:00'),
    row('00002/2026', 'FISC - TERMO DE ABERTURA', '2026-05-01T12:00:00'), row('00002/2026', 'ARQUIVADO', '2027-01-10T12:00:00'),
    row('00003/2026', 'FISC - TERMO DE ABERTURA', '2026-05-01T12:00:00')
  ] as any
  const r = buildDataset(rows, {}, new Date(2027, 0, 20))
  const m = computeMeta(r, new Date(2027, 0, 20))!
  expect(m.total.base).toBe(3)
  expect(m.total.finalized).toBe(1)
  expect(computeStockFlow(r, new Date(2027, 0, 20)).at(-1)!.ending).toBe(2)
})

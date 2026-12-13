import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { buildDataset, parseFile } from '../processData'
import { computeMeta } from '../meta'
import { META_YEAR, TARGET_PERCENT } from '../config'

const BASE = existsSync('/tmp/f14.xlsx') ? '/tmp/f14.xlsx' : 'bases-referencia/Acompanhamento_10.xlsx'

/** Meta dos fiscais (desde 09/12/2026): 70% dos processos abertos no ano. */
describe.skipIf(!existsSync(BASE))('meta dos fiscais = 70% dos abertos no ano', () => {
  it('base = abertos no ano; meta = 70%; total soma só fiscais com meta', async () => {
    const p = await parseFile(new File([readFileSync(BASE)], 'base.xlsx'))
    const r = buildDataset(p.rows, p.extraMotives, new Date(2026, 11, 8))
    const m = computeMeta(r)!
    const jan = (x: { firstDate: Date | null }) => Boolean(x.firstDate && x.firstDate.getFullYear() === META_YEAR && x.firstDate.getMonth() === 0)
    const all = r.processRecords.filter((x) => x.year === META_YEAR)
    // Abertos em janeiro: só no total geral, na linha do fiscal do Projeto IA.
    expect(m.rows.reduce((s, x) => s + x.base, 0)).toBe(all.length)
    for (const row of m.rows) {
      const recs = all.filter((x) => (row.applies ? x.fiscal === row.fiscal && !jan(x) : x.fiscal === row.fiscal || jan(x)))
      expect(row.base).toBe(recs.length)
      expect(row.target).toBe(Math.ceil(TARGET_PERCENT * row.base))
      expect(row.finalized).toBe(recs.filter((x) => x.closed).length)
    }
    const withGoal = m.rows.filter((x) => x.applies)
    expect(m.total.base).toBe(withGoal.reduce((s, x) => s + x.base, 0))
    expect(m.total.finalized).toBe(withGoal.reduce((s, x) => s + x.finalized, 0))
    expect(m.rows.find((x) => x.fiscal === m.highlightedFiscal)?.applies).toBe(false)
  }, 120000)
})

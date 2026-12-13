import { describe, expect, it } from 'vitest'
import { freshnessWarnings, parseBR } from '../basesFreshness'
describe('defasagem das bases', () => {
  const today = new Date(2026, 11, 12)
  it('avisa andamentos antigos e recebimentos atrás', () => {
    const w = freshnessWarnings({ andamentos: [{ name: 'a.xlsx', last: new Date(2026, 10, 1), loadedAt: '' }], receipts: [{ name: 'r.xlsx', ref: parseBR('gerado 01/10/2026') }], registro: null }, today)
    expect(w.length).toBe(2); expect(w[0].text).toContain('a.xlsx')
  })
  it('sem aviso quando em dia', () => {
    expect(freshnessWarnings({ andamentos: [{ name: 'a', last: new Date(2026, 11, 10), loadedAt: '' }], receipts: [{ name: 'r', ref: new Date(2026, 11, 9) }], registro: null }, today)).toEqual([])
  })
})

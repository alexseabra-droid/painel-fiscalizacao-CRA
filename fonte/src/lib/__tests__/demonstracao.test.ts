import { describe, expect, it } from 'vitest'
import { demoBase, demoMailto, DEMO_FISCAIS, isDemo, setDemo } from '../demo'
import { buildDataset } from '../processData'
import { computeSectorGoals } from '../sectorGoals'
import { fiscalGoalMatrix } from '../fiscalSectorGoals'
import { loadCobranca, saveCobranca } from '../cobranca'
import { publishSummary } from '../summary'

describe('modo demonstração (pedido de 11/12/2026)', () => {
  const hoje = new Date(2026, 11, 11)
  it('base fictícia processa e alimenta as telas de metas', () => {
    const d = demoBase(hoje)
    expect(d.rows.length).toBeGreaterThan(5000)
    expect(new Set(d.rows.map((r) => r.nomeFiscal))).toEqual(new Set(DEMO_FISCAIS))
    expect(d.rows.every((r) => /EXEMPLO|FICTÍCIA/.test(r.nomeFiscalizado))).toBe(true)
    expect(d.rows.every((r) => r.dataAndamento! <= hoje)).toBe(true)
    const r = buildDataset(d.rows, d.extras, hoje)
    expect(r.processRecords.length).toBeGreaterThan(1500)
    const m = fiscalGoalMatrix(computeSectorGoals(d.rows, d.extras, r, hoje), r)
    expect(m.rows).toHaveLength(3)
    expect(demoBase(hoje).rows.length).toBe(d.rows.length) // sempre os mesmos números
  }, 60000)
  it('não lê nem grava dados reais enquanto ativo', async () => {
    setDemo(true)
    try {
      expect(isDemo()).toBe(true)
      expect(loadCobranca()).toEqual([])
      expect(saveCobranca([])).toBe(false)
      expect(await publishSummary({} as never)).toContain('demonstração')
    } finally { setDemo(false) }
  })
})

describe('e-mail da demonstração', () => {
  it('monta mailto só com o endereço do painel, sem dado real', () => {
    const m = demoMailto('https://exemplo.github.io/painel/', 'CRA-XX')
    expect(m.startsWith('mailto:?subject=')).toBe(true)
    const body = decodeURIComponent(m.split('&body=')[1])
    expect(body).toContain('https://exemplo.github.io/painel/')
    expect(body).toContain('dados fictícios')
    expect(decodeURIComponent(m.split('subject=')[1].split('&')[0])).toContain('CRA-XX')
  })
})

it('mailto com destinatário', () => {
  expect(demoMailto('https://x.y/', 'CRA-XX', 'fulano@exemplo.com').startsWith('mailto:fulano@exemplo.com?subject=')).toBe(true)
})

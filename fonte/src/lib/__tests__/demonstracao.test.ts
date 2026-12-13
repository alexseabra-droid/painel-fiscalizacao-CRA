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
      expect(loadCobranca().length).toBeGreaterThan(10) // cobrança FICTÍCIA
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

describe('relatórios fictícios da demonstração', () => {
  it('recebimentos, registros e cobrança ligados às empresas inventadas, sem dado real', async () => {
    const { demoFinance } = await import('../demo')
    const f = demoFinance(new Date(2026, 11, 13))
    expect(f.payments.length).toBeGreaterThan(100)
    expect(f.registros.length).toBeGreaterThan(50)
    const base = demoBase(new Date(2026, 11, 13)), cn = new Set(base.rows.map((r) => r.numeroCNPJ.replace(/\D/g, '')))
    expect(f.payments.every((p) => cn.has(p.cnpj) && /EXEMPLO|FICTÍCIA/.test(p.name))).toBe(true)
    expect(f.payments.some((p) => /multa/i.test(p.tipo))).toBe(true)
    expect(f.payments.some((p) => /anuidade/i.test(p.tipo))).toBe(true)
    expect(f.registros.some((r) => cn.has(r.cnpj))).toBe(true)
    expect(f.registros.every((r) => r.number.startsWith('DEMO-'))).toBe(true)
  })
})

it('diário de bordo fictício na demonstração', async () => {
  const { loadLocal } = await import('../diario')
  setDemo(true)
  try { const l = loadLocal(); expect(l.length).toBeGreaterThan(3); expect(l.some((e) => e.status === 'resolvido')).toBe(true) } finally { setDemo(false) }
  expect(loadLocal()).toEqual([]) // fora da demonstração não aparece nada
})

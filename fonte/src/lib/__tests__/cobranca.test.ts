import { describe, expect, it } from 'vitest'
import { cobrancaYear, parseList } from '../cobranca'

// Exemplo fictício (valores inventados), no formato da lista de CIs ao Financeiro.
const LISTA = `CI Nº. 1 - Janeiro 2026 - enviado em 29/01/2026 - R$ 1.000,50
CI Nº. 2 - Fevereiro 2026 - enviado em 05/02/2026 - R$ R$ 2.000,00
Retirada de PAF 00001/2025 da execução fiscal - 15/05/2026 - (300,25)
CI Nº. 9 - Dezembro 2025 - enviado em 04/12/2025 - R$ 99,00
linha sem valor`

describe('encaminhado para cobrança', () => {
  it('lê as linhas, retirada negativa e total por ano', () => {
    const { items, ignored } = parseList(LISTA)
    expect(items).toHaveLength(4)
    expect(ignored).toEqual(['linha sem valor'])
    expect(items.find((c) => c.text.startsWith('Retirada'))!.value).toBe(-300.25)
    const y = cobrancaYear(items, 2026)
    expect(y).toMatchObject({ sent: 3000.5, removed: -300.25, total: 2700.25, count: 2 })
    expect(items[1]).toMatchObject({ date: '2026-01-29', text: 'CI Nº. 1 - Janeiro 2026 - enviado em 29/01/2026' })
  })
})

describe('cobrança na Visão geral e no resumo (pedido de 11/12/2026)', () => {
  it('cartão próprio e linha nos principais resultados, mesmo sem relatório de recebimentos', async () => {
    const { demoBase } = await import('../demo')
    const { buildDataset } = await import('../processData')
    const { computeOverview } = await import('../overview')
    const { summaryData } = await import('../summaryData')
    const hoje = new Date(2026, 11, 11)
    const d = demoBase(hoje)
    const r = buildDataset(d.rows, d.extras, hoje)
    const { items } = parseList(LISTA)
    const o = computeOverview(r, d.rows, d.extras, [], null, items, () => true)
    const card = o.cards.find((c) => c.key === 'cobranca')!
    expect(card.kicker).toBe(`ENCAMINHADO PARA COBRANÇA ${o.year}`)
    expect(card.value).toContain('2.700,25')
    expect(summaryData(r, d.rows, d.extras, [], items).cobranca).toMatchObject({ total: 2700.25, count: 2 })
    expect(computeOverview(r, d.rows, d.extras, [], null, items, (t) => t !== 'pagas').cards.some((c) => c.key === 'cobranca')).toBe(false)
  }, 60000)
})

describe('lâmina dos últimos 3 anos (pedido de 12/12/2026)', () => {
  it('total por ano, ano sem lista = não informado, mesma lâmina no PPTX', async () => {
    const { cobrancaLastYears } = await import('../cobranca')
    const { cobAnosFrame } = await import('../summaryStoryboard')
    const { items } = parseList(LISTA)
    const anos = cobrancaLastYears(items, 2026)
    expect(anos).toEqual([{ year: 2024, total: 0, count: 0, informed: false }, { year: 2025, total: 99, count: 1, informed: true }, { year: 2026, total: 2700.25, count: 2, informed: true }])
    const f = cobAnosFrame(anos)
    expect(f.bars!.map((b) => b.label)).toEqual(['2025', '2026'])
    expect(f.table![1]).toEqual(['2024', 'não informado'])
    expect(f.table!.find((r) => r[0] === 'SOMA')![1]).toContain('2.799,25'); expect(f.table![f.table!.length - 1][0]).toBe('MÉDIA POR ANO')
    const { captureDecks } = await import('../deckHost')
    const { buildSummaryDeck } = await import('../summaryDeck')
    const fake = { regional: 'CRA-XX', nome: 'Exemplo', asOf: new Date(2026, 11, 12), year: 2026, since: 2021, carteira: { total: 1, active: 1, finalized: 0 }, ia: null, meta: null, meta4: null, goals: [], exec: null, inad: null, pagas: null,
      cobranca: { year: 2026, total: 2700.25, sent: 3000.5, removed: -300.25, count: 2, anos } }
    const slides = await captureDecks([{ name: 'resumo', build: () => buildSummaryDeck(fake as never) }])
    expect(slides.failed).toEqual([])
    expect(JSON.stringify(slides)).toContain('ÚLTIMOS 3 ANOS')
  })
})

describe('contagem de CIs (12/12/2026)', () => {
  it('linha de complemento entra no valor mas não conta como CI', () => {
    const { items } = parseList(`CI Nº. 1 - Janeiro 2026 - enviado em 29/01/2026 - R$ 100,00
CI Nº. 2 - Fevereiro 2026 - enviado em 05/02/2026 - R$ 200,00
Complemento para o total informado pela coordenação - 12/12/2026 - R$ 50,00`)
    expect(cobrancaYear(items, 2026)).toMatchObject({ total: 350, count: 2 })
  })
})

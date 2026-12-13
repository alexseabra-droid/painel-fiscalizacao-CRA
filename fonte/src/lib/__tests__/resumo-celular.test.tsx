import { existsSync, readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import { MobileSummary, SummaryView } from '../../components/MobileSummary'
import { computeOverview, portfolioRows } from '../overview'
import { buildSummary, MobileSummary as Summary, subscribeSummary, SummaryState } from '../summary'
import { buildDataset, parseFile, ProcessingResult, RawRow } from '../processData'

const arquivo = 'bases-referencia/Acompanhamento_10.xlsx'
describe.skipIf(!existsSync(arquivo))('resumo para o celular — só os resumos da Visão geral', () => {
  let r: ProcessingResult; let s: Summary; let rows: RawRow[]; let extras: Record<string, string[]>
  beforeAll(async () => {
    const p = await parseFile(new File([readFileSync(arquivo)], 'b.xlsx'))
    rows = p.rows; extras = p.extraMotives
    r = buildDataset(p.rows, p.extraMotives, new Date(2026, 11, 1))
    s = buildSummary(r, ['b.xlsx'], { rows: p.rows, extras: p.extraMotives, payments: [], registros: null, cobranca: [] }, new Date(2026, 11, 1, 10, 0))
  })
  it('traz os cards da Visão geral e a carteira por fiscal com os mesmos números', () => {
    expect(s.version).toBe(2)
    const keys = s.overview.cards.map((c) => c.key)
    expect(keys).toContain('setor')
    expect(s.overview).toEqual(computeOverview(r, rows, extras, [], null, [], () => true))
    const { sum } = portfolioRows(r)
    expect(s.carteira.sum).toEqual(sum)
    expect(s.carteira.rows.reduce((a, x) => a + x.total, 0)).toBe(sum.total)
    expect(s.carteira.period).toMatch(/^processos de \d{4}/)
    expect(s).not.toHaveProperty('motives'); expect(s).not.toHaveProperty('fiscals')
  })
  it('não leva número de processo nem nome de fiscalizado', () => {
    const json = JSON.stringify(s)
    for (const row of r.allProcesses.slice(0, 50)) {
      expect(json).not.toContain(row.processNumber)
      if (row.inspectedName.length > 8) expect(json).not.toContain(row.inspectedName)
    }
  })
  it('a tela do celular mostra só Principais resultados', () => {
    const html = renderToStaticMarkup(<SummaryView s={s} />)
    expect(html).toContain('Principais resultados de'); expect(html).not.toContain('Carteira por fiscal') // saiu a pedido de 11/12/2026 (CRA-BA)
    expect(html).not.toContain('Motivos mais frequentes'); expect(html).not.toContain('Vencidos')
  })
})

describe('tela do celular', () => {
  it('sem dados e sem armazenamento, mostra mensagem e o botão do sistema completo', () => {
    const html = renderToStaticMarkup(<MobileSummary onOpenFull={() => {}} />)
    expect(html).toContain('Painel da Fiscalização CRA • Resumo'); expect(html).toContain('Abrir o sistema completo'); expect(html).toContain('Carregando')
  })
  it('sem o recurso de dados, a assinatura informa indisponível e pode ser encerrada', async () => {
    const estados: SummaryState[] = []
    const stop = subscribeSummary((e) => estados.push(e))
    await new Promise((r) => setTimeout(r, 20))
    stop()
    expect(estados[0]).toMatchObject({ loading: true })
    expect(estados[estados.length - 1]).toMatchObject({ loading: false, summary: null, unavailable: true })
  })
})

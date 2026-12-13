import { describe, expect, it } from 'vitest'
import { generatedPaidInYear, installment, paidByMonth, paidGroup, paidYears, paidByCity, paidByFiscalType, payers, sampleYears, NO_PROCESS } from '../multasPagas'
import type { Payment } from '../recebimentos'

const p = (date: string, valor: number, tipo: string, cnpj = '1', parcela = '', exercicio = ''): Payment => ({ cnpj, name: 'Empresa Fictícia', date, valor, tipo, exercicio, parcela, forma: '' })

describe('multas pagas por mês', () => {
  it('agrupa os tipos do SISCAF', () => {
    expect(paidGroup('Multa Falta de Registro Pessoa Jurídica')).toBe('Falta de registro PJ')
    expect(paidGroup('(2) Multa - Falta de registro de Pessoa Jurídica no CRA - capital social')).toBe('Falta de registro PJ')
    expect(paidGroup('Multa Falta do Administrador Responsável Técnico')).toBe('Falta de RT')
    expect(paidGroup('Multa - Sonegação de Informação - Embaraço Fiscalização')).toBe('Sonegação / embaraço')
    expect(paidGroup('MULTA POR FALTA DE REGISTRO PROFISSIONAL')).toBe('Registro profissional')
    expect(paidGroup('Multa por Inadimplência')).toBe('Inadimplência PJ')
    expect(paidGroup('Multa - Não Graduado em Administração')).toBe('Outras multas')
  })
  it('conta CNPJs distintos por mês e no ano, só multas', () => {
    const list = [p('2026-01-10', 100, 'Multa por Inadimplência', 'A', '1/3'), p('2026-01-20', 50.5, 'Multa por Inadimplência', 'A', '2/3'), p('2026-01-21', 10, 'Multa Falta de Registro Pessoa Jurídica', 'B'), p('2026-03-01', 10, 'Multa por Inadimplência', 'A', '3/3'), p('2025-12-31', 999, 'Multa por Inadimplência', 'C'), p('2026-02-01', 70, 'Anuidade', 'D')]
    const d = paidByMonth(list, 2026)
    expect(d.months).toHaveLength(12)
    expect([d.months[0].cnpjs, d.months[0].payments, d.months[0].value, d.months[1].cnpjs, d.months[2].cnpjs]).toEqual([2, 3, 160.5, 0, 1])
    expect([d.total.cnpjs, d.total.payments, d.total.value, d.total.byGroup['Inadimplência PJ']]).toEqual([2, 4, 170.5, 1])
    expect(paidYears(list)).toEqual([2026, 2025])
  })
  it('geradas no ano × pagas no ano, com quitadas e incompletas', () => {
    expect(installment('3/10')).toEqual({ k: 3, n: 10 }); expect(installment('')).toBeNull()
    const ai = (d: string) => [{ date: new Date(d + 'T12:00:00') }]
    const records = [
      { group: 'PJ', cnpj: 'A', paid: null, ai: ai('2026-02-01') }, // pagou à vista em 2026
      { group: 'PJ', cnpj: 'B', paid: null, ai: ai('2026-03-01') }, // parcelado, 2/5
      { group: 'PJ', cnpj: 'C', paid: new Date(2026, 5, 1), ai: ai('2026-04-01') }, // só andamento MULTA PAGA
      { group: 'RT', cnpj: 'D', paid: null, ai: ai('2026-05-01') }, // não pagou
      { group: 'RT', cnpj: 'E', paid: null, ai: ai('2025-05-01') }, // gerada em 2025: fora
      { group: 'RT', cnpj: 'F', paid: null, ai: ai('2026-06-01') } // pagou multa lançada em 2024: não conta
    ]
    const pays = [p('2026-02-10', 500, 'Multa Falta de Registro Pessoa Jurídica', 'A', '1/1', '2026'), p('2026-03-10', 100, 'Multa Falta de Registro Pessoa Jurídica', 'B', '1/5', '2026'), p('2026-04-10', 100, 'Multa Falta de Registro Pessoa Jurídica', 'B', '2/5', '2026'), p('2026-07-01', 80, 'Multa Falta do Administrador Responsável Técnico', 'F', '1/1', '2024'), p('2026-02-10', 30, 'Anuidade', 'D', '1/1', '2026')]
    const r = generatedPaidInYear(records, pays, 2026, (g) => g, ['PJ', 'RT'])
    expect(r.rows.map((x) => [x.label, x.generated, x.paid, x.complete, x.incomplete, x.byBaseOnly, x.value])).toEqual([['PJ', 3, 3, 1, 1, 1, 700], ['RT', 2, 0, 0, 0, 0, 0]])
    expect([r.total.generated, r.total.paid, r.total.value]).toEqual([5, 3, 700])
  })
  it('empresas pela raiz do CNPJ e pessoas físicas; anos da amostra', () => {
    const m = 'Multa Falta de Registro Pessoa Jurídica'
    const list = [p('2026-01-01', 1, m, '11111111000101'), p('2026-02-01', 1, m, '11111111000282'), p('2026-03-01', 1, m, '22222222000101'), p('2026-03-01', 1, m, '12345678901'), p('2020-03-01', 1, m, '33333333000101')]
    expect(payers(list, 2026)).toEqual({ total: 4, cnpjs: 3, empresas: 2, pessoas: 1, outros: 0 })
    const recs = [{ ai: [{ date: new Date(2026, 0, 1) }] }, { ai: [{ date: new Date(2021, 0, 1) }] }]
    expect(sampleYears(list, recs)).toEqual([2026]) // 2020 só no relatório: fora da amostra
    expect(sampleYears(list, [])).toEqual([2026]) // 2020 nunca entra
  })
})

describe('multas pagas por fiscal e tipo', () => {
  it('cruza pelo CPF/CNPJ, usa o processo autuado até o pagamento e fecha com o total de pagadores', () => {
    const recs = [
      { fiscal: 'Fiscal A', group: 'PJ', cnpj: '11111111000191', ai: [{ date: new Date(2024, 0, 10) }] },
      { fiscal: 'Fiscal B', group: 'RT', cnpj: '11111111000191', ai: [{ date: new Date(2025, 5, 1) }] },
      { fiscal: 'Fiscal B', group: 'PF', cnpj: '12345678901', ai: [{ date: new Date(2025, 0, 1) }] },
    ]
    const list = [p('2025-03-01', 100, 'Multa por Inadimplência', '11111111000191'), p('2025-08-01', 50, 'Multa por Inadimplência', '11111111000191'), p('2025-08-02', 30, 'Multa por Inadimplência', '11111111000272'),
      p('2025-02-01', 20, 'Multa por Inadimplência', '12345678901'), p('2025-02-01', 70, 'Multa por Inadimplência', '99999999000199'), p('2025-02-01', 999, 'Anuidade', '12345678901')]
    const t = paidByFiscalType(recs, list, [2025])
    expect(t.cell('Fiscal A', 'PJ')).toEqual({ payers: 1, value: 100 }) // antes do 2º A.I.: processo do Fiscal A
    expect(t.cell('Fiscal B', 'RT')).toEqual({ payers: 2, value: 80 }) // filial pela raiz do CNPJ
    expect(t.cell('Fiscal B', 'PF')).toEqual({ payers: 1, value: 20 }) // anuidade não entra
    expect(t.fiscalTotal(NO_PROCESS)).toEqual({ payers: 1, value: 70 })
    expect(t.total).toEqual({ payers: payers(list, 2025).total, value: 270 })
  })
})

describe('multas pagas por município', () => {
  it('usa o município do processo autuado, ordena pelo valor e fecha com o total', () => {
    const recs = [
      { fiscal: 'A', group: 'PJ', cnpj: '11111111000191', number: '1/2025', ai: [{ date: new Date(2025, 0, 10) }] },
      { fiscal: 'B', group: 'PF', cnpj: '12345678901', number: '2/2025', ai: [{ date: new Date(2025, 0, 1) }] },
      { fiscal: 'B', group: 'RT', cnpj: '22222222000191', number: '3/2025', ai: [{ date: new Date(2025, 0, 1) }] },
    ]
    const city: Record<string, string> = { '1/2025': 'Salvador', '2/2025': 'Ilhéus' }
    const list = [p('2025-03-01', 100, 'Multa por Inadimplência', '11111111000191'), p('2025-03-02', 300, 'Multa por Inadimplência', '12345678901'), p('2025-03-03', 40, 'Multa por Inadimplência', '22222222000191'), p('2025-03-04', 70, 'Multa por Inadimplência', '99999999000199')]
    const t = paidByCity(recs, list, [2025], (n) => city[n] || null)
    expect(t.top.map((r) => [r.city, r.value])).toEqual([['Ilhéus', 300], ['Salvador', 100]])
    expect(t.noCity?.value).toBe(40); expect(t.noProcess?.value).toBe(70)
    expect(t.total).toEqual({ city: 'Total', payers: 4, payments: 4, value: 510 })
  })
})

import { combineReceipts } from '../recebimentos'
describe('vários relatórios do SISCAF', () => {
  it('município, fiscal e quadro geral usam os mesmos pagamentos somados', () => {
    const recs = [{ fiscal: 'A', group: 'PJ', cnpj: '11111111000191', number: '1/2024', ai: [{ date: new Date(2024, 0, 10) }] }, { fiscal: 'B', group: 'RT', cnpj: '33333333000191', number: '2/2025', ai: [{ date: new Date(2025, 0, 1) }, { date: new Date(2026, 0, 1) }] }]
    const a = [p('2024-03-01', 100, 'Multa por Inadimplência', '11111111000191'), p('2025-03-01', 50, 'Multa por Inadimplência', '99999999000199')]
    const b = [p('2024-03-01', 100, 'Multa por Inadimplência', '11111111000191'), p('2026-05-01', 30, 'Multa por Inadimplência', '11111111000191'), p('2020-05-01', 999, 'Multa por Inadimplência', '11111111000191')]
    const all = combineReceipts([{ fileName: 'a.xlsx', loadedAt: '', generatedAt: '', payments: a }, { fileName: 'b.xlsx', loadedAt: '', generatedAt: '', payments: b }])!.payments
    const years = sampleYears(all, recs)
    const geral = years.reduce((s, y) => s + paidByMonth(all, y).total.value, 0)
    expect(geral).toBe(180) // repetido conta uma vez; 2020 fora
    expect(paidByCity(recs, all, years, () => 'Salvador').total.value).toBe(geral)
    expect(paidByFiscalType(recs, all, years).total.value).toBe(geral)
  })
})

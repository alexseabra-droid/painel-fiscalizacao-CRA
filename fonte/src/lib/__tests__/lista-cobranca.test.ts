import { describe, expect, it } from 'vitest'
import { FINE_TYPES } from '../multasPagas'
import { computeListaCobranca, listaCobrancaAoa } from '../listaCobranca'
import type { MultaRecord } from '../multas'
import type { Payment } from '../recebimentos'

const rec = (number: string, cnpj: string, o: Partial<MultaRecord> = {}): MultaRecord => ({ number, fiscal: 'FISCAL EXEMPLO', group: 'PJ', motive: 'FALTA DE REGISTRO', inspected: 'EMPRESA EXEMPLO', cnpj,
  ai: [{ date: new Date(2026, 3, 20), what: 'FISC - AI' }], paid: null, canceled: null, doubled: [], regularized: null, phase: 'Notificação de Débito', lastStatus: 'NOTIFICAÇÃO DE DÉBITO', lastDate: new Date(2026, 5, 1), ...o })
const pay = (cnpj: string, date: string, o: Partial<Payment> = {}): Payment => ({ cnpj, name: 'X', date, valor: 100, tipo: FINE_TYPES[0], exercicio: '2026', parcela: '', forma: 'Boleto', ...o })

describe('lista para o Financeiro', () => {
  it('separa encaminhar, conferir e já pagos; ignora o que não está em Notificação de Débito ou foi cancelado', () => {
    const records = [rec('1/2026', '11'), rec('2/2026', '22'), rec('3/2026', '33'), rec('4/2026', '44', { paid: new Date(2026, 6, 1) }), rec('5/2026', '55', { phase: 'Ofício' }), rec('6/2026', '66', { canceled: new Date(2026, 6, 1) })]
    const pays = [pay('22', '2026-05-10', { parcela: '3/10' }), pay('33', '2026-05-10'), pay('11', '2026-01-10')] // 11: pagamento ANTES do AI não conta
    const L = computeListaCobranca(records, pays)
    expect(L.encaminhar.map((r) => r.number)).toEqual(['1/2026'])
    expect(L.conferir.map((r) => r.number)).toEqual(['2/2026'])
    expect(L.jaPagos.map((r) => r.number).sort()).toEqual(['3/2026', '4/2026'])
  })
  it('sem o relatório de recebimentos avisa e deixa tudo para conferir', () => {
    const L = computeListaCobranca([rec('1/2026', '11')], [])
    expect(L.semRecebimentos).toBe(true)
    expect(L.encaminhar[0].situacao).toMatch(/não carregado/)
  })
  it('planilha deixa valor da multa e checagem em branco', () => {
    const [head, row] = listaCobrancaAoa(computeListaCobranca([rec('1/2026', '11')], [pay('99', '2026-05-10')]).encaminhar)
    expect(row[head.indexOf('Valor da multa (R$)')]).toBe('')
    expect(row[head.indexOf('Checado por')]).toBe('')
  })
})

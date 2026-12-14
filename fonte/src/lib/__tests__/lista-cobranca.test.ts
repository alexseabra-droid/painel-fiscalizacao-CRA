import { describe, expect, it } from 'vitest'
import { FINE_TYPES } from '../multasPagas'
import * as XLSX from 'xlsx'
import { AI_NUMBER_PREFIX, parseFile } from '../processData'
import { comunicadoAoa, computeListaCobranca, conferenciaAoa } from '../listaCobranca'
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
  it('planilha no layout do Comunicado: valor e vencimento em branco; checagem na conferência', () => {
    const L = computeListaCobranca([rec('1/2026', '12345678000199', { aiNumber: '00245/2026' })], [pay('99', '2026-05-10')]).encaminhar
    const [head, row] = comunicadoAoa(L)
    expect(head).toEqual(['Nº do PAF', 'Nome/ Razão Social', 'CPF/ CNPJ', 'Nº Auto de infração', 'Data emissão Auto de infração', 'Valor da Multa (R$)', 'Data Vencimento da Multa', 'Tipo de infração'])
    expect(row).toEqual(['1/2026', 'EMPRESA EXEMPLO', '12.345.678/0001-99', '00245/2026', '20/04/2026', '', '', 'FALTA DE REGISTRO'])
    const [h2, r2] = conferenciaAoa(L)
    expect(r2[h2.indexOf('Checado por')]).toBe('')
  })
  it('lê o nº do Auto de Infração da Relação/Informações (colunas "Nº do Auto de Infração" ou NumeroUltimoAutoInfracao)', async () => {
    for (const col of ['Nº do Auto de Infração', 'NumeroUltimoAutoInfracao']) {
      const ws = XLSX.utils.aoa_to_sheet([['NumeroProcesso', 'Assunto', col], ['99001/2026', 'FISCALIZAÇÃO FALTA DE REGISTRO PJ', '00245/2026']])
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Dados')
      const r = await parseFile(new File([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], 'rel.xlsx'))
      expect(r.extraMotives[AI_NUMBER_PREFIX + '99001/2026']).toEqual(['00245/2026'])
    }
  })
})

import { conferirNumeros } from '../listaCobranca'
describe('conferir pagamentos de um Comunicado', () => {
  it('diz se houve pagamento: andamento, relatório (quitado/parcial), cancelada, não encontrado', () => {
    const recs = [rec('1/2026', '11'), rec('2/2026', '22'), rec('3/2026', '33'), rec('4/2026', '44', { paid: new Date(2026, 6, 1) }), rec('5/2026', '55', { canceled: new Date(2026, 6, 1) }), rec('6/2026', '66')]
    const pays = [pay('22', '2026-05-10', { parcela: '3/10', valor: 50 }), pay('33', '2026-05-10', { valor: 1175.9 }), pay('66', '2026-01-10')]
    const r = Object.fromEntries(conferirNumeros(['1/2026', '2/2026', '3/2026', '4/2026', '5/2026', '6/2026', '9/2026'], recs, pays).map((x) => [x.number, x]))
    expect(r['1/2026'].status).toBe('nao-pago'); expect(r['2/2026'].status).toBe('parcial'); expect(r['3/2026'].status).toBe('pago'); expect(r['3/2026'].valorPago).toBe(1175.9); expect(r['3/2026'].ultimoPagamento).toBe('10/05/2026')
    expect(r['4/2026'].status).toBe('pago'); expect(r['5/2026'].status).toBe('cancelada'); expect(r['6/2026'].status).toBe('nao-pago') // pagamento antes do AI não conta
    expect(r['9/2026'].status).toBe('nao-encontrado'); expect(r['1/2026'].naLista).toBe(true); expect(r['3/2026'].naLista).toBe(false)
  })
})

import { describe, expect, it } from 'vitest'
import { aplicarAjustes, comunicadoDoc, completas, parseValor, totalValor, validaData } from '../comunicado'
import { computeListaCobranca } from '../listaCobranca'
import type { MultaRecord } from '../multas'

const rec = (number: string, o: Partial<MultaRecord> = {}): MultaRecord => ({ number, fiscal: 'FISCAL EXEMPLO', group: 'RT', motive: 'FALTA DE RESPONSÁVEL TÉCNICO (inclui Administrador Responsável Técnico)', motiveRaw: 'FALTA DE ADMINISTRADOR RESPONSÁVEL TÉCNICO', inspected: 'EMPRESA EXEMPLO LTDA', cnpj: '12345678000199',
  ai: [{ date: new Date(2026, 3, 13), what: 'FISC - AI' }], paid: null, canceled: null, doubled: [], regularized: null, phase: 'Notificação de Débito', lastStatus: 'NOTIFICAÇÃO DE DÉBITO', lastDate: new Date(2026, 5, 1), aiNumber: '00279/2026', ...o })

describe('Comunicado ao Financeiro', () => {
  it('valor e datas: formatos brasileiros e validação', () => {
    expect(parseValor('1.175,90')).toBe(1175.9); expect(parseValor('R$ 851,41')).toBe(851.41); expect(parseValor('1175.9')).toBe(1175.9); expect(parseValor('')).toBeNull(); expect(parseValor('0')).toBeNull()
    expect(validaData('13/05/2026')).toBe(true); expect(validaData('31/02/2026')).toBe(false); expect(validaData('2026-05-13')).toBe(false)
  })
  it('usa o texto original do tipo de infração (não o agrupado) e só libera a linha completa', () => {
    const [row] = computeListaCobranca([rec('00141/2026')], []).encaminhar
    expect(row.motive).toBe('FALTA DE ADMINISTRADOR RESPONSÁVEL TÉCNICO')
    const [vazia] = aplicarAjustes([row], {})
    expect(vazia.pendencias).toEqual(['valor da multa', 'vencimento da multa (dd/mm/aaaa)'])
    const [cheia] = aplicarAjustes([row], { '00141/2026': { valor: '1.175,90', venc: '13/05/2026' } })
    expect(cheia.pendencias).toEqual([]); expect(cheia.emissao).toBe('13/04/2026'); expect(cheia.ai).toBe('00279/2026')
  })
  it('mais de um AI ou nenhum AI: pendência (não vai ao Financeiro sem conferir)', () => {
    const multi = computeListaCobranca([rec('1/2026', { aiNumber: '00245/2026; 00300/2026', ai: [{ date: new Date(2026, 3, 1), what: 'FISC - AI' }, { date: new Date(2026, 5, 1), what: 'FISC - AI' }] })], []).encaminhar[0]
    expect(multi.aiNumber).toBe('00245/2026; 00300/2026'); expect(multi.aiDateTxt).toBe('01/04/2026; 01/06/2026')
    const l = aplicarAjustes([multi], { '1/2026': { valor: '100', venc: '01/07/2026' } })[0]
    expect(l.pendencias.join('|')).toMatch(/mais de um Auto de Infração/); expect(l.pendencias.join('|')).toMatch(/mais de uma data/)
    const ok = aplicarAjustes([multi], { '1/2026': { valor: '100', venc: '01/07/2026', ai: '00300/2026', emissao: '01/06/2026' } })[0]
    expect(ok.pendencias).toEqual([])
    const sem = aplicarAjustes([computeListaCobranca([rec('2/2026', { aiNumber: undefined })], []).encaminhar[0]], { '2/2026': { valor: '100', venc: '01/07/2026' } })[0]
    expect(sem.pendencias).toEqual(['Nº do Auto de Infração'])
  })
  it('texto do SEI: mensagem, tabela, total e assinatura', () => {
    const rows = aplicarAjustes(['1/2026', '2/2026'].map((n) => computeListaCobranca([rec(n)], []).encaminhar[0]), { '1/2026': { valor: '1.175,90', venc: '13/05/2026' }, '2/2026': { valor: '851,41', venc: '13/05/2026' } })
    expect(completas(rows)).toHaveLength(2); expect(totalValor(rows)).toBe(2027.31)
    const d = comunicadoDoc(rows, { de: 'Adm. Fulano', deCargo: 'Coordenador do Setor de Fiscalização', para: 'Adm. Beltrano', paraCargo: 'Coordenador do Setor Administrativo e Financeiro', registro: '1.234' }, true)
    expect(d.text).toMatch(/solicitamos a Cobrança Administrativa da multa aplicada aos Fiscalizados elencados no Relatório abaixo:/)
    expect(d.text).toMatch(/Total: R\$\s?2\.027,31/); expect(d.text).toMatch(/1\.175,90/); expect(d.html).toMatch(/<table/)
    expect(comunicadoDoc(rows, { de: 'X', deCargo: 'Y', para: 'Z', paraCargo: 'W', registro: '' }, false).text).not.toMatch(/COMUNICAÇÃO INTERNA/)
  })
})

import { aplicarAjustes as _aj } from '../comunicado'
describe('valor da multa vindo da base (Prospecta)', () => {
  it('preenche o valor e o ajuste digitado prevalece', () => {
    const r: any = { number: '1/2026', aiNumber: '1/2026', aiDateTxt: '01/01/2026', cnpj: '1', inspected: 'X', motive: 'm', multaTxt: '1.234,50' }
    expect(_aj([r], {})[0].valor).toBe(1234.5)
    expect(_aj([r], { '1/2026': { valor: '900' } })[0].valor).toBe(900)
  })
})

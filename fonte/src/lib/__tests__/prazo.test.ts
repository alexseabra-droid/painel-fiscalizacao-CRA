import { describe, expect, it } from 'vitest'
import { USAR_PRAZO_AR, easter, isArRecebido, isBusinessDay, nextBusinessDay, prazoFim } from '../prazo'
import { buildDataset, type RawRow } from '../processData'

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day)
const iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`

describe('prazo: 10 dias corridos a partir do 1º dia útil depois do AR', () => {
  it('Páscoa e Sexta-feira Santa', () => {
    expect(iso(easter(2026))).toBe('2026-04-05')
    expect(isBusinessDay(d(2026, 4, 3))).toBe(false) // Sexta-feira Santa
  })
  it('AR na sexta: o prazo começa na segunda (dia 1) e termina na quarta da semana seguinte', () => {
    expect(iso(nextBusinessDay(d(2026, 12, 4)))).toBe('2026-12-07') // sexta -> segunda
    expect(iso(prazoFim(d(2026, 12, 4)))).toBe('2026-12-16')
  })
  it('AR no meio da semana: começa no dia seguinte', () => {
    expect(iso(nextBusinessDay(d(2026, 12, 8)))).toBe('2026-12-09')
    expect(iso(prazoFim(d(2026, 12, 8)))).toBe('2026-12-18')
  })
  it('feriado nacional também empurra o início', () => {
    expect(iso(nextBusinessDay(d(2026, 11, 13)))).toBe('2026-11-16') // sexta; 15/11 é domingo
    expect(iso(nextBusinessDay(d(2026, 4, 2)))).toBe('2026-04-06') // quinta; sexta santa e fim de semana
    expect(iso(nextBusinessDay(d(2026, 12, 24)))).toBe('2026-12-28') // véspera; 25/12 feriado + fim de semana
  })
  it('só AR recebido começa o prazo', () => {
    for (const s of ['FISC - AR ONLINE ENTREGUE', 'FISC - AR RECEBIDO', 'AR LIDO', 'FISC - JUNTADA DE AR']) expect(isArRecebido(s)).toBe(true)
    for (const s of ['FISC - CORRESPONDÊNCIA ENVIADA', 'AR ONLINE COM ERRO', 'FISC- DEVOLUÇÃO DE CORRESPONDÊNCIA', 'REENVIO DE CORRESPONDÊNCIA']) expect(isArRecebido(s)).toBe(false)
  })
})

const row = (n: string, andamento: string, date: Date, i: number): RawRow => ({ numeroProcesso: n, nomeFiscal: 'FISCAL TESTE', nomeFiscalizado: 'EMPRESA TESTE LTDA', numeroCNPJ: '11.222.333/0001-81', andamento, dataAndamento: date, cidade: 'Salvador', motivoFiscalizacao: 'FALTA DE REGISTRO DE PESSOA JURÍDICA', sourceFile: 't', sourceSheet: 't', sourceRow: i + 2 })
describe.skipIf(!USAR_PRAZO_AR)('prazo no processamento (regra do AR; desligada)', () => {
  const due = (rows: RawRow[]) => { const r = buildDataset(rows, {}, d(2026, 12, 20)); return r.allProcesses[0].dueDate }
  it('com AR recebido na sexta: 16/12 (e não data do ofício + 13)', () => {
    const rows = [row('00001/2026', 'FISC - TERMO DE ABERTURA', d(2026, 11, 20), 0), row('00001/2026', 'FISC - INTIMAÇÃO', d(2026, 12, 1), 1), row('00001/2026', 'FISC - AR ONLINE ENTREGUE', d(2026, 12, 4), 2)]
    expect(iso(due(rows) as Date)).toBe('2026-12-16')
  })
  it('sem AR recebido: mantém data + 13 dias', () => {
    const rows = [row('00002/2026', 'FISC - TERMO DE ABERTURA', d(2026, 11, 20), 0), row('00002/2026', 'FISC - INTIMAÇÃO', d(2026, 12, 1), 1)]
    expect(iso(due(rows) as Date)).toBe('2026-12-14')
  })
  it('AR recebido e logo depois AR lido: o prazo conta do AR recebido', () => {
    const rows = [row('00003/2026', 'FISC - TERMO DE ABERTURA', d(2026, 11, 20), 0), row('00003/2026', 'FISC - INTIMAÇÃO', d(2026, 12, 1), 1), row('00003/2026', 'FISC - AR RECEBIDO', d(2026, 12, 4), 2), row('00003/2026', 'FISC - AR LIDO', d(2026, 12, 7), 3)]
    expect(iso(due(rows) as Date)).toBe('2026-12-16') // do AR recebido (sexta 04/12), não do lido (07/12 → 18/12)
  })
})

describe('a regra do AR muda só o vencimento exibido, não a fase', () => {
  it('Ofício Recurso com AR recebido: vira Notificação de Débito 13 dias após o andamento, como antes; o vencimento exibido segue o AR', () => {
    const rows = [row('00005/2026', 'FISC - TERMO DE ABERTURA', d(2026, 11, 10), 0), row('00005/2026', 'FISC - OFÍCIO RECURSO AO CFA', d(2026, 11, 20), 1), row('00005/2026', 'FISC - AR RECEBIDO', d(2026, 12, 4), 2)]
    const r = buildDataset(rows, {}, d(2026, 12, 10)) // 13 dias após 20/11 = 03/12 (vencido); pelo AR o vencimento exibido seria 16/12
    const p = r.allProcesses[0]
    expect(p.currentPhase).toBe('Notificação de Débito')
    expect(iso(p.dueDate as Date)).toBe('2026-12-16')
  })
  it('Ofício Recurso ainda dentro dos 13 dias continua em Ofício', () => {
    const rows = [row('00006/2026', 'FISC - TERMO DE ABERTURA', d(2026, 11, 10), 0), row('00006/2026', 'FISC - OFÍCIO RECURSO AO CFA', d(2026, 12, 1), 1)]
    expect(buildDataset(rows, {}, d(2026, 12, 10)).allProcesses[0].currentPhase).toBe('Ofício Recurso ao CFA')
  })
})

import { describe, expect, it } from 'vitest'
import { buildDataset, type RawRow } from '../processData'
import { computeRegularizados } from '../regularizados'
import type { Payment } from '../recebimentos'
import type { Registro } from '../registroPJ'

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day)
const CNPJ = '11.222.333/0001-81', C14 = '11222333000181'
const row = (n: string, andamento: string, date: Date, i: number, motivo: string): RawRow => ({ numeroProcesso: n, nomeFiscal: 'FISCAL TESTE', nomeFiscalizado: 'EMPRESA TESTE LTDA', numeroCNPJ: CNPJ, andamento, dataAndamento: date, cidade: 'Salvador', motivoFiscalizacao: motivo, sourceFile: 't', sourceSheet: 't', sourceRow: i + 2 })
const PJ = 'FALTA DE REGISTRO DE PESSOA JURÍDICA', RT = 'FALTA DE ADMINISTRADOR RESPONSÁVEL TÉCNICO', INAD = 'INADIMPLÊNCIA'
// AI em 02/11, AR recebido em 04/11 (qua) -> prazo: início 05/11, fim 14/11
const base = (n: string, motivo: string, arquivar = false): RawRow[] => [
  row(n, 'FISC - TERMO DE ABERTURA', d(2026, 10, 20), 0, motivo), row(n, 'FISC - AI - FALTA DE REGISTRO - PJ', d(2026, 11, 2), 1, motivo), row(n, 'FISC - AR ONLINE ENTREGUE', d(2026, 11, 4), 2, motivo),
  ...(arquivar ? [row(n, 'FISC - ARQUIVADO', d(2026, 11, 20), 3, motivo)] : [])]
const reg = (req: string, rts?: string[]): Registro => ({ cnpj: C14, name: 'EMPRESA TESTE LTDA', number: '1', inscricao: req, requerimento: req, tipo: 'Principal', situacao: 'Ativo', cidade: 'Salvador', rts })
const pay = (date: string, tipo: string, valor = 100): Payment => ({ cnpj: C14, name: 'EMPRESA TESTE LTDA', date, valor, tipo, exercicio: '2026', parcela: '1/1', forma: 'Boleto' })
const run = (rows: RawRow[], payments: Payment[], registros: Registro[] | null) => computeRegularizados(buildDataset(rows, {}, d(2026, 12, 14)), rows, payments, registros)

describe('regularizados no prazo e não arquivados', () => {
  it('registro da PJ dentro do prazo do AI (fim 14/11): entra', () => {
    const r = run(base('00001/2026', PJ), [], [reg('2026-11-14')])
    expect(r).toHaveLength(1); expect(r[0]).toMatchObject({ kind: 'Registro PJ', deadline: '2026-11-14', deadlineVia: 'AR recebido', regularizedOn: '2026-11-14' })
  })
  it('registro depois do prazo (15/11) não entra', () => { expect(run(base('00001/2026', PJ), [], [reg('2026-11-15')])).toHaveLength(0) })
  it('registro antes da abertura do processo não conta', () => { expect(run(base('00001/2026', PJ), [], [reg('2026-10-01')])).toHaveLength(0) })
  it('processo já arquivado não aparece', () => { expect(run(base('00001/2026', PJ, true), [], [reg('2026-11-10')])).toHaveLength(0) })
  it('responsável técnico apresentado no prazo', () => {
    const r = run(base('00002/2026', RT), [], [reg('2025-01-01', ['2026-11-10'])]); expect(r[0]).toMatchObject({ kind: 'Responsável Técnico', regularizedOn: '2026-11-10' })
    expect(run(base('00002/2026', RT), [], [reg('2025-01-01', ['2026-11-30'])])).toHaveLength(0)
  })
  it('anuidade PJ paga no prazo; multa paga aparece para cancelar', () => {
    const r = run(base('00003/2026', INAD), [pay('2026-11-12', 'Anuidade Pessoa Jurídica', 900), pay('2026-11-20', 'Multa por Inadimplência', 500)], null)
    expect(r[0]).toMatchObject({ kind: 'Anuidade PJ', regularizedOn: '2026-11-12', fineCount: 1, fineValue: 500 })
    expect(run(base('00003/2026', INAD), [pay('2026-11-20', 'Anuidade Pessoa Jurídica')], null)).toHaveLength(0)
  })
  it('sem AR recebido: prazo = data do AI + 13 dias (15/11)', () => {
    const rows = base('00004/2026', PJ).filter((x) => !/AR ONLINE/.test(x.andamento))
    const r = run(rows, [], [reg('2026-11-15')]); expect(r[0]).toMatchObject({ deadline: '2026-11-15', deadlineVia: 'AI + 13 dias' })
  })
})

import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PF_MOTIVE } from '../config'
import { buildDataset, informativeMotive, parseFile, RawRow } from '../processData'

const row = (num: string, over: Partial<RawRow> = {}): RawRow => ({
  numeroProcesso: num, nomeFiscal: 'FISCAL A', nomeFiscalizado: 'EMPRESA', numeroCNPJ: '37.115.490/0001-81', andamento: 'FISC - INTIMAÇÃO',
  dataAndamento: new Date(2026, 10, 1), sourceFile: 't', sourceSheet: 's', sourceRow: 1, ...over
})
const motivoDe = (rows: RawRow[]) => buildDataset(rows, {}, new Date(2026, 11, 1)).allProcesses[0].motive

describe('motivo do processo', () => {
  it('"Não informado" e vazio não contam como motivo', () => {
    expect(informativeMotive('Não informado')).toBe('')
    expect(informativeMotive(' NAO INFORMADO ')).toBe('')
    expect(informativeMotive(undefined)).toBe('')
    expect(informativeMotive('INADIMPLÊNCIA')).toBe('INADIMPLÊNCIA')
  })
  it('usa a coluna de motivo da planilha', () => {
    expect(motivoDe([row('1/2026', { motivoFiscalizacao: 'FALTA DE REGISTRO DE PESSOA JURÍDICA' })])).toBe('FALTA DE REGISTRO DE PESSOA JURÍDICA')
  })
  it('sem motivo na planilha, usa o Auto de Infração do histórico', () => {
    const rows = [row('1/2026', { motivoFiscalizacao: 'Não informado' }), row('1/2026', { motivoFiscalizacao: 'Não informado', andamento: 'FISC - AI - FALTA DE RESPONSÁVEL TÉCNICO', dataAndamento: new Date(2026, 10, 5) })]
    expect(motivoDe(rows)).toBe('FALTA DE RESPONSÁVEL TÉCNICO (inclui Administrador Responsável Técnico)')
  })
  it('sem motivo e sem Auto de Infração: não identificado', () => {
    expect(motivoDe([row('1/2026', { motivoFiscalizacao: 'Não informado' })])).toBe('Não identificado até o momento')
  })
  it('Pessoa Física (CPF) recebe Falta de Registro Profissional só quando não há motivo informado', () => {
    expect(motivoDe([row('1/2026', { numeroCNPJ: '529.982.247-25', motivoFiscalizacao: 'Não informado' })])).toBe(PF_MOTIVE)
    expect(motivoDe([row('1/2026', { numeroCNPJ: '529.982.247-25' })])).toBe(PF_MOTIVE)
    expect(motivoDe([row('1/2026', { numeroCNPJ: '529.982.247-25', motivoFiscalizacao: 'INADIMPLÊNCIA' })])).toBe('INADIMPLÊNCIA')
  })
  it('Auto de Infração só entra como último recurso; antes dele vale o motivo informado e a regra de PF', () => {
    const ai = row('1/2026', { andamento: 'FISC - AI - FALTA DE RESPONSÁVEL TÉCNICO', motivoFiscalizacao: 'FALTA DE REGISTRO DE PESSOA JURÍDICA' })
    expect(motivoDe([ai])).toBe('FALTA DE REGISTRO DE PESSOA JURÍDICA')
    expect(motivoDe([{ ...ai, motivoFiscalizacao: undefined, numeroCNPJ: '529.982.247-25' }])).toBe(PF_MOTIVE)
  })
  it('ofício de falta de registro em PJ sem motivo e sem AI: Falta de Registro PJ', () => {
    expect(motivoDe([row('1/2026', { motivoFiscalizacao: 'Não informado', andamento: 'FISC - OFÍCIO FALTA DE REGISTRO NO SEI' })])).toBe('FALTA DE REGISTRO DE PESSOA JURÍDICA')
  })
  it('bases antigas, sem a coluna, mantêm o comportamento anterior', () => {
    expect(motivoDe([row('1/2026')])).toBe('Não identificado até o momento')
  })
})

const arquivo = 'bases-referencia/Acompanhamento_10.xlsx'
describe.skipIf(!existsSync(arquivo))('base completa', () => {
  it('nenhum processo mostra "Não informado" como motivo', async () => {
    const p = await parseFile(new File([readFileSync(arquivo)], 'a.xlsx'))
    const r = buildDataset(p.rows, p.extraMotives, new Date(2026, 12 - 1, 1))
    const todos = [...r.allProcesses, ...r.reports.flatMap((x) => x.processes)]
    expect(todos.some((x) => /^n[aã]o informado$/i.test(x.motive))).toBe(false)
    expect(r.allProcesses.filter((x) => x.motive === 'Não identificado até o momento').length).toBeLessThanOrEqual(28)
  }, 60000)
})

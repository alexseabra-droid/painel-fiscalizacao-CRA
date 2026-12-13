import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { buildDataset, isProjetoIASubject, parseFile } from '../processData'
import { computeStatusDashboardRows } from '../dashboards'
import { loadFiles } from '../loadFiles'

const book = (rows: Record<string, unknown>[], name: string) => {
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Dados')
  return new File([XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer], name)
}
const ev = (n: string, fiscal: string, andamento: string, data: string, extra: Record<string, unknown> = {}) => ({ NumeroProcesso: n, NomeFiscal: fiscal, NomeFiscalizado: 'X', NumeroCNPJ: '12.345.678/0001-99', Andamento: andamento, DataAndamento: new Date(data), ...extra })

describe('Assunto "PROJETO IA"', () => {
  it('reconhece a referência com variações', () => {
    for (const v of ['PROJETO IA', 'Projeto IA - Falta de registro', 'PROJETO - IA', 'projeto I.A.']) expect(isProjetoIASubject(v)).toBe(true)
    for (const v of ['PROJETO IAGO', 'FALTA DE REGISTRO', '', null]) expect(isProjetoIASubject(v)).toBe(false)
  })

  it('na base de andamentos: conta só os processos com PROJETO IA no assunto', async () => {
    const f = book([
      ev('00001/2025', 'ALEXANDRE TESTE', 'FISC - TERMO DE ABERTURA', '2025-03-01T12:00:00', { Assunto: 'PROJETO IA' }),
      ev('00002/2026', 'ALEXANDRE TESTE', 'FISC - TERMO DE ABERTURA', '2026-03-01T12:00:00', { Assunto: 'FISCALIZAÇÃO' }),
      ev('00003/2026', 'ALEXANDRE TESTE', 'FISC - TERMO DE ABERTURA', '2026-04-01T12:00:00', { Assunto: 'PROJETO IA' }),
      ev('00003/2026', 'ALEXANDRE TESTE', 'ARQUIVADO', '2026-05-01T12:00:00', { Assunto: 'PROJETO IA' }),
      ev('00004/2026', 'EBER TESTE', 'FISC - TERMO DE ABERTURA', '2026-04-01T12:00:00', { Assunto: '' })
    ], 'base.xlsx')
    const { parsed } = await loadFiles([f])
    const ia = computeStatusDashboardRows(buildDataset(parsed.rows, parsed.extras)).find((r) => r.tone === 'ai')!
    expect(ia.total).toBe(2)
    expect(ia.active).toBe(1)
  })

  it('em base complementar (sem andamentos), cruzando pelo número do processo', async () => {
    const main = book([ev('00001/2025', 'ALEXANDRE TESTE', 'FISC - TERMO DE ABERTURA', '2025-03-01T12:00:00'), ev('00002/2026', 'ALEXANDRE TESTE', 'FISC - TERMO DE ABERTURA', '2026-03-01T12:00:00')], 'base.xlsx')
    const aux = book([{ NumeroProcesso: '00001/2025', Assunto: 'FISCALIZAÇÃO' }, { NumeroProcesso: '00002/2026', Assunto: 'PROJETO IA' }], 'complementar.xlsx')
    expect((await parseFile(aux)).rows).toHaveLength(0)
    const { parsed, errors } = await loadFiles([main, aux])
    expect(errors).toEqual([])
    const rows = computeStatusDashboardRows(buildDataset(parsed.rows, parsed.extras))
    expect(rows.find((r) => r.tone === 'ai')!.total).toBe(1)
    expect(rows.find((r) => r.tone === 'non-ai')!.total).toBe(1)
  })

  it('sem coluna Assunto, vale a regra do ano (Projeto IA de 2025 em diante)', async () => {
    const f = book([ev('00001/2024', 'ALEXANDRE TESTE', 'FISC - TERMO DE ABERTURA', '2024-03-01T12:00:00'), ev('00002/2025', 'ALEXANDRE TESTE', 'FISC - TERMO DE ABERTURA', '2025-03-01T12:00:00')], 'base.xlsx')
    const { parsed } = await loadFiles([f])
    const r = buildDataset(parsed.rows, parsed.extras)
    expect(r.iaSubjectNumbers).toBeNull()
    expect(computeStatusDashboardRows(r).find((x) => x.tone === 'ai')!.total).toBe(1)
  })
})

describe('relatórios com uma linha por processo (Relação de Processos, Processo de fiscalização)', () => {
  const report = (sheets: Record<string, Record<string, unknown>[]>, name: string) => {
    const wb = XLSX.utils.book_new(); for (const [n, rows] of Object.entries(sheets)) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), n)
    return new File([XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer], name)
  }
  it('entram como base complementar: "Último Andamento" e "EtapaProcesso" não viram andamentos; abas Filtros/Geracao ficam de fora', async () => {
    const rel = report({
      Dados: [{ NumeroProcesso: '1/2026', Assunto: 'PROJETO IA - CONSULTORIA EMPRESARIAL', UltimoAndamento: 'FISC - ARQUIVADO', EtapaProcesso: 'PADRÃO - FISCALIZAÇÃO', MotivoFiscalizacao: 'INADIMPLÊNCIA' }],
      Geracao: [{ Label: 'Relatório', Valor: 'Processo de fiscalização' }]
    }, 'Relacao_Processos.xlsx')
    const pf = report({ Dados: [{ 'Nº do processo': '00001/2026', Fiscal: 'ALEXANDRE', 'Motivo da Fiscalização': 'INADIMPLÊNCIA', 'Último Andamento': 'FISC - ARQUIVADO' }] }, 'Processo_de_fiscalizacao.xlsm')
    const a = await parseFile(rel), b = await parseFile(pf)
    expect(a.rows).toHaveLength(0); expect(b.rows).toHaveLength(0)
    expect(a.preview.recognizedSheets).toEqual(['Dados'])
    const main = book([ev('00001/2026', 'ALEXANDRE TESTE', 'FISC - TERMO DE ABERTURA', '2026-03-01T12:00:00', { MotivoFiscalizacao: 'FALTA DE REGISTRO DE PESSOA JURÍDICA' })], 'base.xlsx')
    const { parsed, errors } = await loadFiles([main, rel, pf])
    expect(errors).toEqual([])
    const r = buildDataset(parsed.rows, parsed.extras)
    expect(r.iaSubjectNumbers).toEqual(['00001/2026']) // "1/2026" é cruzado com "00001/2026"
    expect(r.allProcesses[0].motive).toBe('FALTA DE REGISTRO DE PESSOA JURÍDICA') // o motivo da base de andamentos manda
  })
})

import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { parseFile } from '../processData'
import { computeRegistroPJ, parseRegistros, registroComparativo } from '../registroPJ'

const BASE = 'bases-referencia/Acompanhamento_10.xlsx', REG = '/tmp/registros.xlsx'

describe('Registro PJ: regra do cruzamento', () => {
  const row = (n: string, cnpj: string, motivo: string, d: string) => ({ numeroProcesso: n, nomeFiscal: 'EBER X', nomeFiscalizado: 'E', numeroCNPJ: cnpj, andamento: 'FISC - TERMO DE ABERTURA', motivoFiscalizacao: motivo, dataAndamento: new Date(d), sourceFile: 't', sourceSheet: 't', sourceRow: 1 })
  const reg = (cnpj: string, req: string) => ({ cnpj, name: 'E', number: '1', inscricao: req, requerimento: req, tipo: 'PRINCIPAL', situacao: 'ATIVO', cidade: '' })
  it('processo PJ aberto até o requerimento conta; depois não; outro motivo não; raiz vale', () => {
    const rows = [row('1/2025', '11.111.111/0001-11', 'FALTA DE REGISTRO DE PESSOA JURÍDICA', '2025-03-01T12:00:00'),
      row('2/2025', '22.222.222/0001-22', 'FALTA DE REGISTRO DE PESSOA JURÍDICA', '2025-06-01T12:00:00'),
      row('3/2025', '33.333.333/0001-33', 'FALTA DE ADMINISTRADOR RESPONSÁVEL TÉCNICO', '2025-01-01T12:00:00'),
      row('4/2025', '44.444.444/0001-44', 'FALTA DE REGISTRO DE PESSOA JURÍDICA', '2025-02-01T12:00:00')] as any
    const d = computeRegistroPJ(rows, {}, [reg('11111111000111', '2025-03-01'), reg('22222222000122', '2025-05-01'), reg('33333333000133', '2025-05-01'), reg('44444444000299', '2025-05-01')])
    const by = Object.fromEntries(d.records.map((r) => [r.cnpj, r]))
    expect(by['11111111000111'].via).toBe('cnpj'); expect(by['22222222000122'].process).toBeNull(); expect(by['22222222000122'].laterOnly).toBe(true)
    expect(by['33333333000133'].process).toBeNull(); expect(by['44444444000299'].via).toBe('raiz')
    expect(d.totals).toMatchObject({ total: 4, fromFisc: 2, laterOnly: 1 })
    expect(d.byYear).toEqual([{ year: 2025, registered: 4, opened: 3, converted: 2, fromFisc: 2, ia: { opened: 0, fromFisc: 0 }, fiscais: { opened: 3, fromFisc: 2 } }])
  })
})

describe.skipIf(!existsSync(BASE) || !existsSync(REG))('Registro PJ: base real (recontagem em Python: 100 de 1.057)', () => {
  it('por ano bate com a recontagem independente', async () => {
    const p = await parseFile(new File([readFileSync(BASE)], 'base.xlsx'))
    const buf = readFileSync(REG)
    const regs = parseRegistros(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, 'r.xlsx').registros
    const d = computeRegistroPJ(p.rows, p.extraMotives, regs)
    expect(d.totals.total).toBe(1057)
    // Python (só o motivo da base) dá 100; o app também deduz o motivo de processos "Não informado" pelo histórico (+ até 2).
    expect(d.totals.fromFisc).toBeGreaterThanOrEqual(100); expect(d.totals.fromFisc).toBeLessThanOrEqual(102)
    expect(d.byFiscal.reduce((s, f) => s + f.total, 0)).toBe(d.totals.fromFisc)
    expect(d.byYear.reduce((s, y) => s + y.fromFisc, 0)).toBe(d.totals.fromFisc)
    expect(d.byYear.map((y) => [y.year, y.opened, y.fromFisc])).toEqual([[2021, 310, 12], [2022, 230, 5], [2023, 332, 9], [2024, 527, 27], [2025, 671, 19], [2026, 874, 28]]) // só processos de Prospecta PJ / Falta de Registro de PJ, anos da base
    expect(d.byYear.filter((y) => y.ia).map((y) => [y.year, y.ia!.opened, y.ia!.fromFisc, y.fiscais!.opened, y.fiscais!.fromFisc])).toEqual([[2025, 303, 3, 368, 16], [2026, 309, 9, 565, 19]]) // IA × fiscais em 2025 e 2026
    expect(d.totals.opened).toBe(2944) // só motivo informado = Falta de Registro de PJ (igual à recontagem em Python: 100 registradas)
    expect(d.totals.fromFisc).toBe(100)
    // Comparativo com o total de registros do regional (pedido de 11/12/2026; recontagem em Python pela DataInscricao)
    expect(d.byYear.map((y) => [y.year, y.registered])).toEqual([[2021, 282], [2022, 148], [2023, 139], [2024, 133], [2025, 234], [2026, 121]])
    const c = registroComparativo(d)!
    expect(c.total).toMatchObject({ registered: 1057, fromFisc: 100, others: 957 })
    expect(c.rows.find((r) => r.year === 2026)).toMatchObject({ registered: 121, fromFisc: 28, pct: '23,1%' })
  }, 120000)
})

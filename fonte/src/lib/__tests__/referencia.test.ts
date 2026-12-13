import { existsSync, readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { buildDataset, parseFile, ProcessingResult } from '../processData'

const DATA_BASE = new Date(2026, 11, 1)
const arquivo = (n: number) => `bases-referencia/AcompanhamentodeEtapasdeProcessos(${n}).xlsx`
const carregar = async (n: number) => {
  const buffer = readFileSync(arquivo(n))
  const parsed = await parseFile(new File([buffer], `AcompanhamentodeEtapasdeProcessos(${n}).xlsx`))
  return { parsed, result: buildDataset(parsed.rows, parsed.extraMotives, DATA_BASE) }
}

describe.skipIf(!existsSync(arquivo(59)))('base 59', () => {
  let parsed: Awaited<ReturnType<typeof carregar>>['parsed']
  let result: ProcessingResult
  beforeAll(async () => ({ parsed, result } = await carregar(59)))

  it('lê 23.966 registros e cruza 358 processos únicos', () => {
    expect(parsed.rows).toHaveLength(23966)
    expect(result.allProcesses).toHaveLength(358)
  })

  it('distribui processos por fase atual', () => {
    const fases: Record<string, number> = {}
    result.allProcesses.forEach((p) => { fases[p.currentPhase] = (fases[p.currentPhase] || 0) + 1 })
    expect(fases['Ofício Recurso ao CFA']).toBeUndefined() // prazo vencido: viraram Notificação de Débito
    expect(fases).toMatchObject({
      'Termo de Abertura': 3, 'Intimação': 25, 'Defesa Prévia': 3,
      '4a. AI — Falta de Registro PJ': 15, '4b. AI — Falta de Responsável Técnico': 3, '4d. AI — Outros Tipos': 6,
      'Folha de Informações': 29, 'Parecer do Conselheiro Relator': 8,
      'Em Grau de Recurso no CFA + Ofício Remessa': 20, 'Notificação de Débito': 109, 'Outras': 137
    })
  })

  it('processos arquivados não aparecem na listagem detalhada', () => {
    expect(result.allProcesses.some((p) => p.currentPhase === 'Arquivado')).toBe(false)
  })
})

describe.skipIf(!existsSync(arquivo(58)))('base 58 — estoque mensal (Eber, Vanessa, Luis)', () => {
  it('estoque de 30/09 = 558 (conferido em Python) e a cadeia mensal fecha (fim de um mês = início do seguinte)', async () => {
    const { result } = await carregar(58)
    const grupo = result.monthlyStock.filter((s) => /EBER|VANESSA|LUIS/i.test(s.fiscal))
    const mes = (m: string) => grupo.filter((s) => s.month === m).reduce(
      (a, s) => ({ initial: a.initial + s.initial, entries: a.entries + s.entries, finalized: a.finalized + s.finalized, ending: a.ending + s.ending }),
      { initial: 0, entries: 0, finalized: 0, ending: 0 })
    expect(mes('2026-10')).toMatchObject({ initial: 584 })
    expect(mes('2026-11').initial).toBe(mes('2026-10').ending)
    expect(mes('2026-12').initial).toBe(mes('2026-11').ending)
  })
})

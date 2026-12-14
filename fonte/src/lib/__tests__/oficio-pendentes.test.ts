import { describe, expect, it } from 'vitest'
import { computeMeta, oficioPendentes } from '../meta'
import type { ProcessingResult, ProcessRecord } from '../processData'

const hoje = new Date(2026, 11, 14)
const rec = (number: string, fiscal: string, o: Partial<ProcessRecord> = {}): ProcessRecord => ({ number, year: 2026, fiscal, closed: false, firstDate: new Date(2026, 2, 10), finalDate: null, finalHistory: [], oficioDue: null, ...o })
const fake = (records: ProcessRecord[]) => ({ processRecords: records, generatedAt: hoje }) as unknown as ProcessingResult

describe('Ofício Recurso ao CFA a virar Notificação de Débito', () => {
  it('a lista tem exatamente os processos contados como "em Ofício CFA" nas Metas dos Fiscais', () => {
    const r = fake([
      rec('1/2026', 'EBER A', { oficioDue: new Date(2026, 11, 20) }), rec('2/2026', 'EBER A', { oficioDue: new Date(2026, 11, 29) }), rec('3/2026', 'LUIS B', { oficioDue: new Date(2027, 0, 5) }), // depois da data da projeção: fora
      rec('4/2026', 'LUIS B'), rec('5/2026', 'LUIS B', { oficioDue: new Date(2026, 11, 22), closed: true, finalDate: new Date(2026, 5, 1), finalHistory: [{ date: new Date(2026, 5, 1), phase: 'Notificação de Débito', final: true }] as never }),
      rec('6/2026', 'ALEXANDRE IA', { oficioDue: new Date(2026, 11, 22) })])
    const lista = oficioPendentes(r), meta = computeMeta(r)!
    expect(lista.map((x) => x.number).sort()).toEqual(['1/2026', '2/2026'])
    expect(lista.length).toBe(meta.total.oficioPending)
  })
})

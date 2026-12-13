import { describe, expect, it } from 'vitest'
import { defaultFilters, DUE_IN_TERM, DUE_OVERDUE, DUE_SOON, filterProcesses } from '../filters'
import type { ProcessRow } from '../processData'

const today = new Date(2026, 11, 9)
const row = (n: string, phase: string, due: Date | null, overdue = false) => ({ processNumber: n, fiscal: 'F', city: '', personType: 'PJ', inspectedName: '', document: '', motive: 'M', currentPhase: phase, currentStatus: '', stageDate: null, dueDate: due, latestStatus: '', latestDate: null, overdue, arCounts: {} }) as unknown as ProcessRow

describe('filtro de prazo com Ofício Recurso ao CFA', () => {
  const rows = [row('1/2026', 'Ofício Recurso ao CFA', new Date(2026, 11, 14)), row('2/2026', 'Ofício Recurso ao CFA', new Date(2026, 11, 10)), row('3/2026', 'Notificação de Débito', new Date(2026, 11, 1))]
  const f = { ...defaultFilters, phase: 'Ofício Recurso ao CFA' }
  it('"No prazo" mostra todos os Ofícios em andamento; "A vencer" só os de até 3 dias; nenhum vencido', () => {
    expect(filterProcesses(rows, { ...f, due: DUE_IN_TERM }, today).map((r) => r.processNumber)).toEqual(['1/2026', '2/2026'])
    expect(filterProcesses(rows, { ...f, due: DUE_SOON }, today).map((r) => r.processNumber)).toEqual(['2/2026'])
    expect(filterProcesses(rows, { ...f, due: DUE_OVERDUE }, today)).toEqual([])
  })
})

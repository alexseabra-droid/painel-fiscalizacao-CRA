import { describe, expect, it } from 'vitest'
import { defaultFilters, filterProcesses, PLACE_BOTH, PLACE_CFA, PLACE_JUR, daysInPlace } from '../filters'

const row = (n: string, currentStatus: string, latestStatus = currentStatus) => ({ processNumber: n, currentStatus, latestStatus, currentPhase: 'Outras', fiscal: 'F', motive: '', personType: 'PJ', city: '', inspectedName: '', overdue: false, dueDate: null, stageDate: new Date(2026, 9, 1), arCounts: {} }) as any

describe('filtro Onde está (aba Processos)', () => {
  const rows = [row('1/2026', 'FISC - PAF TRAMITADO AO JURÍDICO - SEI', 'AR ONLINE ENTREGUE'), row('2/2026', 'OFÍCIO REMESSA AO CFA'), row('3/2026', 'APRESENTOU RECURSO AO CFA'), row('4/2026', 'ARQUIVADO')]
  const f = (place: string) => filterProcesses(rows, { ...defaultFilters, place }).map((r) => r.processNumber)
  it('separa Jurídico, CFA e os dois; AR depois não muda', () => {
    expect(f(PLACE_JUR)).toEqual(['1/2026'])
    expect(f(PLACE_CFA)).toEqual(['2/2026', '3/2026'])
    expect(f(PLACE_BOTH)).toEqual(['1/2026', '2/2026', '3/2026'])
    expect(filterProcesses(rows, defaultFilters)).toHaveLength(4)
  })
  it('dias desde o andamento', () => { expect(daysInPlace(rows[0], new Date(2026, 9, 11))).toBe(10) })
})

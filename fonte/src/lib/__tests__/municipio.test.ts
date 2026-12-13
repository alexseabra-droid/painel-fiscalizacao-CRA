import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cityLabeler, parseCity } from '../city'
import { ALL_CITIES, defaultFilters, filterProcesses, NO_CITY } from '../filters'
import { buildDataset, parseFile, ProcessRow } from '../processData'

describe('município', () => {
  it('unifica variações de grafia', () => {
    const l = cityLabeler(['BA - SALVADOR - BA', 'BA - Salvador', 'BA - Salvador', 'BA - LAURO DE FREITAS', 'SP - São Paulo', '-- - Não Informado', undefined])
    expect(l.label(l.key('BA - SALVADOR - BA')!)).toBe('Salvador')
    expect(l.label(l.key('BA - LAURO DE FREITAS')!)).toBe('Lauro de Freitas')
    expect(l.key('SP - São Paulo')).toBeNull()
    expect(parseCity('-- - Não Informado')).toBeNull()
  })
  it('filtra por município e por sem município', () => {
    const rows = [{ city: 'Salvador' }, { city: 'Feira de Santana' }, { city: '' }].map((r, i) => ({ ...r, processNumber: String(i), currentPhase: 'Intimação', personType: 'PJ', overdue: false, dueDate: null, latestStatus: '', motive: '', fiscal: 'F', inspectedName: '' })) as unknown as ProcessRow[]
    expect(filterProcesses(rows, { ...defaultFilters, city: 'Salvador' }).map((r) => r.city)).toEqual(['Salvador'])
    expect(filterProcesses(rows, { ...defaultFilters, city: NO_CITY })).toHaveLength(1)
    expect(filterProcesses(rows, { ...defaultFilters, city: ALL_CITIES })).toHaveLength(3)
  })
})

const arquivo = 'bases-referencia/Acompanhamento_10.xlsx'
describe.skipIf(!existsSync(arquivo))('base completa', () => {
  it('cada processo ativo recebe o município; Salvador existe; bases sem Cidade ficam vazias', async () => {
    const p = await parseFile(new File([readFileSync(arquivo)], 'a.xlsx'))
    const r = buildDataset(p.rows, p.extraMotives, new Date(2026, 11, 1))
    const com = r.allProcesses.filter((x) => x.city)
    expect(com.length).toBeGreaterThan(r.allProcesses.length * 0.8)
    expect(com.some((x) => x.city === 'Salvador')).toBe(true)
    expect(r.allProcesses.some((x) => /^BA\s*-/.test(x.city) || x.city === x.city.toUpperCase() && x.city.length > 3)).toBe(false)
    expect(r.processRecords.length).toBe(r.reports.reduce((a, x) => a + x.metrics.total, 0))
  }, 60000)
})

import { arLabelForStatus } from '../processData'
import { NO_AR } from '../filters'

describe('filtro de AR: Sem AR', () => {
  const mk = (status: string) => ({ latestStatus: status, city: '', processNumber: status, currentPhase: 'Intimação', personType: 'PJ', overdue: false, dueDate: null, motive: '', fiscal: 'F', inspectedName: '' }) as unknown as ProcessRow
  it('Sem AR = último andamento não é de AR', () => {
    const rows = [mk('FISC - AR LIDO'), mk('FISC - INTIMAÇÃO'), mk('FISC - CORRESPONDÊNCIA ENVIADA'), mk('FISC - ARQUIVADO')]
    const sem = filterProcesses(rows, { ...defaultFilters, arType: NO_AR })
    expect(sem.map((r) => r.latestStatus).sort()).toEqual(['FISC - ARQUIVADO', 'FISC - INTIMAÇÃO'])
    expect(sem.every((r) => arLabelForStatus(r.latestStatus) === null)).toBe(true)
    expect(filterProcesses(rows, { ...defaultFilters, arType: 'AR Lido' })).toHaveLength(1)
  })
})

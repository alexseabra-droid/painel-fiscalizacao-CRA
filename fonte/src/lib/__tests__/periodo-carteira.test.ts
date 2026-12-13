import { describe, expect, it } from 'vitest'
import { portfolioPeriod } from '../../components/ManagerOverview'
import type { ProcessingResult } from '../processData'

const res = (nums: string[]) => ({ reports: [{ processes: nums.map((processNumber) => ({ processNumber })) }], generatedAt: new Date(2026, 11, 10) }) as unknown as ProcessingResult

describe('período da carteira por fiscal', () => {
  it('mostra o intervalo de anos e a data da base', () => {
    expect(portfolioPeriod(res(['00001/2021', '00002/2026', '00003/2024']))).toEqual({ label: 'processos de 2021 a 2026', asOf: '10/12/2026' })
  })
  it('um ano só', () => {
    expect(portfolioPeriod(res(['00001/2026'])).label).toBe('processos de 2026')
  })
  it('sem processos', () => {
    expect(portfolioPeriod(res([])).label).toBe('')
  })
})

import { describe, expect, it } from 'vitest'
import { computeMultas } from './multas'
import type { RawRow } from './processData'

const row = (n: string, fiscal: string, a: string, d: string, cnpj = '12345678000199'): RawRow => ({ numeroProcesso: n, nomeFiscal: fiscal, nomeFiscalizado: 'X', numeroCNPJ: cnpj, andamento: a, dataAndamento: new Date(d), sourceFile: 't', sourceSheet: 't', sourceRow: 1 })

describe('multas', () => {
  it('detecta paga, dobro, cancelada e regularizado', () => {
    const rows = [
      row('1', 'Ana', 'FISC - AI - FALTA DE REGISTRO - PJ - DOBRO', '2026-03-01T12:00:00'),
      row('1', 'Ana', 'Fisc - MULTA PAGA', '2026-04-01T12:00:00'),
      row('1', 'Ana', 'FISC - REGULARIZADO', '2026-04-10T12:00:00'),
      row('2', 'Ana', 'FISC - MULTA CANCELADA', '2026-05-01T12:00:00'),
      row('3', 'Bia', 'FISC - OFICIO MULTA EM DOBRO PELO SEI', '2026-05-02T12:00:00'),
      row('4', 'Bia', 'FISC - TERMO DE ABERTURA', '2026-05-02T12:00:00'),
      row('5', 'Bia', 'FISC - AI - FALTA DE REGISTRO - PJ', '2026-05-03T12:00:00')
    ]
    const d = computeMultas(rows)
    expect(d.totals).toMatchObject({ processes: 4, paid: 1, canceled: 1, doubled: 2, paidAndDoubled: 1, doubledNotPaid: 1, regularized: 1, paidWithoutRegistration: 0 })
    expect(d.fiscals).toEqual(['Ana', 'Bia'])
    expect(d.records.find((r) => r.number === '1')?.paid?.getMonth()).toBe(3)
  })
})

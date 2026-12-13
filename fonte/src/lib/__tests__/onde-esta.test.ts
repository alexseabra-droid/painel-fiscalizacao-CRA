import { describe, expect, it } from 'vitest'
import { computeOndeEsta } from '../ondeEsta'
import type { RawRow } from '../processData'

let i = 0
const r = (num: string, andamento: string, d: string, fiscal = 'FISCAL TESTE'): RawRow => ({ numeroProcesso: num, nomeFiscal: fiscal, nomeFiscalizado: 'EMPRESA FICTÍCIA', numeroCNPJ: '', andamento, dataAndamento: new Date(d + 'T12:00:00'), sourceFile: 'f', sourceSheet: 's', sourceRow: i++ })

describe('processos no Jurídico e no CFA (último andamento sem AR)', () => {
  const rows = [
    r('00001/2026', 'FISC - AI', '2026-01-10'), r('00001/2026', 'PAF TRAMITADO AO JURÍDICO', '2026-10-01'), r('00001/2026', 'AR ONLINE ENTREGUE', '2026-10-05'),
    r('00002/2025', 'APRESENTOU RECURSO AO CFA', '2026-01-01', 'OUTRO FISCAL'), r('00002/2025', 'OFÍCIO REMESSA AO CFA', '2026-02-01', 'OUTRO FISCAL'),
    r('00003/2025', 'PAF TRAMITADO AO JURÍDICO', '2026-03-01'), r('00003/2025', 'ARQUIVADO', '2026-04-01')
  ]
  const [jur, cfa] = computeOndeEsta(rows, new Date(2026, 11, 10))
  it('o AR depois não tira do Jurídico; andamento seguinte tira', () => {
    expect(jur.list.map((p) => p.number)).toEqual(['00001/2026'])
    expect(jur.list[0].days).toBe(70)
  })
  it('CFA conta remessa/recurso e agrupa por fiscal', () => {
    expect(cfa.total).toBe(1); expect(cfa.byFiscal).toEqual([{ fiscal: 'OUTRO FISCAL', total: 1 }]); expect(cfa.over180).toBe(1)
  })
})

import { describe, expect, it } from 'vitest'
import { combineReceipts, receiptSources, type Payment } from '../recebimentos'

const p = (cnpj: string, date: string, valor: number, parcela = '1/1'): Payment => ({ cnpj, name: '', date, valor, tipo: 'Multa por Inadimplência', exercicio: '2026', parcela, forma: '' })
const src = (fileName: string, payments: Payment[]) => ({ fileName, loadedAt: '2026-12-01T00:00:00Z', generatedAt: '', payments })

describe('vários relatórios de recebimentos', () => {
  it('soma os relatórios e conta uma vez o que se repete entre eles', () => {
    const a = src('jan-jun.xlsx', [p('1', '2026-01-10', 100), p('2', '2026-06-30', 50)])
    const b = src('jun-dez.xlsx', [p('2', '2026-06-30', 50), p('3', '2026-11-02', 70)])
    const r = combineReceipts([a, b])!
    expect(r.payments.map((x) => x.cnpj)).toEqual(['1', '2', '3'])
    expect(r.payments.reduce((s, x) => s + x.valor, 0)).toBe(220)
    expect(receiptSources(r)).toHaveLength(2)
  })
  it('mantém pagamentos iguais dentro do mesmo relatório', () => {
    const r = combineReceipts([src('a.xlsx', [p('1', '2026-01-10', 100), p('1', '2026-01-10', 100)]), src('b.xlsx', [p('1', '2026-01-10', 100)])])!
    expect(r.payments).toHaveLength(2)
  })
  it('relatório antigo guardado sozinho continua valendo', () => {
    expect(receiptSources({ ...src('x.xlsx', [p('1', '2026-01-01', 1)]) })).toHaveLength(1)
    expect(combineReceipts([])).toBeNull()
  })
})

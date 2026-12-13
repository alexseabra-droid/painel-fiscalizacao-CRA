import { describe, expect, it } from 'vitest'
import { installmentPlans, type Payment } from '../recebimentos'
import { generatedPaidInYear, paidInstallments } from '../multasPagas'

const pay = (o: Partial<Payment>): Payment => ({ cnpj: '11222333000181', name: 'Empresa Exemplo', date: '2026-03-10', valor: 100, tipo: 'Multa Falta de Registro Pessoa Jurídica', exercicio: '2026', parcela: '1/1', forma: 'Arquivo banco', ...o })

describe('parcelamento (boleto só o recebido; cartão de crédito considerado pago)', () => {
  it('boleto: k de N parcelas pagas, sem estimativa', () => {
    const pl = installmentPlans([1, 2, 3].map((k) => pay({ parcela: `${k}/10` })))
    expect(pl).toHaveLength(1)
    expect(pl[0]).toMatchObject({ paid: 3, total: 10, value: 300, cardToReceive: 0, text: 'Boleto: 3 de 10 parcelas pagas' })
  })
  it('cartão de crédito: considerado pago, parcelas que faltam pela média', () => {
    const pl = installmentPlans([1, 2, 3, 4, 5, 6].map((k) => pay({ parcela: `${k}/10`, forma: 'VISA CREDITO', valor: 50 })))
    expect(pl[0]).toMatchObject({ paid: 6, total: 10, value: 300, cardToReceive: 200, text: 'Cartão 10x (considerado pago)' })
  })
  it('débito no cartão e à vista não são parcelamento', () => {
    const pl = installmentPlans([pay({ forma: 'VISA DEBITO' })])
    expect(pl[0]).toMatchObject({ card: false, cardToReceive: 0, text: 'À vista' })
  })
  it('multas pagas: quadro de parcelamentos e quitadas', () => {
    const ps = [pay({ cnpj: 'A1', valor: 200 }), ...[1, 2].map((k) => pay({ cnpj: 'B1', parcela: `${k}/5` })), ...[1, 2].map((k) => pay({ cnpj: 'C1', parcela: `${k}/4`, forma: 'MASTER CREDITO' }))]
    const r = paidInstallments(ps, [2026])
    expect(r.rows.map((x) => [x.payers, x.parcels, x.value, x.cardToReceive])).toEqual([[1, 1, 200, 0], [1, 2, 200, 200], [0, 0, 0, 0], [1, 2, 200, 0]])
    expect(r.total).toMatchObject({ payers: 3, value: 600, cardToReceive: 200 })
    const ai = [{ date: new Date(2026, 0, 5) }]
    const g = generatedPaidInYear([{ group: 'x', cnpj: 'B1', paid: null, ai }, { group: 'x', cnpj: 'C1', paid: null, ai }], ps, 2026, (s) => s, ['x'])
    expect(g.total).toMatchObject({ paid: 2, complete: 1, incomplete: 1 })
  })
})

describe('parcelamento entre anos', () => {
  it('boleto quitado no ano seguinte conta como quitado também no ano anterior', () => {
    const ps = [1, 2, 3].map((k) => pay({ cnpj: 'D1', parcela: `${k}/3`, date: k < 3 ? '2025-11-10' : '2026-01-10' }))
    expect(paidInstallments(ps, [2025]).rows[2]).toMatchObject({ payers: 1, parcels: 2 })
    expect(paidInstallments(ps, [2025]).rows[3].payers).toBe(0)
  })
  it('Parcelamentos = Pagamentos: mesma parcela paga duas vezes (débitos iguais) conta duas parcelas', () => {
    const ps = [pay({ parcela: '1/5' }), pay({ parcela: '1/5', valor: 50 }), pay({ parcela: '2/5' })]
    const t = paidInstallments(ps, [2026]).total
    expect(t.parcels).toBe(ps.length)
    expect(t.value).toBe(250)
  })
  it('Inadimplência PJ: parcelamentos de qualquer tipo de pagamento (include)', () => {
    const ps = [pay({ tipo: 'Anuidade Pessoa Jurídica', parcela: '1/3' }), pay({ tipo: 'Anuidade Pessoa Jurídica', parcela: '2/3' }), pay({ cnpj: 'B1', tipo: 'Anuidade Pessoa Jurídica' })]
    expect(paidInstallments(ps, [2026]).total.parcels).toBe(0) // padrão: só multas
    const t = paidInstallments(ps, [2026], () => true).total
    expect(t.parcels).toBe(3); expect(t.payers).toBe(2)
  })
})

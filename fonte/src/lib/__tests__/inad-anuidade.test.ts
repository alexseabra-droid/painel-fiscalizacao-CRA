import { describe, expect, it } from 'vitest'
import { isInadType } from '../recebimentos'

describe('Inadimplência PJ: só anuidades de PJ (pedido de 11/12/2026)', () => {
  it('aceita Anuidade, Proporcional e Complementar de PJ', () => {
    for (const t of ['Anuidade', 'Anuidade Proporcional', 'Anuidade Complementar', 'Anuidade Pessoa Jurídica', 'ANUIDADE PROPORCIONAL PESSOA JURÍDICA', 'Anuidade Complementar de Pessoa Jurídica', 'Anuidade PJ 2026']) expect(isInadType(t)).toBe(true)
  })
  it('recusa multas, anuidade de PF e outros débitos', () => {
    for (const t of ['Multa por Inadimplência', 'Anuidade Pessoa Física', 'Anuidade Profissional', 'Taxa de Registro', 'Multa Falta de Registro Pessoa Jurídica', '']) expect(isInadType(t)).toBe(false)
  })
})

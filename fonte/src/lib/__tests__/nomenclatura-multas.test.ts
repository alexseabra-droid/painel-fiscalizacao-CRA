import { describe, expect, it } from 'vitest'
import { FINE_TYPES, ignoredFineTypes, isFineType } from '../multasPagas'
import type { Payment } from '../recebimentos'

describe('multas pagas: só as nomenclaturas de multa da fiscalização (pedido de 11/12/2026)', () => {
  it('aceita as 16 da lista, com variação de caixa, acento e "R$"', () => {
    expect(FINE_TYPES).toHaveLength(16)
    for (const t of FINE_TYPES) expect(isFineType(t)).toBe(true)
    expect(isFineType('MULTA POR FALTA DE REGISTRO PROFISSIONAL')).toBe(true)
    expect(isFineType('(6) MULTA - FALTA DE REGISTRO DE PESSOA JURÍDICA NO CRA - CAPITAL SOCIAL DE R$ 2.000.000,01 A R$ 10.000.000,00')).toBe(true)
    expect(isFineType('Multa Falta de Registro Pessoa Juridica')).toBe(true)
  })
  it('recusa anuidade, multa eleitoral e outras', () => {
    for (const t of ['Anuidade PJ', 'Multa Eleitoral', 'Taxa de Registro', 'Multa']) expect(isFineType(t)).toBe(false)
    const p = (tipo: string): Payment => ({ cnpj: '', name: '', date: '2026-01-01', valor: 1, tipo, exercicio: '', parcela: '', forma: '' })
    expect(ignoredFineTypes([p('Multa Eleitoral'), p('Anuidade PJ'), p('Multa por Inadimplência')])).toEqual(['Multa Eleitoral'])
  })
})

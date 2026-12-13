import { describe, expect, it } from 'vitest'
import { craOf, REGIONAL_DEFAULT, UFS, HIGHLIGHT_FISCAL_NAME, IA_NAME, IS_DEFAULT_REGIONAL, REGIONAL, SECTOR_GOALS, TARGET_PERCENT } from '../config'

describe('meu regional', () => {
  it('sem nada salvo, valem os valores do CRA-BA', () => {
    expect(IS_DEFAULT_REGIONAL).toBe(true)
    expect(REGIONAL.sigla).toBe('CRA-BA'); expect(REGIONAL.uf).toBe('BA')
  })
  it('UF preenche sigla e nome', () => {
    expect(UFS).toHaveLength(27)
    expect(craOf('SP')).toEqual({ sigla: 'CRA-SP', nome: 'Conselho Regional de Administração de São Paulo' })
    expect(craOf('BA')).toEqual({ sigla: REGIONAL_DEFAULT.sigla, nome: REGIONAL_DEFAULT.nome })
    expect(TARGET_PERCENT).toBe(0.7)
    expect(HIGHLIGHT_FISCAL_NAME).toBe('alexandre')
    expect(IA_NAME).toBe('Alexandre')
    expect(SECTOR_GOALS).toMatchObject({ openPJ: 552, openRT: 150, openPF: 120, plenaryReferrals: 700, oldStockUntil2024: 136, oldStockUntil2024Done: 126, stock2025: 227, stock2025Done: 196, oldStockPercent: 0.8, finePercent: 0.8 })
    expect(SECTOR_GOALS.oldStockDeadline).toEqual(new Date(2026, 6, 31))
  })
})

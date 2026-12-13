import { describe, expect, it } from 'vitest'
import { classifyStage, FINAL_PHASES, processNumberYear, snapshotStage } from '../processData'

describe('base resumida (outros regionais)', () => {
  it('fase atual vira o andamento equivalente', () => {
    const fase = (f: string, m = '') => classifyStage(snapshotStage(f, m))
    expect(fase('Processo arquivado')).toBe('Arquivado')
    expect(fase('Notificação de Débito')).toBe('Notificação de Débito')
    expect(fase('Segunda Instância')).toBe('Em Grau de Recurso no CFA + Ofício Remessa')
    expect(fase('Plenária')).toBe('Parecer do Conselheiro Relator')
    expect(fase('Auto de Infração', 'Falta de registro de Pessoa Jurídica no CRA')).toBe('4a. AI — Falta de Registro PJ')
    expect(fase('Auto de Infração', 'Falta do Administrador Responsável Técnico')).toBe('4b. AI — Falta de Responsável Técnico')
    expect(fase('Ofício de Notificação')).toBe('Intimação')
    expect(fase('Processo Aberto')).toBe('Termo de Abertura')
    expect(FINAL_PHASES).not.toContain(fase('Plenária'))
  })
  it('ano do número SEI', () => {
    expect(processNumberYear('476905.003550/2026-84')).toBe(2026)
    expect(processNumberYear('00001/2025')).toBe(2025)
  })
})

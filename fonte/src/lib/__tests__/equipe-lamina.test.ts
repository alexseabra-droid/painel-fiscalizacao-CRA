import { describe, expect, it } from 'vitest'
import { equipe, teamFrame, withTeamFrame } from '../teamSlide'

describe('lâmina da equipe do setor (pedido de 11/12/2026)', () => {
  it('Diretor de Fiscalização e Registro antes do Coordenador', () => {
    const cargos = equipe().map((m) => m.cargo)
    expect(cargos.indexOf('Diretor de Fiscalização e Registro')).toBeLessThan(cargos.indexOf('Coordenador de Fiscalização'))
    expect(teamFrame()!.kicker).toBe('SETOR DE FISCALIZAÇÃO')
  })
  it('entra antes do último quadro, uma vez só', () => {
    const s = [{ kicker: 'A', title: 'a', narration: '' }, { kicker: 'ENCERRAMENTO', title: 'Obrigado', narration: '' }]
    const r = withTeamFrame(s)
    expect(r.map((q) => q.kicker)).toEqual(['A', 'SETOR DE FISCALIZAÇÃO', 'ENCERRAMENTO'])
    expect(withTeamFrame(r)).toHaveLength(3)
  })
})

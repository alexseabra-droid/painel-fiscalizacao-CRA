import { describe, expect, it } from 'vitest'
import { aiGroup } from '../multas'

describe('tipo da multa pelo Auto de Infração', () => {
  it('usa o que o AI autuou', () => {
    expect(aiGroup('INADIMPLÊNCIA PJ')).toBe('INAD')
    expect(aiGroup('FALTA DE RESPONSÁVEL TÉCNICO - DOBRO')).toBe('RT')
    expect(aiGroup('FALTA DE REGISTRO - PF')).toBe('PF')
    expect(aiGroup('FALTA DE REGISTRO - PJ')).toBe('PJ')
    expect(aiGroup('EMBARAÇO A FISCALIZAÇÃO - PJ')).toBe('OUT')
    expect(aiGroup('')).toBeNull()
  })
})

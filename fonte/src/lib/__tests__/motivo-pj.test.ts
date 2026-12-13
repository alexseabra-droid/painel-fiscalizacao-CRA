import { it, expect } from 'vitest'
import { mergeMotive, PJ_MERGED, RT_MERGED } from '../processData'
it('unifica Falta de Registro - PJ com Falta de Registro de Pessoa Jurídica', () => {
  for (const m of ['FALTA DE REGISTRO - PJ', 'Falta de Registro PJ', 'FALTA DE REGISTRO DE PESSOA JURÍDICA', 'FALTA DE REGISTRO - PESSOA JURIDICA']) expect(mergeMotive(m)).toBe(PJ_MERGED)
  expect(mergeMotive('FALTA DE REGISTRO DE PESSOA FÍSICA')).toBe('FALTA DE REGISTRO DE PESSOA FÍSICA')
  expect(mergeMotive('FALTA DE RESPONSÁVEL TÉCNICO')).toBe(RT_MERGED)
})

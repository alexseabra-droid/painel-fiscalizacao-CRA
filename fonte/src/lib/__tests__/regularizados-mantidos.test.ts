import { describe, expect, it } from 'vitest'
import { setDemo } from '../demo'
import { desfazerManter, loadMantidos, manter } from '../regularizadosMantidos'

describe('AI mantido pelo operador (na demonstração: só em memória)', () => {
  it('mantém, anota o motivo e desfaz', () => {
    setDemo(true)
    try {
      manter('00001/2026', ' Anuidade 2026 em aberto ', ' Maria Teste ', new Date(2026, 11, 14))
      expect(loadMantidos()).toEqual([{ number: '00001/2026', motivo: 'Anuidade 2026 em aberto', por: 'Maria Teste', em: '2026-12-14' }])
      manter('00001/2026', 'outro motivo', '', new Date(2026, 11, 15)) // mesmo processo: substitui, sem duplicar
      expect(loadMantidos()).toHaveLength(1)
      desfazerManter('00001/2026')
      expect(loadMantidos()).toEqual([])
    } finally { setDemo(false) }
  })
})

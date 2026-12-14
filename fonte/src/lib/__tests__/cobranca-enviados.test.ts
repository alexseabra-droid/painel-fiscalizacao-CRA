import { describe, expect, it } from 'vitest'
import { setDemo } from '../demo'
import { desfazerUltimoLote, loadEnviados, marcarEnviados, semDuplicar } from '../cobrancaEnviados'

describe('controle dos processos encaminhados ao Financeiro (na demonstração: só em memória)', () => {
  it('não duplica pelo número do processo, separa repetidos e desfaz o último lote', () => {
    setDemo(true)
    try {
      expect(marcarEnviados(['1/2026', '2/2026'], ' Maria Teste ', new Date(2026, 11, 14, 9, 0))).toBe(2)
      expect(marcarEnviados(['2/2026', '3/2026', '3/2026'], '', new Date(2026, 11, 15, 10, 30))).toBe(1) // 2/2026 já enviado; 3/2026 só uma vez
      const { novos, repetidos } = semDuplicar([{ number: '1/2026' }, { number: '3/2026' }, { number: '4/2026' }])
      expect(novos.map((r) => r.number)).toEqual(['4/2026'])
      expect(repetidos.map((r) => [r.number, r.enviadoEm, r.enviadoPor])).toEqual([['1/2026', '14/12/2026', 'Maria Teste'], ['3/2026', '15/12/2026', '']])
      expect(desfazerUltimoLote()).toBe(1) // só o lote de 15/12
      expect(loadEnviados().map((e) => e.number)).toEqual(['1/2026', '2/2026'])
      desfazerUltimoLote()
      expect(loadEnviados()).toEqual([])
    } finally { setDemo(false) }
  })
})

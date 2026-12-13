import { describe, expect, it } from 'vitest'
import { falaPtBR, tempoLeitura } from '../voz'
import { slideSeconds } from '../storyboard'

describe('voz e tempo dos slides', () => {
  it('texto para a voz em português', () => {
    expect(falaPtBR('Total R$ 2.664.019,76 • 45,5% da meta, CI Nº. 4, CRA-BA')).toBe('Total 2.664.019,76 , 45,5 por cento da meta, CI número 4, CRA BA')
  })
  it('tempo de leitura: mínimo de 10 s, cresce com o texto, máximo de 60 s', () => {
    expect(tempoLeitura('Obrigado')).toBe(10)
    expect(tempoLeitura(Array(100).fill('palavra').join(' '))).toBe(43)
    expect(tempoLeitura(Array(1000).fill('palavra').join(' '))).toBe(60)
    const tabela = { kicker: 'X', title: 'Tabela', narration: 'Curta.', table: Array.from({ length: 12 }, (_, i) => [`Linha ${i}`, '1.234', 'R$ 5.678,90']) }
    expect(slideSeconds(tabela, 'auto')).toBeGreaterThanOrEqual(18)
  })
})

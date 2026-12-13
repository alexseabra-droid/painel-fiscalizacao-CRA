import { describe, expect, it } from 'vitest'
import { pickBrazilianVoice } from '../voz'
const v = (name: string, lang: string) => ({ name, lang }) as SpeechSynthesisVoice
describe('voz do navegador', () => {
  it('escolhe a voz do Brasil, nunca a de Portugal', () => {
    const r = pickBrazilianVoice([v('Microsoft Helia Online (Natural) - Portuguese (Portugal)', 'pt-PT'), v('Joana', 'pt-PT'), v('Luciana', 'pt-BR'), v('Microsoft Francisca Online (Natural) - Portuguese (Brazil)', 'pt-BR'), v('Alex', 'en-US')])
    expect(r?.name).toContain('Francisca')
  })
  it('sem voz do Brasil não escolhe nenhuma', () => {
    expect(pickBrazilianVoice([v('Joana', 'pt-PT'), v('Alex', 'en-US')])).toBeNull()
  })
})

import { describe, expect, it } from 'vitest'
import { wantsSummary } from '../route'

describe('qual tela abrir', () => {
  it('celular abre o resumo; computador abre o sistema completo', () => {
    expect(wantsSummary('', true)).toBe(true)
    expect(wantsSummary('', false)).toBe(false)
  })
  it('#resumo força o resumo e #completo força o sistema completo', () => {
    expect(wantsSummary('#resumo', false)).toBe(true)
    expect(wantsSummary('#completo', true)).toBe(false)
  })
})

import { wantsSummary as wsDemo } from '../route'
it('#demo abre o sistema completo, mesmo no celular', () => { expect(wsDemo('#demo', true)).toBe(false) })

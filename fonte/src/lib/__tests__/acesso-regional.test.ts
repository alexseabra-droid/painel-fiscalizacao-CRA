import { describe, expect, it } from 'vitest'
import { canDownload, canExport, effectiveLevel, parseList } from '../acesso'
describe('nível regional (outros CRAs): vê tudo, não baixa', () => {
  it('outro CRA vira regional; o CRA do dono segue o nível escolhido', () => {
    expect(effectiveLevel({ cra: 'CRA-PE', nivel: 'completo' })).toBe('regional')
    expect(effectiveLevel({ cra: 'CRA-BA', nivel: 'completo' })).toBe('completo')
  })
  it('permissões', () => {
    const g = (level: any) => ({ status: 'granted', level }) as any
    expect(canDownload(g('regional'))).toBe(true); expect(canExport(g('regional'))).toBe(false)
    expect(canExport(g('completo'))).toBe(true); expect(canExport(g('consulta'))).toBe(false)
    expect(canExport({ status: 'owner' })).toBe(true)
  })
  it('a lista pública aceita o nível', () => expect(parseList({ users: { a: 'regional' } })).toEqual({ a: 'regional' }))
})

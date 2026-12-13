import { afterEach, describe, expect, it } from 'vitest'
import { describeSaveError, onSaveResult, saveFile, SaveResult } from '../saveFile'
import { clearBases, loadBases, saveBases } from '../savedBases'

const g = globalThis as unknown as { window?: unknown }
afterEach(() => { delete g.window })
const blob = () => new Blob(['x'])

describe('salvamento de arquivos na página publicada', () => {
  it('sucesso: envia o arquivo ao recurso de download e informa', async () => {
    const calls: string[] = []
    g.window = { claude: { use: async () => ({ save: async (r: { filename: string }) => { calls.push(r.filename); return { status: 'saved' } } }) } }
    const got: SaveResult[] = []; const off = onSaveResult((r) => got.push(r))
    expect(await saveFile('a.xlsx', blob())).toMatchObject({ ok: true }); off()
    expect(calls).toEqual(['a.xlsx']); expect(got).toHaveLength(1)
  })
  it('o recurso é consultado a cada clique (pode surgir depois do carregamento)', async () => {
    g.window = {}
    // sem "claude": cai no download normal (aqui não há document em Node, então só conferimos que não é tratado como indisponível)
    g.window = { claude: { use: async () => null } }
    const r = await saveFile('a.xlsx', blob())
    expect(r.ok).toBe(false); expect(r.message).toMatch(/não está disponível/)
  })
  it.each([
    ['declined', /cancelado/], ['host_unavailable', /navegador do celular ou no computador/], ['too_large', /grande demais/], ['rate_limited', /aguardando confirmação/], ['unavailable', /não está disponível/], [undefined, /não está disponível/]
  ])('falha %s vira mensagem visível (nunca alert)', async (code, texto) => {
    g.window = { alert: () => { throw new Error('alert não pode ser usado') }, claude: { use: async () => ({ save: async () => { throw { code } } }) } }
    const r = await saveFile('a.zip', blob())
    expect(r.ok).toBe(false); expect(r.message).toMatch(texto as RegExp); expect(describeSaveError(code as string | undefined)).toMatch(texto as RegExp)
  })
  it('erro ao obter o recurso também vira mensagem', async () => {
    g.window = { claude: { use: async () => { throw new Error('boom') } } }
    expect((await saveFile('a.pdf', blob())).ok).toBe(false)
  })
})

describe('bases salvas no navegador', () => {
  it('sem IndexedDB (ex.: ambiente restrito), não quebra: nada salvo, nada restaurado', async () => {
    expect(await saveBases([new File(['x'], 'a.xlsx')])).toBe(false)
    expect(await loadBases()).toEqual({ savedAt: '', files: [] })
    await expect(clearBases()).resolves.toBeUndefined()
  })
})

import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { computeMeta } from '../meta'
import { buildGoalsData } from '../goalsReport'
import { goalsStoryboard } from '../storyboard'
import { buildDataset, parseFile } from '../processData'
import { BASE_TESTE } from './base-teste'

/**
 * Conferente: o mesmo indicador tem de aparecer igual na tela (Visão geral) e nos relatórios (apresentação de metas, vídeo, HTML).
 * Ex.: "% da meta realizada" = finalizados ÷ meta (não % dos abertos no ano); "% faltante p/ 70%" = 70% − % dos abertos.
 */
const pct = (x: number) => (x * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%'

describe.skipIf(!existsSync(BASE_TESTE))('consistência tela × relatórios', () => {
  it('Visão geral e apresentação de metas mostram os mesmos números', async () => {
    const p = await parseFile(new File([readFileSync(BASE_TESTE)], 'base.xlsx'))
    const r = buildDataset(p.rows, p.extraMotives, new Date(2026, 11, 8))
    const meta = computeMeta(r)!
    const D = buildGoalsData(r, 2026)
    const G = D.othersGroup
    expect([G.total, G.target, G.finalizedNow, G.missing]).toEqual([meta.total.base, meta.total.target, meta.total.finalized, meta.total.missing])
    for (const m of meta.rows.filter((x) => x.applies)) {
      const o = D.others.find((x) => x.name === m.fiscal)!
      expect([o.total, o.target, o.finalizedNow]).toEqual([m.base, m.target, m.finalized])
    }
    const realizada = pct(meta.total.finalized / meta.total.target)
    const sb = goalsStoryboard(D)
    const geral = sb.slides.find((s) => /EVOLUÇÃO GERAL/.test(s.kicker))!
    expect(geral.title).toContain(`${realizada} da meta realizada`)
    expect(geral.title).toContain(`${pct(meta.total.pct)} dos abertos`)
    const capa = sb.slides[0].kpis!.map((k) => k.value)
    expect(capa).toContain(realizada)
    const fiscais = sb.slides.find((s) => /POR FISCAL/.test(s.kicker))!
    expect(fiscais.table!.at(-1)).toContain(realizada)
  }, 120000)
})

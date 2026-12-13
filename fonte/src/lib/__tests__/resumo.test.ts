import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { computeMeta, computeSectorMeta4 } from '../meta'
import { computeStatusMetrics } from '../dashboards'
import { buildDataset, parseFile } from '../processData'
import { summaryStoryboard } from '../summaryStoryboard'
import { BASE_TESTE } from './base-teste'

/** Apresentação resumida: os números têm de ser os mesmos das telas (conferente). */
describe.skipIf(!existsSync(BASE_TESTE))('apresentação resumida', () => {
  it('traz carteira, meta e destaques iguais às telas', async () => {
    const p = await parseFile(new File([readFileSync(BASE_TESTE)], 'base.xlsx'))
    const r = buildDataset(p.rows, p.extraMotives, new Date(2026, 11, 8))
    const sb = summaryStoryboard(r, p.rows, p.extraMotives, [])
    const meta = computeMeta(r)!
    const pct = (meta.total.finalized / meta.total.target * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%'
    // 4º cartão da capa = Meta 4 do setor de 2026 (pedido de 10/12/2026)
    const m4 = computeSectorMeta4(r)!
    const pct4 = (m4.total.finalized / m4.total.target * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%'
    expect(sb.slides[0].kpis!.map((k) => k.label)).toEqual([expect.stringMatching(/^Processos no acervo \(\d{4}–\d{4}\)$/), 'Ativos', 'Finalizados', 'Meta 4 de 2026 realizada'])
    expect(sb.slides[0].kpis![0].value).toBe(computeStatusMetrics(r)!.total.toLocaleString('pt-BR'))
    expect(sb.slides[0].kpis![3].value).toBe(pct4)
    expect(sb.slides[0].kpis![3].sub).toContain('abertos em 2026')
    expect(sb.slides.find((s) => s.kicker.startsWith('META'))!.title).toBe(`${pct} da meta realizada`)
    expect(sb.slides.find((s) => s.kicker === 'METAS DO SETOR')).toBeTruthy()
    expect(sb.slides.some((s) => s.kicker === 'RECEBIMENTOS' && s.title.includes('multas pagas'))).toBe(false) // sem recebimentos, sem multas pagas
  }, 120000)
})

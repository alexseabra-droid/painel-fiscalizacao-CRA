import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { buildDataset, parseFile } from '../processData'
import { buildGoalsData } from '../goalsReport'
import { buildExecutiveData } from '../executiveReport'
import { executiveStoryboard, goalsStoryboard, roteiroTxt, slideSeconds } from '../storyboard'

const arquivo = 'bases-referencia/Acompanhamento_10.xlsx'
describe.skipIf(!existsSync(arquivo))('roteiro e quadros do vídeo', () => {
  it('metas e executivo geram roteiro com os números da base', async () => {
    const p = await parseFile(new File([readFileSync(arquivo)], 'a.xlsx'))
    const result = buildDataset(p.rows, p.extraMotives, new Date(2026, 11, 6))
    const g = buildGoalsData(result, 2026)
    const sb = goalsStoryboard(g)
    expect(sb.slides.length).toBeGreaterThanOrEqual(4)
    const txt = roteiroTxt(sb)
    expect(txt).toContain(g.othersGroup.total.toLocaleString('pt-BR'))
    expect(txt).toContain('QUADRO 1')
    expect(sb.slides.filter((s) => s.kicker !== 'ENCERRAMENTO').every((s) => s.narration.length > 40)).toBe(true)
    expect(sb.slides[sb.slides.length - 1].title).toBe('Obrigado')
    const ex = executiveStoryboard(buildExecutiveData(p.rows, 2026, p.extraMotives))
    expect(ex.slides.length).toBeGreaterThanOrEqual(8)
    expect(ex.slides[ex.slides.length - 1].title).toBe('Obrigado')
    expect(roteiroTxt(ex)).toContain('QUADRO')
    expect(slideSeconds(sb.slides[0], 'auto')).toBeGreaterThanOrEqual(6)
    expect(slideSeconds(sb.slides[0], 10)).toBe(10)
  }, 120000)
})

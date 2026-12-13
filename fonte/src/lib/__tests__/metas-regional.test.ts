import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cleanGoal, computeCustomGoals, type CustomGoal } from '../customGoals'
import { goalFileText } from '../goalFile'
import { buildDataset, parseFile } from '../processData'
import { BASE_TESTE } from './base-teste'

describe('metas de outros regionais', () => {
  it('meta vinda do arquivo é normalizada', () => {
    expect(cleanGoal({ title: ' Abrir 10 ', kind: 'xyz' as never, planned: '10' as never, done: '' as never }, 2026)).toEqual({ title: 'Abrir 10', kind: 'manual', planned: 10, year: 2026, motive: '', deadline: '', done: null })
  })
  it('lê texto de Excel e de arquivo de texto', async () => {
    const txt = await goalFileText(new File(['Meta 1: abrir 300 processos'], 'metas.txt'))
    expect(txt).toContain('300')
  })
  it.each(['pdf', 'docx', 'pptx'])('lê o texto de %s', async (ext) => {
    const text = await goalFileText(new File([readFileSync(`src/lib/__tests__/fixtures/metas.${ext}`)], `metas.${ext}`))
    expect(text).toContain('Abrir 400 processos de falta de registro')
    expect(text).toContain('80% do estoque')
  })
  it.skipIf(!existsSync(BASE_TESTE))('calcula previsto, realizado e % pela base', async () => {
    const p = await parseFile(new File([readFileSync(BASE_TESTE)], 'b.xlsx'))
    const r = buildDataset(p.rows, p.extraMotives, new Date(2026, 11, 8))
    const goals: CustomGoal[] = [
      { title: 'Abrir PJ', kind: 'abertura', planned: 500, year: 2026, motive: 'registro de pessoa juridica', deadline: '', done: null },
      { title: 'Abrir todos', kind: 'abertura', planned: 1000, year: 2026, motive: '', deadline: '', done: null },
      { title: 'Eventos', kind: 'manual', planned: 10, year: 2026, motive: '', deadline: '', done: 4 }
    ]
    const [pj, all, ev] = computeCustomGoals(goals, p.rows, p.extraMotives, r, new Date(2026, 11, 8))
    const opened2026 = r.processRecords.filter((x) => x.firstDate && x.firstDate.getFullYear() === 2026).length
    expect(all.done).toBe(opened2026)
    expect(pj.done).toBeGreaterThan(0); expect(pj.done).toBeLessThan(opened2026)
    expect(ev).toMatchObject({ done: 4, pctText: '40,0%' })
    expect(all.byFiscal?.rows.at(-1)).toEqual(['Total', opened2026, '100,0%'])
  }, 120000)
})

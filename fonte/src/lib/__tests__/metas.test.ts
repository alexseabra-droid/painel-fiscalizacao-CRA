import { existsSync, readFileSync } from 'node:fs'
import JSZip from 'jszip'
import { beforeAll, describe, expect, it } from 'vitest'
import { barChartSvg, lineChartSvg, svgToPng } from '../chartImages'
import { TARGET_PERCENT } from '../config'
import { buildGoalsDeck } from '../goalsDeck'
import { buildGoalsData, goalsYears } from '../goalsReport'
import { computeMeta, computeStockMeta } from '../meta'
import { buildDataset, parseFile, ProcessingResult, ProcessRecord } from '../processData'

const hoje = new Date(2026, 11, 6, 23, 59)
const slidesOf = async (buf: ArrayBuffer) => { const zip = await JSZip.loadAsync(buf); return { zip, slides: Object.keys(zip.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f)) } }
const rec = (number: string, fiscal: string, closed: boolean, finalDate: Date | null, firstDate: Date | null = new Date(2026, 0, 10)): ProcessRecord => ({ number, year: Number(number.slice(-4)), fiscal, closed, firstDate, finalDate })
const fake = (records: ProcessRecord[]) => ({ processRecords: records, generatedAt: hoje }) as unknown as ProcessingResult

// Meta dos fiscais (09/12/2026): 70% dos abertos em 2026. ALEX (Projeto IA, sem meta): 4 dele + 1 do EBER aberto em janeiro;
// EBER: 4 abertos em março (2 finalizados: abr e nov). Os de 2025 só entram na evolução de 2025.
const mar = new Date(2026, 2, 1)
const records = [
  rec('1/2026', 'ALEXANDRE X', true, new Date(2026, 9, 5)), rec('2/2026', 'ALEXANDRE X', false, null), rec('3/2026', 'ALEXANDRE X', false, null),
  rec('4/2026', 'ALEXANDRE X', false, null, new Date(2026, 9, 15)),
  rec('10/2026', 'EBER Y', true, new Date(2026, 2, 3), new Date(2026, 0, 15)),
  rec('11/2026', 'EBER Y', true, new Date(2026, 3, 2), mar), rec('12/2026', 'EBER Y', true, new Date(2026, 10, 3), mar),
  rec('13/2026', 'EBER Y', false, null, mar), rec('14/2026', 'EBER Y', false, null, mar),
  rec('5/2025', 'EBER Y', true, new Date(2026, 7, 1), new Date(2025, 3, 1)), rec('6/2025', 'EBER Y', true, new Date(2026, 10, 2), new Date(2025, 3, 1)),
  rec('7/2025', 'EBER Y', true, new Date(2026, 10, 3), new Date(2025, 3, 1)), rec('8/2025', 'EBER Y', false, null, new Date(2025, 3, 1))
]

describe('meta de 2026: 70% dos processos abertos em 2026', () => {
  it('base = abertos no ano; janeiro vai para a linha do Projeto IA; evolução de janeiro em diante', () => {
    const m = computeMeta(fake(records), hoje)!
    expect(m.months).toHaveLength(12); expect(m.months[0]).toBe('2026-01')
    const alex = m.rows.find((r) => r.fiscal.startsWith('ALEX'))!, eber = m.rows.find((r) => r.fiscal.startsWith('EBER'))!
    expect(alex).toMatchObject({ base: 5, finalized: 2, applies: false })
    expect(eber).toMatchObject({ base: 4, finalized: 2, applies: true, target: 3, missing: 1, reached: false })
    expect(eber.months.map((x) => x.finalized)).toEqual([0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0])
    expect(m.total).toMatchObject({ base: 4, finalized: 2 }) // só fiscais com meta (sem IA)
  })
  it('modo da meta (2026): geral = sem IA; Alexandre à parte; auditoria passa', () => {
    const d = buildGoalsData(fake(records), 2026, hoje)
    expect(d.goal).toBe(true); expect(d.months).toHaveLength(12)
    expect(d.geral).toMatchObject({ total: 9, finalizedNow: 4 })
    expect(d.highlighted).toMatchObject({ total: 5, finalizedNow: 2 })
    expect(d.others.map((o) => o.name)).toEqual(['EBER Y']); expect(d.othersGroup).toMatchObject({ total: 4, finalizedNow: 2 })
    expect(d.checks.filter((c) => !c.ok)).toEqual([])
  })
  it('anos anteriores: a meta não se aplica; evolução dos processos numerados no ano, de janeiro a dezembro', () => {
    const d = buildGoalsData(fake(records), 2025, hoje)
    expect(d.goal).toBe(false); expect(d.months).toHaveLength(12); expect(d.geral.total).toBe(4); expect(d.highlighted).toBeNull()
    expect(d.checks.filter((c) => !c.ok)).toEqual([])
  })
  it('anos disponíveis', () => { expect(goalsYears(fake(records))).toEqual([2026, 2025]) })
})

describe('apresentação de metas (PPTX)', () => {
  it('com o fiscal do Projeto IA: 6 slides (com o Obrigado); sem ele: 4', async () => {
    expect((await slidesOf(await buildGoalsDeck(buildGoalsData(fake(records), 2026, hoje)))).slides).toHaveLength(7)
    expect((await slidesOf(await buildGoalsDeck(buildGoalsData(fake(records.filter((r) => !r.fiscal.startsWith('ALEX'))), 2026, hoje)))).slides).toHaveLength(5)
  }, 60000)
  it('2026: textos da meta sobre os abertos no ano; Alexandre e Projeto IA sem meta', async () => {
    const { zip, slides } = await slidesOf(await buildGoalsDeck(buildGoalsData(fake(records), 2026, hoje)))
    const texts = await Promise.all(slides.map((f) => zip.file(f)!.async('string')))
    const all = texts.join('\n')
    expect(texts[0]).toContain('Abertos sem IA em 2026'); expect(all).not.toContain('30/09'); expect(all).toContain('Sem meta'); expect(all).toContain('Não se aplica (Projeto IA)')
  }, 60000)
  it('anos anteriores: nenhum slide fala em meta atingida/faltam; avisa que não se aplica', async () => {
    const { zip, slides } = await slidesOf(await buildGoalsDeck(buildGoalsData(fake(records), 2025, hoje)))
    const all = (await Promise.all(slides.map((f) => zip.file(f)!.async('string')))).join('\n')
    expect(all).toContain('não se aplica a este ano'); expect(all).not.toContain('Meta atingida'); expect(all).not.toMatch(/Faltam \d/)
  }, 60000)
  it('o PPTX leva imagens dos gráficos e não usa traço/ordem inválidos', async () => {
    const { zip } = await slidesOf(await buildGoalsDeck(buildGoalsData(fake(records), 2026, hoje)))
    expect(Object.keys(zip.files).filter((n) => /^ppt\/media\/.*\.png$/.test(n)).length).toBeGreaterThanOrEqual(6)
    expect(Object.values(zip.files).filter((f) => f.dir)).toHaveLength(0)
  }, 60000)
  it('SVG dos gráficos e conversão para PNG', async () => {
    const svg = lineChartSvg({ labels: ['out/26', 'nov/26'], series: [{ name: 'Geral', color: '13315C', values: [10, 40] }], meta: { name: 'Meta 70%', value: 70, color: 'D1495B' }, height: 600 })
    for (const t of ['out/26', 'Geral', 'Meta 70%', 'stroke-dasharray']) expect(svg).toContain(t)
    expect(lineChartSvg({ labels: ['a'], series: [{ name: 'X', color: '13315C', values: [1] }], meta: null, height: 500 })).not.toContain('stroke-dasharray')
    expect(barChartSvg({ labels: ['out/26'], values: [7], color: '1B998B', title: 'Finalizados no mês', height: 500 })).toContain('Finalizados no mês')
    expect(await svgToPng(svg, 1200, 600)).toMatch(/^image\/png;base64,iVBORw0KGgo/)
  })
})

const arquivo = 'bases-referencia/Acompanhamento_10.xlsx'
describe.skipIf(!existsSync(arquivo))('base completa — estoque de 30/09/2026 da meta 4 do setor (conferido com recontagem independente na planilha)', () => {
  let r: ProcessingResult
  beforeAll(async () => { const p = await parseFile(new File([readFileSync(arquivo)], 'a.xlsx')); r = buildDataset(p.rows, p.extraMotives, hoje) }, 120000)
  it('estoque, finalizados desde 01/10 e 70% por fiscal', () => {
    const m = computeStockMeta(r, hoje)!
    const row = (nome: string) => m.rows.find((x) => x.fiscal.startsWith(nome))!
    expect([row('EBER'), row('LUIS'), row('VANESSA'), row('ALEXANDRE')].map((x) => [x.base, x.finalized])).toEqual([[169, 74], [294, 105], [311, 108], [449, 166]])
    expect(m.total).toMatchObject({ base: 774, finalized: 287, target: Math.ceil(TARGET_PERCENT * 774) })
    expect(m.total.months.map((x) => x.finalized)).toEqual([113, 172, 2])
    expect(row('ALEXANDRE').applies).toBe(false)
  })
  it('o estoque de 30/09 bate com o estoque inicial de outubro do sistema', () => {
    const inicial = r.monthlyStock.filter((s) => s.month === '2026-10').reduce((a, s) => a + s.initial, 0)
    expect(computeStockMeta(r, hoje)!.rows.reduce((a, x) => a + x.base, 0)).toBe(inicial)
  })
  it('gera o PPTX de 2026 (6 slides) e o de 2025 (sem meta)', async () => {
    const d26 = buildGoalsData(r, 2026, hoje), d25 = buildGoalsData(r, 2025, hoje)
    expect(d26.checks.filter((c) => !c.ok)).toEqual([]); expect(d25.checks.filter((c) => !c.ok)).toEqual([])
    expect((await slidesOf(await buildGoalsDeck(d26))).slides).toHaveLength(7)
    expect((await slidesOf(await buildGoalsDeck(d25))).slides).toHaveLength(7)
  }, 120000)
})

const outras = ['bases-referencia/Acompanhamento_novo.xlsx', 'bases-referencia/Acompanhamento_t3.xlsx']
describe.skipIf(!existsSync(arquivo) || outras.some((f) => !existsSync(f)))('estoque de 30/09 não muda entre exportações (recontagem independente em Python: velho 774, novo 777, t3 781, com os Ofícios que voltaram de fase final; a data real da Notificação de Débito vale)', () => {
  it('três exportações da mesma base diferem pouco: andamentos novos mudam a data real da Notificação', async () => {
    const out: { base: number; fin: number }[] = []
    for (const f of [arquivo, ...outras]) { const p = await parseFile(new File([readFileSync(f)], 'a.xlsx')); const m = computeStockMeta(buildDataset(p.rows, p.extraMotives, hoje), hoje)!; out.push({ base: m.total.base, fin: m.total.finalized }) }
    expect(out.map((x) => x.base)).toEqual([774, 777, 781])
    expect(out.map((x) => x.fin)).toEqual([287, 290, 290])
  }, 300000)
})

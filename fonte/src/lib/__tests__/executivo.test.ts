import { existsSync, readFileSync } from 'node:fs'
import JSZip from 'jszip'
import { beforeAll, describe, expect, it } from 'vitest'
import { availableYears, buildExecutiveData, ExecutiveData, hasCityColumn, motiveGroup, parseCity, percentages } from '../executiveReport'
import { buildExecutiveDeck } from '../executiveDeck'
import { parseFile, RawRow } from '../processData'

describe('regras do relatório executivo', () => {
  it('município: remove UF, ignora vazio, não informado e outras UF', () => {
    expect(parseCity('BA - Salvador')).toBe('Salvador')
    expect(parseCity('BA - SALVADOR - BA')).toBe('SALVADOR')
    expect(parseCity('-- - Não Informado')).toBeNull()
    expect(parseCity('SP - São Paulo')).toBeNull()
    expect(parseCity('')).toBeNull()
    expect(parseCity(undefined)).toBeNull()
  })
  it('grupos de motivo', () => {
    expect(motiveGroup('FALTA DE REGISTRO DE PESSOA JURÍDICA')).toBe('PJ')
    expect(motiveGroup('FALTA DE ADMINISTRADOR RESPONSÁVEL TÉCNICO')).toBe('RT')
    expect(motiveGroup('FALTA RESP TECNICO')).toBe('RT')
    expect(motiveGroup('FISCALIZAÇÃO DO RT')).toBe('RT')
    expect(motiveGroup('FALTA DE REGISTRO DE PESSOA FÍSICA')).toBe('PF')
    expect(motiveGroup('LEIGO/EXERCÍCIO ILEGAL DA PROFISSÃO')).toBe('PF')
    expect(motiveGroup('INADIMPLÊNCIA')).toBe('INAD')
    expect(motiveGroup('Não informado')).toBe('OUT')
  })
  it('percentuais somam exatamente 100,0', () => {
    for (const v of [[1, 1, 1], [283, 100, 97, 826], [5, 5, 5, 5, 5, 5, 5]]) expect(Math.round(percentages(v, v.reduce((a, b) => a + b, 0)).reduce((a, b) => a + b, 0) * 10)).toBe(1000)
  })
  it('base sem Cidade não habilita o relatório', () => {
    const row = { numeroProcesso: '1/2026', andamento: 'FISC - INTIMAÇÃO' } as RawRow
    expect(hasCityColumn([row])).toBe(false)
    expect(availableYears([row, { ...row, numeroProcesso: '2/2025' }])).toEqual([2026, 2025])
  })
})

const arquivo = 'bases-referencia/Acompanhamento_10.xlsx'
describe.skipIf(!existsSync(arquivo))('base completa (Acompanhamento 10) — exercício 2026', () => {
  let rows: RawRow[]; let d: ExecutiveData
  beforeAll(async () => { rows = (await parseFile(new File([readFileSync(arquivo)], 'a.xlsx'))).rows; d = buildExecutiveData(rows, 2026) }, 60000)

  it('lê as colunas novas sem alterar as demais', () => {
    expect(hasCityColumn(rows)).toBe(true)
    expect(availableYears(rows)).toEqual([2026, 2025, 2024, 2023, 2022, 2021])
  })
  it('totais do exercício', () => {
    expect(d).toMatchObject({ total: 1306, municipios: 169, semMunicipio: 45, top20: 962, outros: 344, salvador: 283, rms: 470 })
    expect(d.tipologia.estado).toEqual([876, 224, 125, 77, 4])
    expect(d.semMotivo).toEqual({ total: 10, inferidos: 9, semSinal: 1 })
    expect(d.motivos.total).toBe(1306)
    expect(d.motivos.rows.reduce((a, r) => a + r.total, 0)).toBe(1306)
    expect(d.motivos.rows[0].motive).toBe('FALTA DE REGISTRO DE PESSOA JURÍDICA')
    // PF por CPF (124) difere do grupo de motivo "Registro PF" (125): critérios diferentes.
    expect(d.motivos.rows.reduce((a, r) => a + r.pf, 0)).toBe(124)
    expect(d.tram.estado).toEqual([1306, 1156, 995, 85, 760, 636, 653])
    expect(d.pj.estado[0]).toBe(876)
    expect(d.top.slice(0, 3)).toEqual([['Salvador', 283], ['Feira de Santana', 100], ['Lauro de Freitas', 97]])
  })
  it('auditoria: todas as conferências passam', () => {
    expect(d.checks.length).toBeGreaterThanOrEqual(14)
    expect(d.checks.filter((c) => !c.ok)).toEqual([])
  })
  it('gera PPTX (9 slides com Inadimplência PJ no ano, incluindo o Obrigado)', async () => {
    const zip = await JSZip.loadAsync(await buildExecutiveDeck(d))
    expect(Object.keys(zip.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f))).toHaveLength(d.inad.estado[0] > 0 ? 10 : 9) // + lâmina da equipe (11/12/2026)
    expect(Object.values(zip.files).filter((f) => f.dir)).toHaveLength(0)
    expect(zip.file('[Content_Types].xml')).not.toBeNull()
    const first = await zip.file('ppt/slides/slide1.xml')!.async('string')
    expect(first).toContain('EXERCÍCIO 2026'); expect(first).toContain('1.306')
  }, 60000)
})

describe('slide de Inadimplência PJ é condicional', () => {
  const mk = (num: string, motivo: string, andamento = 'FISC - INTIMAÇÃO'): RawRow => ({ numeroProcesso: num, nomeFiscal: 'F', nomeFiscalizado: 'X', numeroCNPJ: '37.115.490/0001-81', andamento, dataAndamento: null, motivoFiscalizacao: motivo, cidade: 'BA - Salvador', sourceFile: 't', sourceSheet: 's', sourceRow: 1 })
  it('sem inadimplência no ano: 8 slides', async () => {
    const d = buildExecutiveData([mk('1/2026', 'FALTA DE REGISTRO DE PESSOA JURÍDICA')], 2026)
    expect(d.inad.estado[0]).toBe(0)
    const zip = await JSZip.loadAsync(await buildExecutiveDeck(d))
    expect(Object.keys(zip.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f))).toHaveLength(9)
  })
  it('com inadimplência: 9 slides e o slide aparece', async () => {
    const d = buildExecutiveData([mk('1/2026', 'FALTA DE REGISTRO DE PESSOA JURÍDICA'), mk('2/2026', 'INADIMPLÊNCIA')], 2026)
    expect(d.inad.estado[0]).toBe(1)
    const zip = await JSZip.loadAsync(await buildExecutiveDeck(d))
    const slides = Object.keys(zip.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f))
    expect(slides).toHaveLength(10)
    const texts = await Promise.all(slides.map((f) => zip.file(f)!.async('string')))
    expect(texts.some((t) => t.includes('Inadimplência PJ'))).toBe(true)
  })
  it('motivo ausente: infere pelo ofício de falta de registro (PJ) e pelo Auto de Infração', () => {
    const d = buildExecutiveData([mk('1/2026', 'Não informado', 'FISC - OFÍCIO FALTA DE REGISTRO NO SEI'), mk('2/2026', 'Não informado', 'FISC - AI - FALTA DE RESPONSÁVEL TÉCNICO'), mk('3/2026', 'Não informado')], 2026)
    expect(d.tipologia.estado).toEqual([1, 1, 0, 0, 1])
    expect(d.semMotivo).toEqual({ total: 3, inferidos: 2, semSinal: 1 })
  })
})

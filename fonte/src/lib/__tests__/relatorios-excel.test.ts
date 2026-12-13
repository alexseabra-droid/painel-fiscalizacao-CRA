import { existsSync, readFileSync } from 'node:fs'
import * as XLSX from 'xlsx'
import { describe, expect, it } from 'vitest'
import { buildReports } from '../reportBuilder'
import { buildDataset, parseFile, PHASES } from '../processData'

const bases = ['bases-referencia/AcompanhamentodeEtapasdeProcessos(58).xlsx', 'bases-referencia/Acompanhamento_10.xlsx']

describe('gerador de relatórios (XLSX/PDF/ZIP) — o que roda ao clicar em Processar', () => {
  it.each(bases.filter(existsSync))('gera todos os arquivos sem erro: %s', async (arquivo) => {
    const p = await parseFile(new File([readFileSync(arquivo)], 'b.xlsx'))
    const r = buildDataset(p.rows, p.extraMotives, new Date(2026, 11, 4))
    const files = await buildReports(r)
    expect(files.some((f) => f.kind === 'zip')).toBe(true)
    expect(files.some((f) => f.kind === 'consolidated')).toBe(true)
    expect(files.filter((f) => f.kind === 'individual')).toHaveLength(r.reports.length)
    // cada relatório individual tem uma aba por fase, com nomes únicos e válidos para o Excel
    const individual = files.find((f) => f.kind === 'individual')!
    const wb = XLSX.read(new Uint8Array(await individual.blob.arrayBuffer()), { type: 'array' })
    const phaseSheets = wb.SheetNames.filter((n) => /^\d\d /.test(n) || /^04[abcd] /.test(n))
    expect(phaseSheets.length).toBe(PHASES.length)
    expect(new Set(wb.SheetNames).size).toBe(wb.SheetNames.length)
    expect(wb.SheetNames.every((n) => n.length <= 31)).toBe(true)
    expect(wb.SheetNames).toContain('11 Enviado CI Financeiro')
  }, 180000)
})

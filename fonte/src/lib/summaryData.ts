import { cobrancaLastYears, cobrancaYear, loadCobranca, type Cobranca } from './cobranca'
import { IA_NAME, META_RULES, META_YEAR, REGIONAL, TARGET_PERCENT } from './config'
import { computeStatusDashboardRows, computeStatusMetrics } from './dashboards'
import { buildExecutiveData, hasCityColumn, MOTIVE_GROUPS } from './executiveReport'
import { computeMeta, computeSectorMeta4 } from './meta'
import { computeMultas, GROUP_LABEL } from './multas'
import { generatedPaidInYear, isMulta, payers, sampleYears } from './multasPagas'
import type { ProcessingResult, RawRow } from './processData'
import { computeInad, summarizeInad, type Payment } from './recebimentos'
import { computeSectorGoals } from './sectorGoals'

const round = (v: number) => Math.round(v * 100) / 100

/** Valor de multas pagas no ano até a data de corte (aaaa-mm-dd, inclusive). */
function paidUntil(payments: Payment[], year: number, mmdd: string) {
  let value = 0, count = 0
  for (const p of payments) if (isMulta(p) && p.date.startsWith(String(year)) && p.date.slice(5) <= mmdd) { value += p.valor; count++ }
  return { value: round(value), count }
}

/** Títulos das metas do setor sem a parte de prazo/detalhe, para caber em uma linha. */
export const shortGoal = (t: string) => t.replace(/^\d+\s*-\s*/, '').replace(/\.\s*Meta (de|até).*$/i, '').replace(/\s*\(sem os processos do Projeto IA\)/i, ' (sem Projeto IA)').replace(/\s*,?\s*até \d{2}\/\d{2}\/\d{4}$/i, '').trim()

export type SummaryData = ReturnType<typeof summaryData>

/** Números da apresentação resumida: os mesmos das telas e das apresentações completas. Só entra o que existe nas bases. */
export function summaryData(result: ProcessingResult, rows: RawRow[], extras: Record<string, string[]>, payments: Payment[], cobItems?: Cobranca[]) {
  const asOf = result.generatedAt || new Date(), year = asOf.getFullYear()
  const st = computeStatusMetrics(result)
  // Período pesquisado: do ano do andamento mais antigo da base ao ano da posição.
  let since = year; for (const r of rows) { const y = r.dataAndamento?.getFullYear(); if (y && y > 1990 && y < since) since = y }
  const iaRow = computeStatusDashboardRows(result).find((r) => r.tone === 'ai')
  const ia = iaRow && iaRow.total > 0 ? { name: IA_NAME, total: iaRow.total, active: iaRow.active, finalized: iaRow.finalized } : null

  const m = META_RULES ? computeMeta(result) : null
  const meta = m && m.total.base > 0 ? {
    pct: TARGET_PERCENT, base: m.total.base, target: m.total.target, finalized: m.total.finalized, missing: m.total.missing, reached: m.total.reached, oficio: m.total.oficioPending, projected: m.total.projected, projectedReaches: m.total.projectedReaches,
    rows: m.rows.filter((r) => r.applies).map((r) => ({ fiscal: r.fiscal, base: r.base, target: r.target, finalized: r.finalized, missing: r.missing, reached: r.reached }))
  } : null

  // Meta 4 do setor (70% dos processos abertos no ano até 30/09, só fiscais): destaque da capa e dos principais resultados (pedido de 10/12/2026).
  const m4 = META_RULES ? computeSectorMeta4(result) : null
  const meta4 = m4 && m4.total.base > 0 ? { year: META_YEAR, base: m4.total.base, target: m4.total.target, finalized: m4.total.finalized, missing: m4.total.missing, reached: m4.total.reached } : null

  const goals = computeSectorGoals(rows, extras, result).filter((g) => g.pctText && g.planned !== undefined).map((g) => {
    const pct = parseFloat((g.pctText || '0').replace(',', '.'))
    return { id: g.id, title: shortGoal(g.title), planned: g.planned ?? 0, done: g.done ?? 0, pctText: g.pctText || '', reached: pct >= 100 }
  })

  let exec: null | { year: number; total: number; municipios: number; rmsPct: number; salvador: number; rms: number; top: [string, number][]; motivos: { motive: string; total: number }[]; motTotal: number } = null
  if (hasCityColumn(rows)) {
    const D = buildExecutiveData(rows, year, extras)
    if (D.total > 0) exec = { year, total: D.total, municipios: D.municipios, rmsPct: D.total ? D.rms / D.total : 0, salvador: D.salvador, rms: D.rms, top: D.top.slice(0, 5), motivos: D.motivos.rows.slice(0, 4).map((r) => ({ motive: r.motive, total: r.total })), motTotal: D.motivos.total }
  }

  let inad: null | { year: number; inspected: number; paid: number; value: number } = null
  let pagas: null | { year: number; value: number; payments: number; payers: number; empresas: number; pessoas: number; cut: string; prevYear: number | null; prevSame: number | null; generated: number; paidGen: number; incomplete: number; byYear: { year: number; value: number }[] } = null
  if (payments.length) {
    const t = summarizeInad(computeInad(rows, extras, payments).records.filter((r) => r.opened?.getFullYear() === META_YEAR)).totals
    if (t.inspected) inad = { year: META_YEAR, inspected: t.inspected, paid: t.paid, value: t.value }
    const records = computeMultas(rows, extras).records
    const years = sampleYears(payments, records)
    const y = years.includes(year) ? year : years[0]
    if (y) {
      const inYear = payments.filter((p) => isMulta(p) && p.date.startsWith(String(y)))
      const cut = inYear.reduce((a, p) => (p.date > a ? p.date : a), `${y}-01-01`)
      const who = payers(payments, y)
      const g = generatedPaidInYear(records, payments, y, (k) => GROUP_LABEL[k as keyof typeof GROUP_LABEL] || k, [...MOTIVE_GROUPS]).total
      const prevYear = years.includes(y - 1) ? y - 1 : null
      pagas = { year: y, value: round(inYear.reduce((a, p) => a + p.valor, 0)), payments: inYear.length, payers: who.total, empresas: who.empresas, pessoas: who.pessoas, cut,
        prevYear, prevSame: prevYear ? paidUntil(payments, prevYear, cut.slice(5)).value : null, generated: g.generated, paidGen: g.paid, incomplete: g.incomplete,
        byYear: [...years].sort((a, b) => a - b).map((yy) => ({ year: yy, value: round(payments.filter((p) => isMulta(p) && p.date.startsWith(String(yy))).reduce((a, p) => a + p.valor, 0)) })) }
    }
  }
  // Encaminhado para cobrança no ano (CIs ao Financeiro informadas na aba Multas pagas; não depende do relatório de recebimentos)
  const cobAll = cobItems ?? loadCobranca(), cb = cobrancaYear(cobAll, year)
  const cobranca = cb.list.length ? { year, total: cb.total, sent: cb.sent, removed: cb.removed, count: cb.count, anos: cobrancaLastYears(cobAll, year) } : null
  return { regional: REGIONAL.sigla, nome: REGIONAL.nome, asOf, year, since, carteira: { total: st.total, active: st.active, finalized: st.finalized }, ia, meta, meta4, goals, exec, inad, pagas, cobranca }
}

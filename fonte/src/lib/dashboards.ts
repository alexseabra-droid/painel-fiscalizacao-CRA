import { HIGHLIGHT_FISCAL_NAME, IA_NAME, IA_START_YEAR, MONTHLY_DASHBOARD_MONTHS, MONTHLY_GROUP_NAMES, TARGET_PERCENT } from './config'
import { processYear } from './format'
import { FINAL_PHASES, FiscalReport, ProcessingResult, ProcessRow } from './processData'

const lower = (value: string) => value.toLocaleLowerCase('pt-BR')
const isFinal = (row: ProcessRow) => FINAL_PHASES.includes(row.currentPhase)
const inMonthlyGroup = (fiscal: string) => (MONTHLY_GROUP_NAMES.length ? MONTHLY_GROUP_NAMES.some((name) => lower(fiscal).includes(name)) : !lower(fiscal).includes(HIGHLIGHT_FISCAL_NAME))

export function computeGlobalMetrics(result: ProcessingResult | null) {
  if (!result) return { total: 0, completed: 0, missing: 0, overdue: 0 }
  const total = result.reports.reduce((sum, report) => sum + report.metrics.total, 0)
  const completedCount = result.reports.reduce((sum, report) => sum + report.metrics.archived + report.metrics.debtNotice + report.metrics.appeal, 0)
  const completed = total ? completedCount / total : 0
  return { total, completed, missing: Math.max(0, TARGET_PERCENT - completed), overdue: result.allProcesses.filter((row) => row.overdue).length }
}

export function computeStatusMetrics(result: ProcessingResult | null) {
  const all = result?.allProcesses || []
  const archived = result?.reports.reduce((sum, report) => sum + report.metrics.archived, 0) || 0
  const finalized = all.filter(isFinal).length + archived
  const total = all.length + archived
  return { active: total - finalized, finalized, total }
}

type Slice = { processes: ProcessRow[]; archived: number }

function summarize(slices: Slice[]) {
  const active = slices.reduce((sum, slice) => sum + slice.processes.filter((row) => !isFinal(row)).length, 0)
  const finalized = slices.reduce((sum, slice) => sum + slice.processes.filter(isFinal).length + slice.archived, 0)
  const total = active + finalized
  const completedPercent = total ? finalized / total : 0
  const missingPercent = Math.max(0, TARGET_PERCENT - completedPercent)
  return { active, finalized, total, completedPercent, missingPercent }
}

const toSlice = (report: FiscalReport): Slice => ({ processes: report.processes, archived: report.metrics.archived })

/**
 * Recortes do dashboard de status.
 * Atenção: "4a–4d" são fases de Auto de Infração (AI), não de "IA". Os rótulos abaixo
 * foram preservados exatamente como no sistema original.
 */
export function computeStatusDashboardRows(result: ProcessingResult | null) {
  if (!result) return []
  const isHighlighted = (fiscal: string) => lower(fiscal).includes(HIGHLIGHT_FISCAL_NAME)
  // Criado pela IA: com a coluna Assunto, processo com "PROJETO IA" no assunto; sem ela, processo do fiscal do Projeto IA
  // com número a partir de IA_START_YEAR (/2025 em diante).
  const subjectIA = result.iaSubjectNumbers ? new Set(result.iaSubjectNumbers) : null
  const isIANumber = (number: string, fiscal: string, year: number) => (subjectIA ? subjectIA.has(number) : isHighlighted(fiscal) && year >= IA_START_YEAR)
  const rowYear = (row: ProcessRow) => Number(processYear(row)) || 0
  /** Fatia com os processos que passam no filtro; arquivados (fora da lista de processos) vêm dos registros por processo. */
  const slice = (keep: (number: string, fiscal: string, year: number) => boolean): Slice => {
    const processes = result.allProcesses.filter((row) => keep(row.processNumber, row.fiscal, rowYear(row)))
    const records = result.processRecords.filter((r) => keep(r.number, r.fiscal, r.year)).length
    return { processes, archived: Math.max(0, records - processes.length) }
  }
  const all = summarize(result.reports.map(toSlice))
  const ia = summarize([slice(isIANumber)])
  return [
    { label: `Com ${IA_NAME}`, detail: 'Todos', ...all, tone: 'all' },
    { label: `Sem ${IA_NAME}`, detail: 'Fiscais', ...summarize(result.reports.filter((report) => !isHighlighted(report.fiscal)).map(toSlice)), tone: 'without' },
    { label: 'Sem a IA', detail: 'Todos, exceto os criados pela IA', ...summarize([{ processes: [], archived: 0 }]), active: all.active - ia.active, finalized: all.finalized - ia.finalized, total: all.total - ia.total, completedPercent: all.total - ia.total ? (all.finalized - ia.finalized) / (all.total - ia.total) : 0, missingPercent: 0, tone: 'without-ai' },
    { label: `${IA_NAME} — criados pela IA`, detail: subjectIA ? 'Assunto "PROJETO IA"' : `Projeto IA, a partir de ${IA_START_YEAR}`, ...ia, tone: 'ai' },
    { label: subjectIA ? `${IA_NAME} — não IA` : `${IA_NAME} — antes da IA`, detail: subjectIA ? `${IA_NAME}, sem "PROJETO IA" no assunto` : `${IA_NAME}, até ${IA_START_YEAR - 1}`, ...summarize([slice((n, f, y) => isHighlighted(f) && !isIANumber(n, f, y))]), tone: 'non-ai' }
  ]
}

export type MonthlyFinalizedRow = { month: string; debtNotice: number; appeal: number; archived: number; total: number }

export function computeMonthlyFinalized(result: ProcessingResult | null, year: number): MonthlyFinalizedRow[] {
  if (!result) return []
  const totals = new Map<string, MonthlyFinalizedRow>()
  result.monthlyFinalized.filter((row) => inMonthlyGroup(row.fiscal)).forEach(({ month, debtNotice, appeal, archived, total }) => {
    const current = totals.get(month) || { month, debtNotice: 0, appeal: 0, archived: 0, total: 0 }
    current.debtNotice += debtNotice; current.appeal += appeal; current.archived += archived; current.total += total
    totals.set(month, current)
  })
  const rows = [...totals.values()]
  for (const monthNumber of MONTHLY_DASHBOARD_MONTHS) {
    const month = `${year}-${String(monthNumber).padStart(2, '0')}`
    if (!totals.has(month)) rows.push({ month, debtNotice: 0, appeal: 0, archived: 0, total: 0 })
  }
  return rows.sort((a, b) => a.month.localeCompare(b.month))
}

export type MonthlyStockRow = { month: string; initial: number; entries: number; finalized: number; ending: number }

export function computeMonthlyStock(result: ProcessingResult | null, year: number): MonthlyStockRow[] {
  if (!result) return []
  const selected = result.monthlyStock.filter((row) => inMonthlyGroup(row.fiscal))
  return MONTHLY_DASHBOARD_MONTHS.map((monthNumber) => {
    const month = `${year}-${String(monthNumber).padStart(2, '0')}`
    return selected.filter((row) => row.month === month).reduce(
      (acc, row) => ({ month, initial: acc.initial + row.initial, entries: acc.entries + row.entries, finalized: acc.finalized + row.finalized, ending: acc.ending + row.ending }),
      { month, initial: 0, entries: 0, finalized: 0, ending: 0 })
  })
}

export type MotiveRow = { motive: string; pf: number; pj: number; total: number }

/** Motivos mais frequentes (todos os processos, arquivados inclusive), com divisão PF/PJ. */
export function computeMotives(result: ProcessingResult | null, year?: string) {
  const map = new Map<string, MotiveRow>()
  // todos os processos, arquivados inclusive (mesma lista da aba Processos)
  const processes = [...(result?.allProcesses || []), ...(result?.archivedProcesses || [])].filter((row) => !year || processYear(row) === year)
  for (const row of processes) {
    const item = map.get(row.motive) || { motive: row.motive, pf: 0, pj: 0, total: 0 }
    if (row.personType === 'PF') item.pf += 1
    else if (row.personType === 'PJ') item.pj += 1
    item.total += 1
    map.set(row.motive, item)
  }
  const rows = [...map.values()].sort((a, b) => b.total - a.total || a.motive.localeCompare(b.motive, 'pt-BR'))
  return { rows, unidentified: map.get('Não identificado até o momento')?.total || 0, total: processes.length }
}

export type FiscalGoalMonth = { month: string; finalized: number; cumulative: number; pct: number }
export type FiscalGoalRow = {
  fiscal: string; total: number; target: number; finalized: number; pct: number; missing: number; reached: boolean
  months: FiscalGoalMonth[]; pace: number; monthsToGoal: number | null
}

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`

/** Anos (do mês de finalização) com processos finalizados, do mais recente ao mais antigo. */
export const finalizationYears = (result: ProcessingResult | null) => [...new Set((result?.monthlyFinalizedAll || []).map((row) => Number(row.month.slice(0, 4))))].sort((a, b) => b - a)

export const ALL_FISCALS_LABEL = 'Todos os fiscais'

/**
 * Evolução, mês a mês, dos processos finalizados de cada fiscal em relação à meta (TARGET_PERCENT do total do fiscal).
 * Janela de meses: com `year`, de janeiro a dezembro desse ano (até o mês da data-base, se for o ano corrente);
 * sem `year`, até `maxMonths` meses terminando no mês da data-base.
 * O acumulado parte do que já tinha sido finalizado antes do primeiro mês da janela.
 * Com `includeTotal`, a primeira linha soma todos os fiscais.
 */
export function computeFiscalGoalEvolution(result: ProcessingResult | null, now: Date = new Date(), maxMonths = 12, year: number | null = null, includeTotal = false): FiscalGoalRow[] {
  if (!result) return []
  const end = new Date(now.getFullYear(), now.getMonth(), 1)
  let start: Date, last: Date
  if (year !== null) {
    if (year > end.getFullYear()) return []
    start = new Date(year, 0, 1)
    last = year === end.getFullYear() ? end : new Date(year, 11, 1)
  } else {
    last = end
    start = new Date(end.getFullYear(), end.getMonth() - (maxMonths - 1), 1)
    const earliest = result.monthlyFinalizedAll.map((row) => row.month).sort()[0]
    if (earliest) { const [y, m] = earliest.split('-').map(Number); const first = new Date(y, m - 1, 1); if (first > start) start = first }
  }
  const months: string[] = []
  for (let d = new Date(start); d <= last; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) months.push(monthKey(d))
  if (!months.length) return []

  const build = (fiscal: string, total: number, finalized: number, counts: Map<string, number>): FiscalGoalRow => {
    const target = Math.ceil(TARGET_PERCENT * total)
    let before = 0
    for (const [month, n] of counts) if (month < months[0]) before += n
    let cumulative = before
    const rows = months.map((month) => { const f = counts.get(month) || 0; cumulative += f; return { month, finalized: f, cumulative, pct: cumulative / total } })
    const last3 = rows.slice(-3)
    const pace = last3.length ? last3.reduce((sum, row) => sum + row.finalized, 0) / last3.length : 0
    const missing = Math.max(0, target - finalized)
    return { fiscal, total, target, finalized, pct: finalized / total, missing, reached: finalized >= target, months: rows, pace, monthsToGoal: missing === 0 ? 0 : pace > 0 ? Math.ceil(missing / pace) : null }
  }
  const byFiscal = new Map<string, Map<string, number>>()
  for (const row of result.monthlyFinalizedAll) {
    const m = byFiscal.get(row.fiscal) || new Map<string, number>()
    m.set(row.month, (m.get(row.month) || 0) + row.finalized)
    byFiscal.set(row.fiscal, m)
  }
  const reports = result.reports.filter((report) => report.metrics.total > 0)
  const rows = reports.map((report) => build(report.fiscal, report.metrics.total, report.metrics.archived + report.metrics.debtNotice + report.metrics.appeal, byFiscal.get(report.fiscal) || new Map())).sort((a, b) => a.fiscal.localeCompare(b.fiscal, 'pt-BR'))
  if (!includeTotal || !rows.length) return rows
  const totalCounts = new Map<string, number>()
  for (const m of byFiscal.values()) for (const [month, n] of m) totalCounts.set(month, (totalCounts.get(month) || 0) + n)
  return [build(ALL_FISCALS_LABEL, rows.reduce((a, r) => a + r.total, 0), rows.reduce((a, r) => a + r.finalized, 0), totalCounts), ...rows]
}

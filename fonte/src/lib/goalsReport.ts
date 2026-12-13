import { GOAL_APPLIES_TO_IA, HIGHLIGHT_FISCAL_NAME, META_YEAR, TARGET_PERCENT } from './config'
import { computeMeta, metaSeries, openedInYear, YEAR_START, type MetaRow } from './meta'
import type { ProcessingResult, ProcessRecord } from './processData'

/** Nome exibido para o fiscal em destaque: o nome da pessoa não aparece nos relatórios, só o Projeto IA. */
const IA_LABEL = 'Projeto IA'
export type GoalMonth = { month: string; finalized: number; cumulative: number; pct: number }
export type GoalSeries = {
  name: string; total: number; target: number; finalizedNow: number; pct: number; missing: number; reached: boolean
  months: GoalMonth[]; pace: number; monthsToGoal: number | null
}
export type GoalsData = {
  year: number; asOf: Date; months: string[]
  /** true: ano da meta (70% dos abertos no ano, evolução de janeiro a dezembro); false: ano sem meta (processos numerados no ano, janeiro a dezembro). */
  goal: boolean
  geral: GoalSeries
  /** Fiscais, exceto o fiscal em destaque (Alexandre), um a um. */
  others: GoalSeries[]
  /** Todos os fiscais, exceto o em destaque, somados. */
  othersGroup: GoalSeries
  /** Fiscal em destaque (Alexandre); null se não houver processos dele no ano. */
  highlighted: GoalSeries | null
  checks: { name: string; ok: boolean }[]
}

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`

/** Anos (do número do processo) disponíveis, do mais recente ao mais antigo. */
export const goalsYears = (result: ProcessingResult) => [...new Set(result.processRecords.map((r) => r.year).filter(Boolean))].sort((a, b) => b - a)

function makeSeries(name: string, records: ProcessRecord[], months: string[], year: number, asOf: Date): GoalSeries {
  const total = records.length
  const target = Math.ceil(TARGET_PERCENT * total)
  const finalizedNow = records.filter((r) => r.closed).length
  const counts = new Map<string, number>()
  let before = 0
  for (const r of records) {
    if (!r.closed || !r.finalDate) continue
    const m = monthKey(r.finalDate)
    if (m < months[0]) before += 1
    else counts.set(m, (counts.get(m) || 0) + 1)
  }
  let cumulative = before
  const rows = months.map((month) => { const finalized = counts.get(month) || 0; cumulative += finalized; return { month, finalized, cumulative, pct: total ? cumulative / total : 0 } })
  const last3 = rows.slice(-3)
  const pace = last3.length ? last3.reduce((s, r) => s + r.finalized, 0) / last3.length : 0
  const missing = Math.max(0, target - finalizedNow)
  const current = year === asOf.getFullYear()
  return { name, total, target, finalizedNow, pct: total ? finalizedNow / total : 0, missing, reached: finalizedNow >= target, months: rows, pace,
    monthsToGoal: !current ? null : missing === 0 ? 0 : pace > 0 ? Math.ceil(missing / pace) : null }
}

/**
 * Evolução das metas no exercício `year` (processos com número /AAAA): geral, por fiscal (sem o fiscal em destaque),
 * fiscal em destaque à parte e a comparação "com IA" (fiscal do Projeto IA) × "sem IA" (demais fiscais).
 * Meses: de janeiro do ano até dezembro ou o mês da data-base, o que vier antes.
 */
function buildYearData(result: ProcessingResult, year: number, asOf: Date): GoalsData {
  const records = result.processRecords.filter((r) => r.year === year)
  const lastMonth = year < asOf.getFullYear() ? 12 : year > asOf.getFullYear() ? 0 : asOf.getMonth() + 1
  const months = Array.from({ length: lastMonth }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`)
  const isHighlighted = (fiscal: string) => fiscal.toLocaleLowerCase('pt-BR').includes(HIGHLIGHT_FISCAL_NAME)
  const fiscals = [...new Set(records.map((r) => r.fiscal))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  const rest = records.filter((r) => !isHighlighted(r.fiscal))
  const mine = records.filter((r) => isHighlighted(r.fiscal))
  const geral = makeSeries('Geral', records, months, year, asOf)
  const others = fiscals.filter((f) => !isHighlighted(f)).map((f) => makeSeries(f, records.filter((r) => r.fiscal === f), months, year, asOf))
  const othersGroup = makeSeries('Demais fiscais', rest, months, year, asOf)
  const highlighted = mine.length ? makeSeries(IA_LABEL, mine, months, year, asOf) : null
  const sum = (f: (s: GoalSeries) => number, list: GoalSeries[]) => list.reduce((a, s) => a + f(s), 0)
  const parts = [...others, ...(highlighted ? [highlighted] : [])]
  const checks: { name: string; ok: boolean }[] = []
  const c = (name: string, ok: boolean) => checks.push({ name, ok })
  c('Há processos no exercício escolhido', geral.total > 0 && months.length > 0)
  c('Soma dos fiscais = total geral de processos', sum((s) => s.total, parts) === geral.total)
  c('Soma dos fiscais = total geral de finalizados', sum((s) => s.finalizedNow, parts) === geral.finalizedNow)
  c('Demais fiscais + fiscal em destaque = geral', othersGroup.total + (highlighted?.total || 0) === geral.total && othersGroup.finalizedNow + (highlighted?.finalizedNow || 0) === geral.finalizedNow)
  c('Acumulado nunca diminui e nunca passa do total', [geral, othersGroup, ...parts].every((s) => s.months.every((m, i) => m.cumulative <= s.total && (i === 0 || m.cumulative >= s.months[i - 1].cumulative))))
  c('Finalizados no mês somam o acumulado final', [geral, ...parts].every((s) => !s.months.length || s.months[s.months.length - 1].cumulative >= s.months.reduce((a, m) => a + m.finalized, 0)))
  return { year, asOf, months, goal: false, geral, others, othersGroup, highlighted, checks }
}

const fromMeta = (r: MetaRow): GoalSeries => ({ name: r.fiscal, total: r.base, target: r.target, finalizedNow: r.finalized, pct: r.pct, missing: r.missing, reached: r.reached, months: r.months, pace: r.pace, monthsToGoal: r.monthsToGoal })

/** Meta de 70% dos processos abertos no ano da meta, em cada fiscal; nos demais anos, a evolução sem meta. */
function buildGoalData(result: ProcessingResult, asOf: Date): GoalsData {
  const meta = computeMeta(result, asOf)!
  const geral = fromMeta(metaSeries('Geral', true, openedInYear(result), meta.months, asOf, YEAR_START))
  const withGoal = meta.rows.filter((r) => r.applies).map(fromMeta)
  const highlighted = meta.rows.find((r) => !r.applies) || meta.rows.find((r) => r.fiscal === meta.highlightedFiscal)
  const hl = highlighted ? { ...fromMeta(highlighted), name: IA_LABEL } : null
  const others = GOAL_APPLIES_TO_IA ? meta.rows.map(fromMeta) : withGoal
  const othersGroup = { ...fromMeta(meta.total), name: 'Demais fiscais' }
  const parts = [...others, ...(hl && !GOAL_APPLIES_TO_IA ? [hl] : [])]
  const sum = (f: (s: GoalSeries) => number, list: GoalSeries[]) => list.reduce((a, s) => a + f(s), 0)
  const checks: { name: string; ok: boolean }[] = []
  const c = (name: string, ok: boolean) => checks.push({ name, ok })
  c('Há processos abertos no ano e meses a mostrar', geral.total > 0 && meta.months.length > 0)
  c('Soma dos fiscais = abertos no ano (geral)', sum((s) => s.total, parts) === geral.total)
  c('Soma dos fiscais = finalizados dos abertos no ano', sum((s) => s.finalizedNow, parts) === geral.finalizedNow)
  c('Meta de cada fiscal = 70% dos abertos no ano (arredondada para cima)', [...others, othersGroup].every((s) => s.target === Math.ceil(TARGET_PERCENT * s.total)))
  c('Acumulado nunca diminui e não passa dos abertos', [geral, othersGroup, ...parts].every((s) => s.months.every((m, i) => m.cumulative <= s.total && (i === 0 || m.cumulative >= s.months[i - 1].cumulative))))
  c('Finalizados no mês somam o total finalizado', [geral, ...parts].every((s) => s.months.reduce((a, m) => a + m.finalized, 0) === s.finalizedNow))
  return { year: META_YEAR, asOf, months: meta.months, goal: true, geral, others, othersGroup, highlighted: hl, checks }
}

export function buildGoalsData(result: ProcessingResult, year: number, asOf: Date = result.generatedAt): GoalsData {
  return year === META_YEAR ? buildGoalData(result, asOf) : buildYearData(result, year, asOf)
}

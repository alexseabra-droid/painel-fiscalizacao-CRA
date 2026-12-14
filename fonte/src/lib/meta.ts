import { OFICIO_PROJECTION_DATE, GOAL_APPLIES_TO_IA, HIGHLIGHT_FISCAL_NAME, META_REFERENCE_DATE, META_YEAR, TARGET_PERCENT } from './config'
import { finalBefore, finalizedAfter, finalPhaseAfter, type ProcessingResult, type ProcessRecord } from './processData'

/** Primeiro instante depois de 30/09/2026 (01/10/2026 às 00:00). */
const STOCK_END = new Date(META_REFERENCE_DATE.getFullYear(), META_REFERENCE_DATE.getMonth(), META_REFERENCE_DATE.getDate() + 1)
/** Processo ativo em 30/09/2026: aberto até essa data e ainda não finalizado nela (mesma regra do estoque inicial de outubro). */
/** Estoque de 30/09: aberto até a data e ainda não finalizado (processo hoje em Ofício que já teve fase final antes e voltou conta, ver processData). */
export const inStock = (r: ProcessRecord) => Boolean(r.firstDate && r.firstDate < STOCK_END && !finalBefore(r, STOCK_END))

/** Fim do ano da meta (31/12 às 23:59:59): finalizações depois disso não contam para a meta do ano. */
export const META_END = new Date(META_YEAR, 11, 31, 23, 59, 59, 999)
/** A meta do ano já fechou (data-base depois de 31/12)? */
export const metaClosed = (asOf: Date) => asOf.getTime() > META_END.getTime()
/** Data até a qual as finalizações contam: a data-base, limitada a 31/12 do ano da meta. */
export const metaCutoff = (asOf: Date) => (metaClosed(asOf) ? META_END : asOf)

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`

export type MetaMonth = { month: string; finalized: number; cumulative: number; pct: number }
export type MetaRow = {
  fiscal: string
  /** A meta vale para este fiscal? (não vale para o fiscal do Projeto IA quando GOAL_APPLIES_TO_IA = false) */
  applies: boolean
  /** Base da meta: processos abertos no ano (meta dos fiscais) ou estoque de 30/09 (`computeStockMeta`). */
  base: number
  target: number
  /** Processos da base finalizados desde o início (01/01 na meta dos fiscais; 01/10 no estoque). */
  finalized: number
  pct: number
  missing: number
  reached: boolean
  months: MetaMonth[]
  /** Processos da base hoje em Ofício Recurso ao CFA que tendem a virar Notificação de Débito até 30/12/2026. */
  oficioPending: number
  /** Finalizados + Ofício pendentes: projeção em 30/12/2026. */
  projected: number
  projectedReaches: boolean
  projectedMissing: number
  pace: number
  monthsToGoal: number | null
}
export type MetaData = { months: string[]; rows: MetaRow[]; total: MetaRow; highlightedFiscal: string | null }

export const isHighlightedFiscal = (name: string) => name.toLocaleLowerCase('pt-BR').includes(HIGHLIGHT_FISCAL_NAME)

/** `start`: a partir de quando as finalizações contam (meta dos fiscais: 01/01 do ano; estoque da meta 4 do setor: 01/10). */
export function metaSeries(fiscal: string, applies: boolean, records: ProcessRecord[], months: string[], asOf: Date, start: Date = STOCK_END): MetaRow {
  const base = records.length
  const target = Math.ceil(TARGET_PERCENT * base)
  const dated = records.map((r) => finalizedAfter(r, start)).filter((d): d is Date => Boolean(d && d <= asOf))
  const done = dated
  const counts = new Map<string, number>()
  for (const d of dated) { const m = monthKey(d); counts.set(m, (counts.get(m) || 0) + 1) }
  let cumulative = 0
  const rows = months.map((month) => { const f = counts.get(month) || 0; cumulative += f; return { month, finalized: f, cumulative, pct: base ? cumulative / base : 0 } })
  const last3 = rows.slice(-3)
  const pace = last3.length ? last3.reduce((s, r) => s + r.finalized, 0) / last3.length : 0
  const finalized = done.length
  const missing = Math.max(0, target - finalized)
  const doneSet = new Set(records.filter((r) => { const d = finalizedAfter(r, start); return d && d <= asOf }))
  const oficioPending = records.filter((r) => r.oficioDue && r.oficioDue <= OFICIO_PROJECTION_DATE && !doneSet.has(r)).length
  const projected = finalized + oficioPending
  return { fiscal, applies, base, target, finalized, pct: base ? finalized / base : 0, missing, reached: finalized >= target, months: rows, oficioPending, projected, projectedReaches: projected >= target, projectedMissing: Math.max(0, target - projected), pace, monthsToGoal: missing === 0 ? 0 : pace > 0 ? Math.ceil(missing / pace) : null }
}

/**
 * Estoque de 30/09/2026 e 70% dele, por fiscal, com a evolução de outubro até a data-base (no máximo dezembro).
 * Usado na meta 4 do setor e no fluxo do estoque (Finalizados por mês). Deixou de ser a meta dos fiscais em 09/12/2026.
 * `total` soma os fiscais a que a meta se aplica (sem o Projeto IA).
 */
export function computeStockMeta(result: ProcessingResult | null, baseDate: Date = result?.generatedAt || new Date()): MetaData | null {
  if (!result) return null
  const asOf = metaCutoff(baseDate)
  const stock = result.processRecords.filter(inStock)
  const last = asOf.getFullYear() > META_YEAR ? 12 : asOf.getFullYear() < META_YEAR ? 0 : Math.min(12, asOf.getMonth() + 1)
  const months = Array.from({ length: Math.max(0, last - 9) }, (_, i) => `${META_YEAR}-${String(10 + i).padStart(2, '0')}`)
  const fiscals = [...new Set(stock.map((r) => r.fiscal))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  const rows = fiscals.map((f) => metaSeries(f, GOAL_APPLIES_TO_IA || !isHighlightedFiscal(f), stock.filter((r) => r.fiscal === f), months, asOf))
  const withGoal = rows.filter((r) => r.applies).map((r) => r.fiscal)
  const total = metaSeries('Fiscais com meta' + (GOAL_APPLIES_TO_IA ? '' : ' (sem IA)'), true, stock.filter((r) => withGoal.includes(r.fiscal)), months, asOf)
  return { months, rows, total, highlightedFiscal: fiscals.find(isHighlightedFiscal) || null }
}


/** Tendência desde 01/01 do ano: ritmo diário médio dos finalizados da meta e projeção da data em que a meta fecha. */
export function trendOf(row: MetaRow, baseDate: Date) {
  const asOf = metaCutoff(baseDate)
  const days = Math.max(1, Math.round((new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate()).getTime() - YEAR_START.getTime()) / 86400000) + 1)
  const perDay = row.finalized / days
  const daysToGoal = !row.applies ? null : row.reached ? 0 : perDay > 0 ? Math.ceil(row.missing / perDay) : null
  const goalDate = daysToGoal === null ? null : new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate() + daysToGoal)
  return { days, perDay, perMonth: perDay * 30.4375, daysToGoal, goalDate }
}

export type StockFlowRow = { month: string; initial: number; exits: number; ending: number; debtNotice: number; appeal: number; archived: number }

/** Fluxo só do estoque de 30/09 (fiscais com meta): processos abertos depois de 30/09 não entram. Sem entradas. */
export function computeStockFlow(result: ProcessingResult | null, baseDate: Date = result?.generatedAt || new Date()): StockFlowRow[] {
  if (!result) return []
  const asOf = metaCutoff(baseDate)
  const meta = computeStockMeta(result, asOf)
  if (!meta) return []
  const withGoal = new Set(meta.rows.filter((r) => r.applies).map((r) => r.fiscal))
  const stock = result.processRecords.filter((r) => inStock(r) && withGoal.has(r.fiscal))
  let remaining = stock.length
  return meta.months.map((month) => {
    const row: StockFlowRow = { month, initial: remaining, exits: 0, ending: 0, debtNotice: 0, appeal: 0, archived: 0 }
    for (const r of stock) {
      const d = finalizedAfter(r, STOCK_END)
      if (!d || d > asOf || monthKey(d) !== month) continue
      row.exits += 1
      const ph = finalPhaseAfter(r, STOCK_END)
      if (ph === 'Arquivado') row.archived += 1; else if (ph === 'Notificação de Débito') row.debtNotice += 1; else row.appeal += 1
    }
    row.ending = row.initial - row.exits; remaining = row.ending
    return row
  })
}

/** 01/01 do ano da meta: a partir daí contam os processos abertos e as finalizações da meta dos fiscais. */
export const YEAR_START = new Date(META_YEAR, 0, 1)
/**
 * Meta 4 do setor (pedido do Alexandre, 09/12/2026, seguindo a nova meta dos fiscais): 70% dos processos ABERTOS no ano
 * até 30/09 (1º andamento até essa data), por fiscal, sem Projeto IA; feitos = fase final de 01/01 até a data-base (máx. 31/12).
 */
export const computeSectorMeta4 = (result: ProcessingResult | null, baseDate?: Date) => computeMeta(result, baseDate, STOCK_END)

/**
 * Processos da meta dos fiscais: abertos no ano da meta (número do processo do ano). Os abertos em janeiro ficam só no
 * total geral, na linha do fiscal do Projeto IA (sem meta), fora da meta individual dos demais (pedido do Alexandre, 09/12/2026).
 */
export function openedInYear(result: ProcessingResult, year: number = META_YEAR): ProcessRecord[] {
  const iaName = result.processRecords.map((r) => r.fiscal).find(isHighlightedFiscal)
  const isJanuary = (r: ProcessRecord) => Boolean(r.firstDate && r.firstDate.getFullYear() === year && r.firstDate.getMonth() === 0)
  return result.processRecords.filter((r) => r.year === year)
    .map((r) => (iaName && isJanuary(r) && !isHighlightedFiscal(r.fiscal) ? { ...r, fiscal: iaName } : r))
}

/**
 * Meta dos fiscais (pedido do Alexandre, 09/12/2026, no lugar da meta do estoque de 30/09): 70% dos processos ABERTOS no ano,
 * por fiscal, sem Projeto IA. Feitos = processos desse grupo que chegaram a fase final (Arquivado, Notificação de Débito ou
 * Recurso ao CFA; Ofício vencido conta como Débito) até a data-base, no máximo 31/12. Evolução mês a mês de janeiro em diante.
 * Tendência = os que estão em Ofício Recurso ao CFA e viram Débito até 30/12.
 */
export function computeMeta(result: ProcessingResult | null, baseDate: Date = result?.generatedAt || new Date(), until?: Date): MetaData | null {
  if (!result) return null
  const asOf = metaCutoff(baseDate)
  const opened = openedInYear(result).filter((r) => !until || Boolean(r.firstDate && r.firstDate < until))
  const last = asOf.getFullYear() > META_YEAR ? 12 : asOf.getFullYear() < META_YEAR ? 0 : asOf.getMonth() + 1
  const months = Array.from({ length: last }, (_, i) => `${META_YEAR}-${String(1 + i).padStart(2, '0')}`)
  const fiscals = [...new Set(opened.map((r) => r.fiscal))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  const rows = fiscals.map((f) => metaSeries(f, GOAL_APPLIES_TO_IA || !isHighlightedFiscal(f), opened.filter((r) => r.fiscal === f), months, asOf, YEAR_START))
  const withGoal = new Set(rows.filter((r) => r.applies).map((r) => r.fiscal))
  const total = metaSeries('Fiscais com meta' + (GOAL_APPLIES_TO_IA ? '' : ' (sem IA)'), true, opened.filter((r) => withGoal.has(r.fiscal)), months, asOf, YEAR_START)
  return { months, rows, total, highlightedFiscal: fiscals.find(isHighlightedFiscal) || null }
}

/** Processos em Ofício Recurso ao CFA que vão virar Notificação de Débito até a data da projeção, dos fiscais com meta: o mesmo grupo contado em "N em Ofício CFA" (Metas dos Fiscais). */
export function oficioPendentes(result: ProcessingResult | null, baseDate: Date = result?.generatedAt || new Date()): ProcessRecord[] {
  if (!result) return []
  const asOf = metaCutoff(baseDate)
  const opened = openedInYear(result)
  const withGoal = new Set([...new Set(opened.map((r) => r.fiscal))].filter((f) => GOAL_APPLIES_TO_IA || !isHighlightedFiscal(f)))
  return opened.filter((r) => withGoal.has(r.fiscal) && r.oficioDue && r.oficioDue <= OFICIO_PROJECTION_DATE && !(() => { const d = finalizedAfter(r, YEAR_START); return Boolean(d && d <= asOf) })())
}

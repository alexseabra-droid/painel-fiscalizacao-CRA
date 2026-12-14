import { YEAR_START, computeStockMeta, inStock } from './meta'
import { finalBefore, type ProcessingResult } from './processData'
import { iaChecker } from './registroPJ'

export type InicioCol = { ia: number; semIa: number; total: number }
/** De onde vêm os processos ativos de hoje (pedido de 12/12/2026): ativos em 01/01 do ano, finalizados desde então, os que continuam e os abertos no ano.
 *  Ativo em 01/01 = aberto até 31/12 do ano anterior e fora de fase final nessa data (mesma regra do estoque). Criado pela IA = mesma regra da Visão geral. */
export function computeInicioAno(result: ProcessingResult, extras: Record<string, string[]>, from: Date = YEAR_START) {
  const isIA = iaChecker(extras)
  const col = (list: { number: string; fiscal: string; year: number }[]): InicioCol => {
    const ia = list.filter((p) => isIA(p.number, p.fiscal, p.year)).length
    return { ia, semIa: list.length - ia, total: list.length }
  }
  const start = result.processRecords.filter((p) => p.firstDate && p.firstDate < from && !finalBefore(p, from))
  const stay = start.filter((p) => !p.closed)
  const today = result.processRecords.filter((p) => !p.closed)
  const a = col(start), s = col(stay), t = col(today)
  const diff = (x: InicioCol, y: InicioCol): InicioCol => ({ ia: x.ia - y.ia, semIa: x.semIa - y.semIa, total: x.total - y.total })
  return { from, start: a, finalized: diff(a, s), stay: s, opened: diff(t, s), today: t }
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
/** Processos abertos no ano, por mês de abertura (1º andamento), com quantos ainda estão ativos e IA × sem IA (pedido de 13/12/2026). */
export function computeAbertosPorMes(result: ProcessingResult, extras: Record<string, string[]>, year: number = YEAR_START.getFullYear()) {
  const isIA = iaChecker(extras)
  const recs = result.processRecords.filter((p) => p.firstDate && p.firstDate.getFullYear() === year)
  const months = MESES.map((label, m) => {
    const list = recs.filter((p) => p.firstDate!.getMonth() === m)
    const ia = list.filter((p) => isIA(p.number, p.fiscal, p.year)).length
    const ativos = list.filter((p) => !p.closed).length
    return { label, total: list.length, ia, semIa: list.length - ia, ativos, finalizados: list.length - ativos, ativosNumeros: list.filter((p) => !p.closed).map((p) => p.number) }
  })
  const last = months.reduce((k, x, i) => (x.total ? i : k), -1)
  return { year, months: months.slice(0, last + 1), total: recs.length, ativos: recs.filter((p) => !p.closed).length }
}

/** Conciliação (pedido de 14/12/2026): dos ativos sem IA de hoje, quantos são o estoque de 30/09 dos fiscais com meta (o número da tabela de fluxo do estoque)
 *  e quantos são de fora dele (abertos depois de 30/09, fiscais sem meta, Projeto IA/outro responsável). Mesma regra de `computeStockFlow`. */
export function computeConciliacao(result: ProcessingResult, extras: Record<string, string[]>) {
  const isIA = iaChecker(extras)
  const meta = computeStockMeta(result)
  const withGoal = new Set((meta?.rows || []).filter((r) => r.applies).map((r) => r.fiscal))
  const semIa = result.processRecords.filter((p) => !p.closed && !isIA(p.number, p.fiscal, p.year))
  const estoque = semIa.filter((p) => inStock(p) && withGoal.has(p.fiscal))
  const depois = semIa.filter((p) => !inStock(p) && withGoal.has(p.fiscal))
  const outros = semIa.length - estoque.length - depois.length
  const por = (l: typeof semIa) => [...l.reduce((m, p) => m.set(p.fiscal, (m.get(p.fiscal) || 0) + 1), new Map<string, number>())].map(([fiscal, total]) => ({ fiscal, total })).sort((a, b) => b.total - a.total)
  return { semIa: semIa.length, estoque: estoque.length, depois: depois.length, outros, depoisPor: por(depois), outrosPor: por(semIa.filter((p) => !withGoal.has(p.fiscal))) }
}

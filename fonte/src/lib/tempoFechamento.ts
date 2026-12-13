import { isHighlightedFiscal, openedInYear } from './meta'
import type { ProcessingResult, ProcessRecord } from './processData'

/** Tempo de fechamento (pedido de 11/12/2026): dias do 1º andamento até a fase final (Arquivado, Notificação de Débito ou
 *  Recurso ao CFA; Ofício vencido = data do vencimento, mesma regra da meta) dos processos abertos no ano da meta.
 *  Compara o ano todo com os fechados a partir de uma data (ritmo recente). */
export type TempoStats = { closed: number; avg: number | null; median: number | null }
export type TempoRow = { fiscal: string; ia: boolean; year: TempoStats; since: TempoStats }
export type TempoData = { rows: TempoRow[]; total: TempoRow; since: Date }

const DAY = 864e5
const days = (r: ProcessRecord) => Math.round((r.finalDate!.getTime() - r.firstDate!.getTime()) / DAY)
function stats(list: ProcessRecord[]): TempoStats {
  const d = list.map(days).sort((a, b) => a - b)
  if (!d.length) return { closed: 0, avg: null, median: null }
  const median = d.length % 2 ? d[(d.length - 1) / 2] : Math.round((d[d.length / 2 - 1] + d[d.length / 2]) / 2)
  return { closed: d.length, avg: Math.round(d.reduce((a, b) => a + b, 0) / d.length), median }
}

export function computeTempoFechamento(result: ProcessingResult, since: Date): TempoData {
  const closed = openedInYear(result).filter((r) => r.closed && r.finalDate && r.firstDate)
  const fromSince = (l: ProcessRecord[]) => l.filter((r) => r.finalDate! >= since)
  const fiscals = [...new Set(closed.map((r) => r.fiscal))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  const rows = fiscals.map((fiscal) => { const l = closed.filter((r) => r.fiscal === fiscal); return { fiscal, ia: isHighlightedFiscal(fiscal), year: stats(l), since: stats(fromSince(l)) } })
  const fisc = closed.filter((r) => !isHighlightedFiscal(r.fiscal))
  return { rows, total: { fiscal: 'Fiscais (sem Projeto IA)', ia: false, year: stats(fisc), since: stats(fromSince(fisc)) }, since }
}

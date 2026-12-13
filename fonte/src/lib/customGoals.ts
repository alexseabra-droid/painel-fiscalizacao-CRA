import { normText } from './city'
import { classifyStage, finalBefore, finalizedAfter, motiveFor, type ProcessingResult, type RawRow } from './processData'
import type { GoalTable, SectorGoal } from './sectorGoals'

/**
 * Metas de outros regionais (o CRA-BA usa as metas fixas de sectorGoals.ts).
 * Vêm do arquivo de metas do regional, interpretado pelo Claude e revisado pelo coordenador em "Meu regional".
 */
export type GoalKind = 'abertura' | 'finalizacao' | 'estoque' | 'autuacao' | 'plenaria' | 'manual'
export type CustomGoal = {
  title: string
  kind: GoalKind
  /** Previsto (quantidade de processos). */
  planned: number
  year: number
  /** Trecho do motivo/enquadramento (ex.: "registro"); vazio = todos os motivos. */
  motive: string
  /** Data limite (AAAA-MM-DD); vazio = 31/12 do ano. */
  deadline: string
  /** Realizado informado pela coordenação; null = calcular pela base. */
  done: number | null
}

export const GOAL_KINDS: { kind: GoalKind; label: string; help: string }[] = [
  { kind: 'abertura', label: 'Abrir processos', help: 'processos abertos no ano (pelo motivo, se informado)' },
  { kind: 'finalizacao', label: 'Finalizar processos', help: 'processos que entraram em fase final no ano (arquivado, débito ou recurso)' },
  { kind: 'estoque', label: 'Reduzir estoque', help: 'processos abertos antes do ano e ativos em 01/01 que foram finalizados no ano' },
  { kind: 'autuacao', label: 'Autuar (Auto de Infração)', help: 'processos com Auto de Infração lançado no ano' },
  { kind: 'plenaria', label: 'Encaminhar à Plenária', help: 'processos com parecer do Conselheiro Relator lançado no ano' },
  { kind: 'manual', label: 'Informada manualmente', help: 'a base não mede; o realizado é digitado pela coordenação' }
]

const fmtPct = (a: number, b: number) => `${(b > 0 ? (a / b) * 100 : 0).toFixed(1).replace('.', ',')}%`
const pct = (a: number, b: number) => (b > 0 ? (a / b) * 100 : 0)
const isoDate = (iso: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3], 23, 59, 59, 999) : null }

/** Normaliza uma meta vinda do arquivo ou do formulário (campos faltando ou com tipo errado). */
export function cleanGoal(g: Partial<CustomGoal>, year: number): CustomGoal {
  const kind = GOAL_KINDS.some((k) => k.kind === g.kind) ? g.kind as GoalKind : 'manual'
  const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0 }
  return { title: String(g.title || '').trim() || 'Meta sem título', kind, planned: num(g.planned), year: num(g.year) || year, motive: String(g.motive || '').trim(),
    deadline: /^\d{4}-\d{2}-\d{2}$/.test(String(g.deadline || '')) ? String(g.deadline) : '', done: g.done === null || g.done === undefined || String(g.done) === '' ? null : num(g.done) }
}

/** Previsto, realizado e % de cada meta do regional, com o desmembramento por fiscal quando a base mede a meta. */
export function computeCustomGoals(goals: CustomGoal[], rows: RawRow[], extras: Record<string, string[]>, result: ProcessingResult, asOf: Date): SectorGoal[] {
  const byNumber = new Map<string, RawRow[]>()
  for (const row of rows) { const list = byNumber.get(row.numeroProcesso) || []; list.push(row); byNumber.set(row.numeroProcesso, list) }
  const motiveOf = new Map<string, string>()
  const motive = (number: string) => {
    if (!motiveOf.has(number)) { const list = byNumber.get(number) || []; motiveOf.set(number, normText(motiveFor(list, extras, number, list[0]?.numeroCNPJ || ''))) }
    return motiveOf.get(number) as string
  }
  return goals.map((g, i) => {
    const start = new Date(g.year, 0, 1)
    const end = new Date(Math.min((isoDate(g.deadline) || new Date(g.year, 11, 31, 23, 59, 59, 999)).getTime(), asOf.getTime()))
    const inPeriod = (d: Date | null | undefined) => Boolean(d && d >= start && d <= end)
    const want = normText(g.motive)
    const records = result.processRecords.filter((r) => !want || motive(r.number).includes(want))
    const withEvent = (test: (andamento: string) => boolean) => records.filter((r) => (byNumber.get(r.number) || []).some((row) => inPeriod(row.dataAndamento) && test(row.andamento)))
    let counted: typeof records | null = null
    if (g.kind === 'abertura') counted = records.filter((r) => inPeriod(r.firstDate))
    else if (g.kind === 'finalizacao') counted = records.filter((r) => inPeriod(finalizedAfter(r, start)))
    else if (g.kind === 'estoque') counted = records.filter((r) => r.firstDate && r.firstDate < start && !finalBefore(r, start) && inPeriod(finalizedAfter(r, start)))
    else if (g.kind === 'autuacao') counted = withEvent((a) => classifyStage(a).startsWith('4'))
    else if (g.kind === 'plenaria') counted = withEvent((a) => /parecer do conselheiro relator/.test(normText(a)))
    const measured = counted ? counted.length : 0
    const done = g.done ?? measured
    let byFiscal: GoalTable | undefined
    if (counted && g.done === null) {
      const map = new Map<string, number>()
      for (const r of counted) map.set(r.fiscal, (map.get(r.fiscal) || 0) + 1)
      byFiscal = { columns: ['Fiscal', 'Realizado', '% do total'], rows: [...map.entries()].sort((a, b) => b[1] - a[1]).map(([f, v]) => [f, v, fmtPct(v, measured)] as (string | number)[]).concat([['Total', measured, '100,0%']]) }
    }
    const kind = GOAL_KINDS.find((k) => k.kind === g.kind)
    const prazo = (isoDate(g.deadline) || new Date(g.year, 11, 31)).toLocaleDateString('pt-BR')
    const note = g.done !== null
      ? `Realizado informado pela coordenação.${counted ? ` Pela base: ${measured.toLocaleString('pt-BR')}.` : ''}`
      : `Realizado = ${kind?.help}${g.motive ? `, motivo contendo "${g.motive}"` : ''}, de 01/01/${g.year} até ${prazo}.`
    return { id: i + 1, title: g.title, note, byFiscal, planned: g.planned, done, pctText: fmtPct(done, g.planned), lines: [
      { label: 'Previsto', value: g.planned }, { label: 'Realizado', value: done }, { label: '% Realizado', value: fmtPct(done, g.planned), pct: pct(done, g.planned) }] }
  })
}

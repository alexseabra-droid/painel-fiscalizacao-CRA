import { computeMeta, computeStockFlow, computeStockMeta, openedInYear } from './meta'
import { PHASES, type ProcessingResult } from './processData'

const FINAL = ['Arquivado', 'Notificação de Débito', 'Em Grau de Recurso no CFA + Ofício Remessa']

export type Check = { id: string; label: string; ok: boolean; detail: string }

/** Verificações de coerência entre os números do painel. Qualquer falha indica erro de cálculo, não de dado. */
export function computeChecks(result: ProcessingResult | null): Check[] {
  if (!result) return []
  const meta = computeMeta(result)
  if (!meta) return []
  const flow = computeStockFlow(result)
  const stock = computeStockMeta(result)
  const n = (v: number) => v.toLocaleString('pt-BR')
  const total = meta.total
  const checks: Check[] = []
  const add = (id: string, label: string, ok: boolean, detail: string) => checks.push({ id, label, ok, detail })

  const chain = flow.every((row, i) => row.initial - row.exits === row.ending && (i === 0 || row.initial === flow[i - 1].ending))
  add('fluxo-cadeia', 'Fluxo do estoque fecha: inicial − saídas = final, e o fim de um mês é o início do seguinte', chain, flow.map((r) => `${r.month.slice(5)}: ${n(r.initial)} − ${n(r.exits)} = ${n(r.ending)}`).join(' · '))
  const exits = flow.reduce((s, r) => s + r.exits, 0)
  add('saidas-meta', 'Saídas do fluxo = finalizados do estoque de 30/09 (meta 4 do setor)', exits === (stock?.total.finalized ?? 0), `fluxo ${n(exits)} · estoque ${n(stock?.total.finalized ?? 0)}`)
  const byType = flow.reduce((s, r) => s + r.debtNotice + r.appeal + r.archived, 0)
  add('tipos', 'Tipos de finalização (Débito + Recurso + Arquivado) somam as saídas', byType === exits, `tipos ${n(byType)} · saídas ${n(exits)}`)
  const withGoal = meta.rows.filter((r) => r.applies)
  const sumBase = withGoal.reduce((s, r) => s + r.base, 0), sumFin = withGoal.reduce((s, r) => s + r.finalized, 0)
  const allOpened = openedInYear(result).length
  add('abertos-total', 'Abertos no ano: soma de todas as linhas (com o Projeto IA) = total geral de abertos', meta.rows.reduce((s, r) => s + r.base, 0) === allOpened, `linhas ${n(meta.rows.reduce((s, r) => s + r.base, 0))} · base ${n(allOpened)}`)
  add('soma-fiscais', 'Soma dos fiscais com meta = total (abertos e finalizados)', sumBase === total.base && sumFin === total.finalized, `abertos ${n(sumBase)}/${n(total.base)} · finalizados ${n(sumFin)}/${n(total.finalized)}`)
  add('meta-70', 'Meta = 70% dos abertos no ano, arredondada para cima', withGoal.every((r) => r.target === Math.ceil(0.7 * r.base)) && total.target === Math.ceil(0.7 * total.base), `${n(total.target)} de ${n(total.base)}`)
  add('final-no-estoque', 'Finalizados não passam dos abertos', meta.rows.every((r) => r.finalized <= r.base), meta.rows.map((r) => `${r.fiscal.split(' ')[0]} ${n(r.finalized)}/${n(r.base)}`).join(' · '))
  add('ofício-sem-duplo', 'Ofício pendente + finalizados não passa dos abertos (nenhum processo contado duas vezes)', meta.rows.every((r) => r.finalized + r.oficioPending <= r.base), `projeção ${n(total.projected)} de ${n(total.base)}`)
  const monthSum = meta.rows.every((r) => r.months.reduce((a, m) => a + m.finalized, 0) === r.finalized)
  add('meta-meses', 'Finalizados mês a mês somam os finalizados da meta', monthSum, meta.rows.map((r) => `${r.fiscal.split(' ')[0]} ${n(r.finalized)}`).join(' · '))
  const closed = result.processRecords.filter((r) => r.closed).length
  const active = result.processRecords.length - closed
  const phaseActive = result.reports.reduce((s, r) => s + r.processes.filter((p) => !FINAL.includes(p.currentPhase)).length, 0)
  add('ativos', 'Ativos do painel = processos não finalizados na base', phaseActive === active, `painel ${n(phaseActive)} · base ${n(active)}`)
  const activePhases = PHASES.filter((ph) => !FINAL.includes(ph))
  const byPhase = result.reports.reduce((s, r) => s + activePhases.reduce((a, ph) => a + (r.phaseCounts[ph] || 0), 0), 0)
  add('fases', 'Soma de todas as fases ativas do painel por fase = ativos', byPhase === phaseActive, `fases ${n(byPhase)} · ativos ${n(phaseActive)}`)
  return checks
}

/** Qualidade dos dados carregados (pedido de 14/12/2026): avisos sobre a planilha, não erros de cálculo. Não muda nenhum número. */
export function computeQualidade(result: ProcessingResult | null): string[] {
  if (!result) return []
  const n = (v: number) => v.toLocaleString('pt-BR')
  const out: string[] = []
  const semFiscal = result.processRecords.filter((r) => !r.fiscal || r.fiscal === 'Não informado')
  if (semFiscal.length) out.push(`${n(semFiscal.length)} processo(s) sem fiscal na planilha de andamentos (aparecem como "Não informado" e ficam fora das metas dos fiscais)`)
  const semData = result.processRecords.filter((r) => !r.firstDate)
  if (semData.length) out.push(`${n(semData.length)} processo(s) sem data de andamento (não entram em abertos por mês, estoque nem metas)`)
  return out
}

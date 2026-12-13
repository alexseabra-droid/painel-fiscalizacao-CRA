import { CUSTOM_GOALS, SECTOR_GOALS, META_YEAR, REGIONAL } from './config'
import { computeCustomGoals } from './customGoals'
import { motiveGroup } from './executiveReport'
import { computeSectorMeta4, isHighlightedFiscal, metaClosed, metaCutoff } from './meta'
import { META_REFERENCE_DATE } from './config'
import { computeMultas, multaYear } from './multas'
import { normText } from './city'
import { finalBefore, mergeMotive, motiveFor, type ProcessingResult, type RawRow } from './processData'

export type GoalLine = { label: string; value: number | string; pct?: number }
export type GoalTable = { columns: string[]; rows: (string | number)[][] }
export type SectorGoal = { id: number; title: string; lines: GoalLine[]; note?: string; /** Desmembramento por fiscal. */ byFiscal?: GoalTable; /** Processos de cada linha do desmembramento (chave = 1ª coluna da linha, inclusive "Total"), para o link à aba Processos. */ fiscalNumbers?: Record<string, string[]>; /** Resumo para slides e tabelas: previsto, realizado e percentual. */ planned?: number; done?: number; pctText?: string; /** Previsto do setor inteiro, quando `planned` foi reduzido por base parcial. */ fullPlanned?: number; /** Base com N dos M fiscais do setor. */ partial?: { naBase: number; total: number } }

const fmtPct = (a: number, b: number) => `${(b > 0 ? (a / b) * 100 : 0).toFixed(1).replace('.', ',')}%`
const pct = (a: number, b: number) => (b > 0 ? (a / b) * 100 : 0)
/** Andamento de Auto de Infração de Falta de Responsável Técnico ("FISC - AI - FALTA DE RESPONSÁVEL TÉCNICO"). */
const isRTAuto = (andamento: string) => { const t = normText(andamento); return /\bai\b/.test(t) && t.includes('responsavel tecnico') }
const nextDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)

/** Metas do setor: aberturas (PJ, RT, PF), estoque de 70%, estoque antigo (80%) e multas de autuação (80%). */
export function computeSectorGoals(rows: RawRow[], extras: Record<string, string[]>, result: ProcessingResult, asOf: Date = result.generatedAt || new Date()): SectorGoal[] {
  // Outros regionais: metas do arquivo de metas do regional. O CRA-BA segue com as metas abaixo.
  if (CUSTOM_GOALS) return computeCustomGoals(CUSTOM_GOALS, rows, extras, result, asOf)
  const G = SECTOR_GOALS
  const byNumber = new Map<string, RawRow[]>()
  for (const row of rows) { const list = byNumber.get(row.numeroProcesso) || []; list.push(row); byNumber.set(row.numeroProcesso, list) }
  const opened = { PJ: 0, RT: 0, PF: 0 }
  const openedBy: Record<'PJ' | 'RT' | 'PF', Map<string, number>> = { PJ: new Map(), RT: new Map(), PF: new Map() }
  const openedNums: Record<'PJ' | 'RT' | 'PF', Record<string, string[]>> = { PJ: {}, RT: {}, PF: {} }
  const addNum = (m: Record<string, string[]>, fiscal: string, n: string) => { (m[fiscal] ||= []).push(n); (m.Total ||= []).push(n) }
  const recordOf = new Map(result.processRecords.map((r) => [r.number, r]))
  for (const [number, list] of byNumber) {
    const rec = recordOf.get(number)
    if (!rec || rec.year !== G.year) continue
    const sorted = [...list].sort((a, b) => (a.dataAndamento?.getTime() ?? 0) - (b.dataAndamento?.getTime() ?? 0))
    const group = motiveGroup(mergeMotive(motiveFor(sorted, extras, number, sorted[0].numeroCNPJ || '')))
    const add = (g: 'PJ' | 'RT' | 'PF') => { opened[g] += 1; openedBy[g].set(rec.fiscal, (openedBy[g].get(rec.fiscal) || 0) + 1); addNum(openedNums[g], rec.fiscal, number) }
    // Meta 2 (RT): do fiscal do Projeto IA, só os abertos sem a IA; processo de Falta de Registro PJ com Auto de Infração
    // de Falta de RT também conta na meta 2 (pedidos de 10/12/2026).
    const rtAI = group === 'PJ' && sorted.some((x) => isRTAuto(x.andamento))
    // Meta 2: só os fiscais, sem o fiscal do Projeto IA (pedido de 10/12/2026).
    if ((group === 'RT' || rtAI) && !isHighlightedFiscal(rec.fiscal)) add('RT')
    // Meta 1 (PJ): só os processos abertos pelos fiscais, sem o fiscal do Projeto IA (pedido de 10/12/2026).
    if (group === 'PJ' && !isHighlightedFiscal(rec.fiscal)) add('PJ')
    if (group === 'PF') add('PF')
  }
  const fiscalTable = (map: Map<string, number>, label: string): GoalTable => { const sum = [...map.values()].reduce((a, b) => a + b, 0); return { columns: ['Fiscal', label, '% do total'], rows: [...map.entries()].sort((a, b) => b[1] - a[1]).map(([f, v]) => [f, v, fmtPct(v, sum)]).concat([['Total', sum, '100,0%']]) } }
  const openGoal = (id: number, title: string, target: number, done: number, byFiscal: Map<string, number>, note?: string, fiscalNumbers?: Record<string, string[]>): SectorGoal => ({ id, title, note, fiscalNumbers, byFiscal: fiscalTable(byFiscal, 'Realizado Abertura'), lines: [
    { label: 'Previsto Abertura', value: target }, { label: 'Realizado Abertura', value: done }, { label: '% Abertura', value: `${pct(done, target).toFixed(1).replace('.', ',')}%`, pct: pct(done, target) }] })

  const meta = computeSectorMeta4(result, asOf)
  const total = meta?.total
  const base = total?.base || 0, reduced = total?.finalized || 0
  const until = META_REFERENCE_DATE.toLocaleDateString('pt-BR')
  const doneLabel = metaClosed(asOf) ? `Feitos até ${metaCutoff(asOf).toLocaleDateString('pt-BR')}` : 'Feitos até hoje'
  const stockTable: GoalTable = { columns: ['Fiscal', `Abertos até ${until}`, 'Meta (70%)', doneLabel, '% dos abertos', '% da meta'], rows: [
    ...(meta?.rows || []).map((r) => r.applies ? [r.fiscal, r.base, r.target, r.finalized, fmtPct(r.finalized, r.base), fmtPct(r.finalized, r.target)] : [`${r.fiscal} (Projeto IA, fora da meta)`, r.base, '—', r.finalized, fmtPct(r.finalized, r.base), '—']),
    ['Total (sem Projeto IA)', base, total?.target || 0, reduced, fmtPct(reduced, base), fmtPct(reduced, total?.target || 0)]] }
  const stockGoal: SectorGoal = { id: 4, byFiscal: stockTable, title: `Arquivar até 31/12/${G.year} o mínimo de 70% dos processos abertos em ${G.year} até ${until}, por fiscal (sem os processos do Projeto IA).`,
    note: `Mesma regra da meta dos fiscais, só com os processos de ${G.year} cujo 1º andamento foi até ${until}. Abertos em janeiro ficam na linha do Projeto IA. Feitos = chegaram a fase final (Arquivado, Notificação de Débito ou Recurso ao CFA) desde 01/01/${G.year}.`, lines: [
    { label: `Processos abertos em ${G.year} até ${until} (sem Projeto IA)`, value: base },
    { label: 'Meta (70%)', value: total?.target || 0 },
    { label: metaClosed(asOf) ? `Feitos até ${metaCutoff(asOf).toLocaleDateString('pt-BR')} (resultado final)` : `Feitos até ${asOf.toLocaleDateString('pt-BR')}`, value: reduced },
    { label: '% dos abertos', value: `${pct(reduced, base).toFixed(1).replace('.', ',')}%`, pct: pct(reduced, base) },
    { label: `% da meta (${total?.target || 0} processos)`, value: `${pct(reduced, total?.target || 0).toFixed(1).replace('.', ',')}%`, pct: pct(reduced, total?.target || 0) }] }

  // Estoque antigo (sem Projeto IA): estoque em 31/12/2025 e arquivados até a data limite / até hoje.
  const start = new Date(2026, 0, 1), limit = nextDay(G.oldStockDeadline), now = nextDay(asOf)
  const old = result.processRecords.filter((r) => !isHighlightedFiscal(r.fiscal) && r.firstDate && r.firstDate < start && !finalBefore(r, start))
  const oldGoal = (id: number, label: string, informed: number, useInformed: boolean, doneOverride: number | null, inGroup: (r: { year: number; firstDate: Date | null }) => boolean): SectorGoal => {
    const universe = old.filter((r) => inGroup(r))
    const total = useInformed ? informed : universe.length
    const title = `${label} (80%) - Total ${total}. Meta até dia ${G.oldStockDeadline.toLocaleDateString('pt-BR')}`
    const target = Math.ceil(total * G.oldStockPercent)
    const doneAtLimit = universe.filter((r) => finalBefore(r, limit)).length, doneNow = universe.filter((r) => finalBefore(r, now)).length
    const doneShown = doneOverride ?? doneAtLimit
    return { id, title, note: useInformed ? `Previsto = 80% de ${informed}, o total máximo da meta na época.${doneOverride !== null ? ` Realizado de ${doneOverride} informado pela coordenação (conferência manual).` : ''}` : `Previsto = 80% dos ${universe.length} processos desse grupo que estavam em andamento no fim de dezembro de 2025 (sem Projeto IA). O realizado conta os que entraram em fase final desde 01/01/2026.`, lines: [
      { label: useInformed ? 'Total da meta (valor máximo da época)' : 'Estoque em 31/12/2025', value: total },
      { label: 'Previsto Arquivado (80%)', value: target },
      { label: doneOverride !== null ? 'Realizado Arquivado (informado)' : `Realizado Arquivado até ${G.oldStockDeadline.toLocaleDateString('pt-BR')}`, value: doneShown },
      { label: '% Arquivado', value: `${pct(doneShown, target).toFixed(1).replace('.', ',')}%`, pct: pct(doneShown, target) },
      ...(doneOverride !== null ? [] : [{ label: `Realizado até ${asOf.toLocaleDateString('pt-BR')}`, value: doneNow }, { label: '% Arquivado até hoje', value: `${pct(doneNow, target).toFixed(1).replace('.', ',')}%`, pct: pct(doneNow, target) }])] }
  }

  // Multa de autuação (80%): realizado = autuações criadas (processos com Auto de Infração lançado no ano); previsto = 80% da meta de abertura do tipo.
  // Metas 7 e 8: só os fiscais, sem o fiscal do Projeto IA (pedido de 10/12/2026).
  const fines = computeMultas(rows, extras).records.filter((r) => r.ai.length > 0 && multaYear(r) === META_YEAR && !isHighlightedFiscal(r.fiscal))
  const fineGoal = (id: number, title: string, group: 'PJ' | 'RT', openTarget: number): SectorGoal => {
    const mine = fines.filter((r) => r.group === group), created = mine.length, byF = new Map<string, number>()
    const nums: Record<string, string[]> = {}
    for (const r of mine) { byF.set(r.fiscal, (byF.get(r.fiscal) || 0) + 1); addNum(nums, r.fiscal, r.number) }
    const target = Math.ceil(openTarget * G.finePercent)
    return { id, title, fiscalNumbers: nums, byFiscal: fiscalTable(byF, 'Autuações criadas'), note: `Previsto = 80% da meta de abertura (${openTarget}). Realizado = processos com Auto de Infração criado em ${META_YEAR} (cada processo conta uma vez), só dos fiscais (sem o Projeto IA).`, lines: [
      { label: 'Previsto (80% da meta de abertura)', value: target }, { label: 'Realizado (autuações criadas)', value: created }, { label: '% Realizado', value: `${pct(created, target).toFixed(1).replace('.', ',')}%`, pct: pct(created, target) }] }
  }

  // Meta 9: processos tratados e encaminhados ao julgamento em Plenária = com o andamento "PARECER DO CONSELHEIRO RELATOR NO SEI" em 2026 (processos distintos).
  const inYear = (row: RawRow) => Boolean(row.dataAndamento && row.dataAndamento.getFullYear() === G.year)
  const withAndamento = (re: RegExp) => new Set(rows.filter((row) => inYear(row) && re.test(normText(row.andamento))).map((row) => row.numeroProcesso)).size
  const referred = withAndamento(/parecer do conselheiro relator/)
  const plenaryGoal: SectorGoal = { id: 9, title: `Tratar e encaminhar ${G.plenaryReferrals} processos de Fiscalização para julgamento em Plenária, até 31/12/${G.year}`, note: 'Encaminhado = processo com o andamento "PARECER DO CONSELHEIRO RELATOR NO SEI" lançado no ano (cada processo conta uma vez).', lines: [
    { label: 'Previsto (processos a encaminhar)', value: G.plenaryReferrals }, { label: 'Realizado (encaminhados)', value: referred }, { label: '% Realizado', value: `${pct(referred, G.plenaryReferrals).toFixed(1).replace('.', ',')}%`, pct: pct(referred, G.plenaryReferrals) }] }

  /** Meta por fiscal (meta 2: previsto dividido igualmente entre os fiscais com meta; o fiscal do Projeto IA não tem meta). */
  const withFiscalTarget = (g: SectorGoal, total: number): SectorGoal => {
    if (!g.byFiscal) return g
    const withGoal = g.byFiscal.rows.filter((r) => !String(r[0]).startsWith('Total') && !isHighlightedFiscal(String(r[0])))
    const nf = REGIONAL.fiscaisMeta || withGoal.length // fiscais do setor, não os da base (base de um fiscal só: pedido de 11/12/2026)
    const each = nf ? Math.round(total / nf) : 0
    const rows = g.byFiscal.rows.map((r) => String(r[0]).startsWith('Total') ? [...r, total, fmtPct(Number(r[1]), total)] : isHighlightedFiscal(String(r[0])) ? [...r, 'sem meta', '—'] : [...r, each, fmtPct(Number(r[1]), each)])
    return { ...g, byFiscal: { columns: [...g.byFiscal.columns, 'Meta do fiscal', '% da meta'], rows }, note: `${g.note || ''} Meta de ${each} por fiscal.`.trim() }
  }
  const list = [
    openGoal(1, `Abrir ${G.openPJ} processos de PROSPECTA PJ ${G.year} (fiscais)`, G.openPJ, opened.PJ, openedBy.PJ, 'Só os processos abertos pelos fiscais, sem o Projeto IA.', openedNums.PJ),
    withFiscalTarget(openGoal(2, `Abrir ${G.openRT} processos de FALTA DE RT ${G.year} (fiscais)`, G.openRT, opened.RT, openedBy.RT, 'Só os processos abertos pelos fiscais, sem o Projeto IA. Inclui os processos de Falta de Registro PJ com Auto de Infração de Falta de RT.', openedNums.RT), G.openRT),
    openGoal(3, `Abrir ${G.openPF} processos de PROSPECTA PF ${G.year}`, G.openPF, opened.PF, openedBy.PF, undefined, openedNums.PF),
    stockGoal,
    oldGoal(5, 'Estoque de Processo - Abertos até 2024', G.oldStockUntil2024, true, G.oldStockUntil2024Done, (r) => r.year <= 2024),
    oldGoal(6, 'Estoque de Processo - Abertos em 2025 (até 31/07/2025)', G.stock2025, true, G.stock2025Done, (r) => r.year === 2025 && Boolean(r.firstDate && r.firstDate < new Date(2025, 7, 1))),
    fineGoal(7, 'Multa de Autuação (80%) - PROSPECTA PJ (fiscais)', 'PJ', G.openPJ),
    fineGoal(8, 'Multa de Autuação (80%) - FALTA DE RT (fiscais)', 'RT', G.openRT),
    plenaryGoal
  ]
  const planned: Record<number, number> = { 4: total?.target || 0 }
  const done: Record<number, number> = { 4: reduced }
  for (const g of list) {
    if (g.id === 4) { g.planned = planned[4]; g.done = done[4]; g.pctText = fmtPct(reduced, planned[4]); continue }
    const by = (label: RegExp) => g.lines.find((l) => label.test(l.label))
    g.planned = Number(by(/^Previsto/)?.value ?? by(/^Total da meta/)?.value ?? 0)
    g.done = Number(g.lines.find((l) => /^Realizado/.test(l.label))?.value ?? 0)
    g.pctText = fmtPct(g.done, g.planned)
  }
  return partialBase(list, result)
}

/** Base parcial (pedido de 11/12/2026): a base tem só parte dos fiscais do setor (ex.: um fiscal carregou só a dele). As metas
 *  passam a ser a parte proporcional desses fiscais, a mesma regra das metas individuais: 1, 2, 3 e 9 = meta do setor × N ÷ fiscais
 *  do setor; 7 e 8 = 80% do realizado nas metas 1 e 2; 4 já vem da própria base (70% dos abertos); 5 e 6 são números do setor
 *  (realizado informado) e ficam como estão. Arredonda para cima. */
function partialBase(list: SectorGoal[], result: ProcessingResult): SectorGoal[] {
  const total = REGIONAL.fiscaisMeta || 0
  const naBase = new Set(result.reports.filter((r) => r.metrics.total > 0 && !isHighlightedFiscal(r.fiscal)).map((r) => r.fiscal)).size
  if (!total || !naBase || naBase >= total) return list
  const up = (x: number) => Math.ceil(Math.round(x * 1e6) / 1e6)
  const done = (id: number) => list.find((g) => g.id === id)?.done || 0
  const target: Record<number, number> = {}
  for (const g of list) {
    if ([1, 2, 3, 9].includes(g.id)) target[g.id] = up((g.planned || 0) * naBase / total)
    if (g.id === 7) target[7] = up(done(1) * 0.8)
    if (g.id === 8) target[8] = up(done(2) * 0.8)
  }
  const partial = { naBase, total }
  return list.map((g) => {
    if (target[g.id] === undefined) return { ...g, partial }
    const t = target[g.id], full = g.planned || 0, d = g.done || 0
    let pctDone = false
    const lines = g.lines.map((l) => {
      if (/^(Previsto|Total da meta)/.test(l.label)) return { ...l, value: t }
      if (!pctDone && /^%/.test(l.label)) { pctDone = true; return { ...l, value: fmtPct(d, t), pct: pct(d, t) } }
      return l
    })
    const title = full ? g.title.replace(new RegExp(`\\b${full}\\b`), String(t)) : g.title
    return { ...g, title, lines, planned: t, fullPlanned: full, pctText: fmtPct(d, t), partial,
      note: `${g.note ? g.note + ' ' : ''}Base parcial (${naBase} de ${total} fiscais): meta proporcional ${t} (do setor: ${full}).` }
  })
}

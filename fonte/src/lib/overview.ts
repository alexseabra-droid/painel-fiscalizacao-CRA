import { CUSTOM_GOALS, META_RULES } from './config'
import { cobrancaLastYears, cobrancaYear, type Cobranca } from './cobranca'
import type { Payment } from './recebimentos'
import { computeRegistroPJ, pctTxt, type Registro } from './registroPJ'
import { REGIONAL } from './config'
import { summaryData } from './summaryData'
import { computeStatusDashboardRows } from './dashboards'
import { IA_NAME } from './config'
import { computeAbertosPorMes, computeInicioAno } from './inicioAno'
import { isHighlightedFiscal } from './meta'
import { FINAL_PHASES, type ProcessingResult, type RawRow } from './processData'
import type { TabId } from '../components/Sidebar'

const n = (v: number) => v.toLocaleString('pt-BR')
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const pc = (a: number, b: number) => (b ? (a / b * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '0,0') + '%'
/** Nomes curtos das 9 metas fixas (os mesmos do roteiro de metas do setor). */
const SHORT: Record<number, string> = { 1: 'Abrir processos de Prospecta PJ', 2: 'Abrir processos de Falta de RT', 3: 'Abrir processos de Prospecta PF', 4: 'Arquivar 70% dos abertos no ano (até 30/09)', 5: 'Estoque: abertos até 2024', 6: 'Estoque: abertos em 2025', 7: 'Multa de autuação PJ', 8: 'Multa de autuação RT', 9: 'Processos encaminhados à Plenária' }

export type OverviewLine = { text: string; tone?: 'good' | 'bad' | 'muted' | 'money'; strong?: string }
export type OverviewCard = { key: TabId | 'cobranca' | 'juridico' | 'cfa' | 'inicio' | 'abertos' | 'procResumo'; kicker: string; value: string; lines: OverviewLine[]; goals?: { id: number; label: string; title: string; pctText: string; reached: boolean; done: number; planned: number }[]; table?: string[][]; chart?: { label: string; ia: number; semIa: number; total: number; strong?: boolean }[]; tab: TabId; tabLabel: string; /** Detalhe de processos: vai para a seção Panorama dos processos, não para a Visão geral. */ detail?: boolean; /** Só na tela (fora do celular). */ screenOnly?: boolean }
export type OverviewData = { year: number; cards: OverviewCard[] }

/** Base com menos fiscais que o setor (ex.: um fiscal carregou só a dele): as metas do setor ficam parciais (pedido de 11/12/2026). */
function partialLine(result: ProcessingResult): OverviewLine[] {
  const total = REGIONAL.fiscaisMeta || 0
  const naBase = new Set(result.reports.filter((r) => r.metrics.total > 0 && !isHighlightedFiscal(r.fiscal)).map((r) => r.fiscal)).size
  return META_RULES && total && naBase < total ? [{ tone: 'bad', text: `Base parcial: ${naBase} de ${total} fiscais. Metas proporcionais a ${naBase === 1 ? 'esse fiscal' : 'esses fiscais'} (estoques 5 e 6 são do setor).` }] : []
}

/** Cards de "Principais resultados" da Visão geral (pedido de 10/12/2026). Os mesmos números das abas; usado na Visão geral e no resumo do celular. */
export function computeOverview(result: ProcessingResult, rows: RawRow[], extras: Record<string, string[]>, payments: Payment[], registros: Registro[] | null, cobItems: Cobranca[], canSee: (t: TabId) => boolean): OverviewData {
  const d = summaryData(result, rows, extras, payments, cobItems)
  const year = d.year
  const cards: OverviewCard[] = []
  // Processos ativos com e sem IA (pedido de 12/12/2026): mesmos números do quadro "Situação — Ativos e Finalizados" da aba Processos.
  const st = computeStatusDashboardRows(result), all = st.find((x) => x.tone === 'all'), ia = st.find((x) => x.tone === 'ai')
  if (all && all.total > 0 && canSee('processos')) {
    const fis = st.find((x) => x.tone === 'without'), nonIa = st.find((x) => x.tone === 'non-ai')
    const table = [['', 'Ativos'], ['Criados pela IA (Projeto IA)', n(ia?.active ?? 0)], ['Sem IA', n(all.active - (ia?.active ?? 0))],
      ...(fis ? [['↳ dos fiscais', n(fis.active)]] : []), ...(nonIa && nonIa.total ? [[`↳ ${IA_NAME}, sem IA`, n(nonIa.active)]] : [])]
    cards.push({ detail: true, key: 'processos', tab: 'panorama', tabLabel: 'Panorama dos processos', kicker: `PROCESSOS ATIVOS NO ${REGIONAL.sigla}`, value: `${n(all.active)} ativos`, table,
      lines: [{ tone: 'muted', text: `${n(all.finalized)} finalizados • ${n(all.total)} no acervo. Criado pela IA = "PROJETO IA" no assunto${result.iaSubjectNumbers ? '' : ' (sem a coluna: os do fiscal do Projeto IA a partir de 2025)'}.` }] })
    // Quadro explicativo 01/01 → hoje (pedido de 12/12/2026)
    const I = computeInicioAno(result, extras), d0 = I.from.toLocaleDateString('pt-BR'), y0 = I.from.getFullYear()
    const row = (label: string, c: { ia: number; semIa: number; total: number }) => [label, n(c.ia), n(c.semIa), n(c.total)]
    cards.push({ detail: true, key: 'inicio', tab: 'panorama', tabLabel: 'Panorama dos processos', kicker: `DE ONDE VÊM OS ATIVOS: ${d0} → HOJE`, value: `${n(I.start.total)} ativos em ${d0}`,
      chart: [{ label: `Ativos em ${d0}`, ...I.start }, { label: 'Finalizados desde então', ...I.finalized }, { label: 'Continuam ativos', ...I.stay }, { label: `Abertos em ${y0} e ativos`, ...I.opened }, { label: 'ATIVOS HOJE', ...I.today, strong: true }],
      table: [['', 'IA', 'Sem IA', 'Total'], row(`Ativos em ${d0}`, I.start), row('(−) Finalizados desde então', I.finalized), row(`= Continuam ativos`, I.stay), row(`(+) Abertos em ${y0} e ativos`, I.opened), row('= Ativos hoje', I.today)],
      lines: [{ text: `${n(I.stay.total)} dos ${n(I.start.total)} ativos de ${d0} continuam ativos; ${n(I.finalized.total)} já passaram para fase final.` },
        { tone: 'muted', text: `Ativo em ${d0} = aberto até 31/12/${y0 - 1} e fora de fase final nessa data. Fases finais: Arquivado, Notificação de Débito, Em Grau de Recurso no CFA e Ofício Remessa.` }] })
    const A = computeAbertosPorMes(result, extras)
    cards.push({ screenOnly: true, key: 'procResumo', tab: 'panorama', tabLabel: 'Panorama dos processos', kicker: `PROCESSOS: O QUE CONTROLAR`, value: `${n(all.active)} ativos`,
      lines: [{ text: `${n(ia?.active ?? 0)} criados pela IA • ${n(all.active - (ia?.active ?? 0))} sem IA` },
        { text: `${n(I.stay.total)} dos ${n(I.start.total)} ativos de ${d0} continuam ativos (${n(I.finalized.total)} finalizados)` },
        ...(A.total ? [{ text: `${n(A.total)} abertos em ${A.year}, ${n(A.ativos)} ainda ativos` }] : [])] })
    if (A.total) cards.push({ detail: true, key: 'abertos', tab: 'panorama', tabLabel: 'Panorama dos processos', kicker: `PROCESSOS ABERTOS EM ${A.year}, POR MÊS`, value: `${n(A.total)} abertos`,
      chart: A.months.map((m) => ({ label: m.label, ia: m.ia, semIa: m.semIa, total: m.total })),
      table: [['Mês', 'IA', 'Sem IA', 'Abertos', 'Ainda ativos'], ...A.months.map((m) => [m.label, n(m.ia), n(m.semIa), n(m.total), n(m.ativos)]), ['Total', n(A.months.reduce((x, m) => x + m.ia, 0)), n(A.months.reduce((x, m) => x + m.semIa, 0)), n(A.total), n(A.ativos)]],
      lines: [{ text: `${n(A.ativos)} dos ${n(A.total)} abertos em ${A.year} continuam ativos.` }, { tone: 'muted', text: 'Mês = data do primeiro andamento do processo. Criado pela IA = mesma regra da Visão geral.' }] })
  }
  if (d.goals.length && canSee('setor')) {
    const hit = d.goals.filter((g) => g.reached).length
    cards.push({ key: 'setor', tab: 'setor', tabLabel: 'Metas do setor', kicker: `METAS DO SETOR ${year}`, value: `${hit} de ${d.goals.length} atingidas`, lines: partialLine(result),
      goals: d.goals.map((g) => ({ id: g.id, title: g.title, label: !CUSTOM_GOALS && SHORT[g.id] ? SHORT[g.id] : g.title.length > 70 ? g.title.slice(0, 68) + '…' : g.title, pctText: g.pctText, reached: g.reached, done: g.done, planned: g.planned })) })
  }
  if (META_RULES && d.meta4 && canSee('fiscais')) {
    const M = d.meta4
    const lines: OverviewLine[] = [{ text: `${n(M.finalized)} de ${n(M.target)} processos (70% dos abertos em ${M.year} até 30/09)${M.reached ? ' — meta atingida' : ` — faltam ${n(M.missing)}`}` }]
    if (d.meta && (d.meta.finalized !== M.finalized || d.meta.target !== M.target)) lines.push({ tone: 'muted', text: `Meta de 70% de todos os abertos em ${M.year}: ${pc(d.meta.finalized, d.meta.target)} (${n(d.meta.finalized)} de ${n(d.meta.target)}).` })
    cards.push({ key: 'fiscais', tab: 'fiscais', tabLabel: 'Metas dos Fiscais', kicker: `METAS DOS FISCAIS • META 4 DE ${M.year}`, value: `${pc(M.finalized, M.target)} realizada`, lines })
  }
  if (d.pagas && canSee('pagas')) {
    const P = d.pagas, v = P.prevSame ? (P.value / P.prevSame - 1) * 100 : null
    const lines: OverviewLine[] = [{ text: `${n(P.payers)} pagadores (${n(P.empresas)} empresas e ${n(P.pessoas)} pessoas físicas)` }]
    if (v !== null) lines.push({ tone: v >= 0 ? 'good' : 'bad', text: `${v >= 0 ? '▲' : '▼'} ${Math.abs(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% sobre o mesmo período de ${P.prevYear} (${brl(P.prevSame!)})` })
    lines.push({ tone: 'muted', text: `Multas geradas em ${P.year}: ${n(P.generated)}; pagas no mesmo ano: ${n(P.paidGen)} (${pc(P.paidGen, P.generated)}).` })
    cards.push({ key: 'pagas', tab: 'pagas', tabLabel: 'Multas pagas', kicker: `MULTAS PAGAS ${P.year}`, value: brl(P.value), lines })
  }
  // Encaminhado para cobrança: cartão próprio (pedido de 11/12/2026), aparece mesmo sem relatório de recebimentos carregado.
  const cob = cobrancaYear(cobItems, year)
  if (cob.list.length && canSee('pagas')) {
    const lines: OverviewLine[] = [{ text: `${n(cob.count)} comunicações internas (CI) ao Financeiro em ${year}` }]
    if (cob.removed) lines.push({ tone: 'muted', text: `Enviado ${brl(cob.sent)}; retiradas (${brl(-cob.removed)})` })
    // Últimos 3 anos (pedido de 12/12/2026): mesmo quadro da lâmina "ENCAMINHADO PARA COBRANÇA — ÚLTIMOS 3 ANOS"
    const anos = cobrancaLastYears(cobItems, year)
    const table = [['Ano', 'Valor', 'Var.'], ...anos.map((a, i) => { const p = anos[i - 1], v = a.informed && p?.informed && p.total ? (a.total / p.total - 1) * 100 : null
      return [String(a.year), a.informed ? brl(a.total) : 'não informado', v === null ? '—' : `${v >= 0 ? '+' : ''}${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`] })]
    const infAnos = anos.filter((a) => a.informed), somaAnos = infAnos.reduce((x, a) => x + a.total, 0)
    if (infAnos.length) table.push([`Soma ${anos[0].year}–${anos[anos.length - 1].year}`, brl(somaAnos), ''], ['Média por ano', brl(somaAnos / infAnos.length), ''])
    cards.push({ key: 'cobranca', tab: 'pagas', tabLabel: 'Multas pagas', kicker: `ENCAMINHADO PARA COBRANÇA ${year}`, value: brl(cob.total), lines, table })  } else if (META_RULES && canSee('pagas')) {
    cards.push({ key: 'cobranca', tab: 'pagas', tabLabel: 'Multas pagas', kicker: `ENCAMINHADO PARA COBRANÇA ${year}`, value: 'Não informado', lines: [{ tone: 'muted', text: `Cole a lista de CIs ao Financeiro de ${year} na aba Multas pagas ("Multas PJ encaminhadas para cobrança") e salve.` }] })
  }
  if (d.inad && canSee('inad')) {
    const I = d.inad
    cards.push({ key: 'inad', tab: 'inad', tabLabel: 'Inadimplência PJ', kicker: `INADIMPLÊNCIA PJ ${I.year}`, value: `${n(I.paid)} de ${n(I.inspected)} pagaram`, lines: [{ tone: 'money', text: `${brl(I.value)} recebidos` }, { text: `${pc(I.paid, I.inspected)} das empresas fiscalizadas no ano pagaram` }] })
  }
  const regY = registros && canSee('registro') ? computeRegistroPJ(rows, extras, registros).byYear.find((y) => y.year === year) : null
  if (regY) {
    const lines: OverviewLine[] = [{ text: `vindas de processo de Falta de Registro PJ • ${n(regY.opened)} processos desse motivo abertos em ${year}` }]
    if (regY.registered) lines.push({ strong: `${pctTxt(regY.fromFisc, regY.registered)} do total de registros de PJ no ${REGIONAL.sigla}`, text: `(${n(regY.fromFisc)} de ${n(regY.registered)} em ${year})` })
    if (regY.ia && regY.fiscais) lines.push({ tone: 'muted', text: `Projeto IA: ${n(regY.ia.fromFisc)} • Fiscais: ${n(regY.fiscais.fromFisc)}` })
    cards.push({ key: 'registro', tab: 'registro', tabLabel: 'Registro PJ', kicker: `REGISTRO PJ ${year}`, value: `${n(regY.fromFisc)} PJ registradas`, lines })
  }
  return { year, cards }
}

export type PortfolioRow = { fiscal: string; active: number; finalized: number; total: number }
/** Carteira por fiscal: ativos, finalizados e total de cada fiscal (Visão geral e celular). */
export function portfolioRows(result: ProcessingResult): { rows: PortfolioRow[]; sum: Omit<PortfolioRow, 'fiscal'> } {
  const rows = result.reports.filter((r) => r.metrics.total > 0).map((r) => {
    const active = r.processes.filter((p) => !FINAL_PHASES.includes(p.currentPhase)).length
    return { fiscal: r.fiscal, active, finalized: r.metrics.total - active, total: r.metrics.total }
  }).sort((a, b) => b.total - a.total)
  const sum = rows.reduce((acc, r) => ({ active: acc.active + r.active, finalized: acc.finalized + r.finalized, total: acc.total + r.total }), { active: 0, finalized: 0, total: 0 })
  return { rows, sum }
}

/** Período da carteira (pedido de 10/12/2026): anos do sufixo /AAAA dos processos considerados + data da base. */
export function portfolioPeriod(result: ProcessingResult): { label: string; asOf: string } {
  const years = result.reports.flatMap((r) => r.processes).map((p) => Number(/\/(\d{4})$/.exec(p.processNumber)?.[1])).filter((y) => y > 1900)
  const min = years.length ? Math.min(...years) : 0
  const max = years.length ? Math.max(...years) : 0
  const label = !years.length ? '' : min === max ? `processos de ${min}` : `processos de ${min} a ${max}`
  const d = result.generatedAt
  return { label, asOf: d instanceof Date && !isNaN(d.getTime()) ? d.toLocaleDateString('pt-BR') : '' }
}

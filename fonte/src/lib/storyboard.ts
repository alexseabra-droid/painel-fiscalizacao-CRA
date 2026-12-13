import { tempoLeitura } from './voz'
import { META_YEAR, REGIONAL, TARGET_PERCENT } from './config'
import type { ExecutiveData } from './executiveReport'
import type { GoalSeries, GoalsData } from './goalsReport'
import type { SectorGoal } from './sectorGoals'

/** Um quadro do vídeo: o mesmo conteúdo dos slides, em formato simples, mais o texto de fala (roteiro). */
export type VSlide = {
  kicker: string
  title: string
  kpis?: { value: string; label: string; sub?: string }[]
  bars?: { label: string; value: number; text: string }[]
  table?: string[][]
  narration: string
  /** Fonte (última lâmina). */
  source?: string
}
export type Storyboard = { name: string; fileBase: string; slides: VSlide[] }

const n = (v: number) => v.toLocaleString('pt-BR')
/** Recebe fração (0,38) e devolve "38,0%". */
const f1 = (v: number) => `${(v * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
/** Recebe percentual (38) e devolve "38,0%". */
const p1 = (v: number) => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
const dt = (d: Date) => d.toLocaleDateString('pt-BR')
const first = (name: string) => name.split(' ')[0].charAt(0) + name.split(' ')[0].slice(1).toLocaleLowerCase('pt-BR')
const rz = (s: { target: number; finalizedNow: number }) => (s.target ? s.finalizedNow / s.target : 0)
const pct = (part: number, total: number) => (total ? (part / total) * 100 : 0)

function situation(s: GoalSeries) { return s.reached ? 'Meta atingida' : `Faltam ${n(s.missing)}` }

/** Roteiro e quadros da apresentação de metas. Usa os mesmos números (GoalsData) do PPTX. */
export function goalsStoryboard(D: GoalsData): Storyboard {
  const goalOn = D.goal, pctTxt = Math.round(TARGET_PERCENT * 100), asOf = dt(D.asOf)
  const semIa = goalOn && !!D.highlighted
  const G = semIa ? D.othersGroup : D.geral
  const base = goalOn ? (semIa ? 'Abertos sem IA' : 'Abertos') : 'Processos'
  const slides: VSlide[] = []
  slides.push({
    kicker: `RELATÓRIO EXECUTIVO • EXERCÍCIO ${D.year}`, title: 'Evolução das Metas de Fiscalização',
    kpis: goalOn
      ? [{ value: n(G.total), label: `${base} em ${D.year}`, sub: `Processos abertos em ${D.year}` }, { value: f1(rz(G)), label: 'Da meta realizada', sub: `${n(G.finalizedNow)} de ${n(G.target)} • ${f1(G.pct)} dos abertos` }, { value: G.reached ? 'Meta atingida' : `Faltam ${n(G.missing)}`, label: `Meta de ${pctTxt}%`, sub: `Meta: ${n(G.target)} processos` }]
      : [{ value: n(G.total), label: 'Processos do exercício' }, { value: f1(G.pct), label: 'Concluídos', sub: `${n(G.finalizedNow)} finalizados` }, { value: 'Sem meta', label: `Meta de ${pctTxt}%`, sub: `Não se aplica a ${D.year}` }],
    narration: goalOn
      ? `Esta apresentação mostra a evolução das metas de fiscalização do ${REGIONAL.nome}, com posição em ${asOf}. A meta é finalizar ${pctTxt}% dos processos abertos em ${D.year}${semIa ? ', sem contar o Projeto IA' : ''}. Foram abertos ${n(G.total)} processos e a meta é de ${n(G.target)}.`
      : `Esta apresentação mostra a evolução dos processos de ${D.year}, com posição em ${asOf}. Foram ${n(G.total)} processos no exercício, dos quais ${n(G.finalizedNow)} já foram finalizados.`
  })
  slides.push({
    kicker: `EVOLUÇÃO GERAL${goalOn ? ' DA META' : ''}`, title: goalOn ? `${f1(rz(G))} da meta realizada (${f1(G.pct)} dos abertos; meta ${pctTxt}%)` : `${f1(G.pct)} concluído`,
    bars: G.months.map((m) => ({ label: m.month.slice(5) + '/' + m.month.slice(2, 4), value: m.finalized, text: n(m.finalized) })),
    kpis: [{ value: n(G.total), label: base }, { value: n(G.target), label: 'Meta' }, { value: n(G.finalizedNow), label: 'Finalizados' }, { value: situation(G), label: 'Situação' }],
    narration: `Na visão geral${semIa ? ' (sem o Projeto IA)' : ''}, dos ${n(G.total)} processos abertos no ano, ${n(G.finalizedNow)} já foram finalizados, o que corresponde a ${f1(G.pct)} deles. ` + (goalOn ? (G.reached ? 'A meta foi atingida.' : `A meta é de ${n(G.target)} processos: ${f1(rz(G))} dela já foi realizada e faltam ${n(G.missing)} para atingi-la.`) : 'Para este ano não há meta definida.') + ' Finalizado significa arquivado, com notificação de débito ou com recurso enviado ao CFA.'
  })
  if (D.others.length) {
    const g = D.othersGroup
    slides.push({
      kicker: `EVOLUÇÃO${goalOn ? ' DA META' : ''} POR FISCAL`, title: 'Fiscais: ' + D.others.map((o) => first(o.name)).join(', '),
      bars: D.others.map((o) => (goalOn ? { label: first(o.name), value: rz(o), text: f1(rz(o)) + ' da meta' } : { label: first(o.name), value: o.pct, text: f1(o.pct) })),
      table: [goalOn ? ['Fiscal', 'Abertos', 'Meta', 'Finalizados', '% abertos', '% meta', 'Situação'] : ['Fiscal', 'Processos', 'Finalizados', '%'],
        ...D.others.map((o) => (goalOn ? [first(o.name), n(o.total), n(o.target), n(o.finalizedNow), f1(o.pct), f1(rz(o)), situation(o)] : [first(o.name), n(o.total), n(o.finalizedNow), f1(o.pct)])),
        goalOn ? ['Total', n(g.total), n(g.target), n(g.finalizedNow), f1(g.pct), f1(rz(g)), situation(g)] : ['Total', n(g.total), n(g.finalizedNow), f1(g.pct)]],
      narration: 'Por fiscal: ' + D.others.map((o) => `${first(o.name)} abriu ${n(o.total)}, finalizou ${n(o.finalizedNow)}, ${f1(o.pct)} dos abertos` + (goalOn ? (o.reached ? ', e atingiu a meta' : `, ${f1(rz(o))} da meta, e faltam ${n(o.missing)} para a meta`) : '')).join('; ') + `. No conjunto, são ${n(g.finalizedNow)} finalizados de ${n(g.total)}` + (goalOn ? `, com meta de ${n(g.target)}: ${f1(rz(g))} da meta realizada.` : '.')
    })
  }
  if (D.highlighted) {
    const h = D.highlighted
    slides.push({
      kicker: `EVOLUÇÃO — ${first(h.name).toUpperCase()}`, title: `${first(h.name)}: ${f1(h.pct)}${goalOn ? ` dos abertos finalizados (sem meta de ${pctTxt}%)` : ' concluído'}`,
      bars: h.months.map((m) => ({ label: m.month.slice(5) + '/' + m.month.slice(2, 4), value: m.finalized, text: n(m.finalized) })),
      kpis: [{ value: n(h.total), label: goalOn ? 'Abertos' : 'Processos' }, { value: n(h.finalizedNow), label: 'Finalizados' }, { value: f1(h.pct), label: goalOn ? 'dos abertos' : 'concluído' }],
      narration: `Projeto de inteligência artificial, ${first(h.name)}: ${n(h.total)} processos, ${n(h.finalizedNow)} finalizados, ${f1(h.pct)}.` + (goalOn ? ` A meta de ${pctTxt}% não se aplica aos processos do Projeto IA.` : '')
    })
    const sem = D.othersGroup
    slides.push({
      kicker: 'PROCESSOS COM IA × SEM IA', title: `Com IA ${f1(h.pct)} × sem IA ${f1(sem.pct)}`,
      bars: [{ label: 'Com IA', value: h.pct, text: f1(h.pct) }, { label: 'Sem IA', value: sem.pct, text: f1(sem.pct) }],
      table: [['Grupo', goalOn ? 'Abertos' : 'Processos', 'Finalizados', '%'], ['Com IA (Projeto IA)', n(h.total), n(h.finalizedNow), f1(h.pct)], ['Sem IA', n(sem.total), n(sem.finalizedNow), f1(sem.pct)]],
      narration: `Comparando os grupos: os processos com inteligência artificial têm ${f1(h.pct)} finalizados, e os processos sem inteligência artificial, ${f1(sem.pct)}. Os grupos têm tamanhos diferentes: ${n(h.total)} contra ${n(sem.total)} processos.`
    })
  }
  slides.push({ kicker: 'ENCERRAMENTO', title: 'Obrigado', narration: 'Obrigado.' })
  return { name: `Evolução das metas ${D.year}`, fileBase: `Metas_${D.year}`, slides }
}

/** Roteiro e quadros do relatório executivo por município: um quadro para cada slide do PPTX, na mesma ordem. */
export function executiveStoryboard(D: ExecutiveData): Storyboard {
  const T = D.total, interior = T - D.rms - D.semMunicipio
  const slides: VSlide[] = []
  let k = 0
  const nx = () => `SLIDE ${(k += 1)} • `
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
  /** Tabela por município: os 10 maiores, "demais do Top 20", "outros" e o total do estado (o PPTX mostra os 20). */
  const byCity = (head: string[], rows: (string | number)[][], estado: number[]) => {
    const num = (r: (string | number)[]) => r.slice(1).map((v) => Number(v))
    const shown = rows.slice(0, 10), rest = rows.slice(10)
    const restSum = head.slice(1).map((_, j) => sum(rest.map((r) => num(r)[j])))
    const topSum = head.slice(1).map((_, j) => sum(rows.map((r) => num(r)[j])))
    const out: string[][] = [head, ...shown.map((r) => [String(r[0]), ...num(r).map(n)])]
    if (rest.length) out.push([`Demais do Top 20 (${rest.length})`, ...restSum.map(n)])
    out.push(['Outros / Não informado', ...estado.map((v, j) => n(v - topSum[j]))])
    out.push(['TOTAL ESTADO', ...estado.map(n)])
    return out
  }
  slides.push({
    kicker: `RELATÓRIO EXECUTIVO • EXERCÍCIO ${D.year}`, title: 'Análise de Processos de Fiscalização por Município',
    kpis: [{ value: n(T), label: 'Processos analisados', sub: `Processos de ${D.year}` }, { value: n(D.municipios), label: 'Municípios mapeados', sub: `${n(D.semMunicipio)} sem município informado` }, { value: p1(pct(D.top20, T)), label: 'Cobertura dos Top 20', sub: `${n(D.top20)} de ${n(T)} processos` }],
    narration: `Este é o relatório executivo do exercício de ${D.year} sobre os processos de fiscalização por município. Foram analisados ${n(T)} processos em ${n(D.municipios)} municípios. Os vinte municípios com mais processos concentram ${p1(pct(D.top20, T))} do total.`
  })
  slides.push({
    kicker: `${nx()}PANORAMA TERRITORIAL`, title: `Salvador e região metropolitana concentram ${p1(pct(D.rms, T))} dos processos`,
    kpis: [{ value: n(D.salvador), label: 'Salvador', sub: `${p1(pct(D.salvador, T))} do total` }, { value: n(D.rms), label: 'Região Metropolitana', sub: 'inclui Salvador' }, { value: n(interior), label: 'Interior da Bahia', sub: `${n(D.semMunicipio)} sem município` }],
    table: [['#', 'Município', 'Processos', '%'], ...D.top.slice(0, 5).map((r, i) => [String(i + 1), r[0], n(r[1]), p1(pct(r[1], T))])],
    narration: `Salvador tem ${n(D.salvador)} processos, ${p1(pct(D.salvador, T))} do total. A região metropolitana, incluindo Salvador, soma ${n(D.rms)} processos, e o interior da Bahia, ${n(interior)}. Os cinco municípios com mais processos são ${D.top.slice(0, 5).map((r) => `${r[0]}, com ${n(r[1])}`).join('; ')}.`
  })
  const tp = D.tipologia
  slides.push({
    kicker: `${nx()}TIPOLOGIA DA FISCALIZAÇÃO`, title: 'Processos por motivo e município — Top 20',
    table: byCity(['Município', 'Registro PJ', 'Resp. Técnica', 'Registro PF', 'Inadimplência PJ', 'Outros'], tp.rows, tp.estado),
    narration: `Por tipo de fiscalização no estado: registro de pessoa jurídica, ${n(tp.estado[0])} processos; responsabilidade técnica, ${n(tp.estado[1])}; registro de pessoa física, ${n(tp.estado[2])}; inadimplência, ${n(tp.estado[3])}; e outros, ${n(tp.estado[4])}. A tabela mostra os dez municípios com mais processos; o slide da apresentação traz os vinte.`
  })
  const mv = D.motivos, mTop = mv.rows.slice(0, 8), mRest = mv.rows.slice(8)
  slides.push({
    kicker: `${nx()}MOTIVOS MAIS FREQUENTES`, title: `Motivos mais frequentes — ${D.year}`,
    table: [['Motivo', 'Processos', '% do total', 'PF', 'PJ'], ...mTop.map((r) => [r.motive, n(r.total), p1(pct(r.total, mv.total)), n(r.pf), n(r.pj)]),
      [`Demais motivos (${mRest.length})`, n(sum(mRest.map((r) => r.total))), p1(pct(sum(mRest.map((r) => r.total)), mv.total)), n(sum(mRest.map((r) => r.pf))), n(sum(mRest.map((r) => r.pj)))],
      ['TOTAL DO EXERCÍCIO', n(mv.total), '100,0%', n(sum(mv.rows.map((r) => r.pf))), n(sum(mv.rows.map((r) => r.pj)))]],
    narration: `Entre os motivos de fiscalização, os mais frequentes são ${mTop.slice(0, 3).map((r) => `${r.motive}, com ${n(r.total)} processos, ${p1(pct(r.total, mv.total))}`).join('; ')}. Falta de responsável técnico inclui administrador responsável técnico. O exercício soma ${n(mv.total)} processos, incluindo os arquivados.`
  })
  const pjSlide = (o: ExecutiveData['pj'], kicker: string, headline: string, spoken: string) => slides.push({
    kicker: `${nx()}${kicker}`, title: `${headline} — ${n(o.estado[0])} processos`,
    kpis: [{ value: p1(pct(o.estado[1], o.estado[0])), label: 'já concluídos', sub: `${n(o.estado[1])} de ${n(o.estado[0])}` }],
    table: [['Município', 'Processos PJ', 'Concluídos', 'Em andamento'], ...o.rows.slice(0, 8).map((r) => [r[0], n(r[1]), n(r[2]), n(r[1] - r[2])]),
      ['TOTAL ESTADO', n(o.estado[0]), n(o.estado[1]), n(o.estado[0] - o.estado[1])]],
    narration: `${spoken} soma ${n(o.estado[0])} processos, dos quais ${n(o.estado[1])} já foram concluídos, ${p1(pct(o.estado[1], o.estado[0]))}. Concluído é o processo com arquivamento ou notificação de débito no histórico. Os municípios com mais processos são ${o.rows.slice(0, 3).map((r) => `${r[0]}, com ${n(r[1])}`).join('; ')}.`
  })
  pjSlide(D.pj, 'PESSOA JURÍDICA', 'Prospecta PJ', 'A fiscalização Prospecta PJ')
  if (D.inad.estado[0] > 0) pjSlide(D.inad, 'INADIMPLÊNCIA PJ', 'Inadimplência PJ', 'A inadimplência de pessoa jurídica')
  const pfRt = Array.from({ length: Math.max(D.pf.rows.length, D.rt.rows.length, 1) }, (_, i) => [D.pf.rows[i]?.[0] ?? '', D.pf.rows[i] ? n(D.pf.rows[i][1]) : '', D.rt.rows[i]?.[0] ?? '', D.rt.rows[i] ? n(D.rt.rows[i][1]) : '']).slice(0, 8)
  slides.push({
    kicker: `${nx()}PESSOAS FÍSICAS E RESPONSABILIDADE TÉCNICA`, title: `Prospecta PF (${n(D.pf.estado)}) e Falta de RT (${n(D.rt.estado)}) por município`,
    table: [['Fiscalização Prospecta PF', 'Processos', 'Falta de Responsabilidade Técnica', 'Processos'], ...pfRt, ['TOTAL ESTADO', n(D.pf.estado), 'TOTAL ESTADO', n(D.rt.estado)]],
    narration: `Registro de pessoa física soma ${n(D.pf.estado)} processos e responsabilidade técnica, ${n(D.rt.estado)}. ` + (D.pf.rows.length ? `Em pessoa física, o município com mais processos é ${D.pf.rows[0][0]}, com ${n(D.pf.rows[0][1])}. ` : '') + (D.rt.rows.length ? `Em responsabilidade técnica, ${D.rt.rows[0][0]}, com ${n(D.rt.rows[0][1])}.` : '')
  })
  const t = D.tram.estado, tr = D.tram
  slides.push({
    kicker: `${nx()}TRAMITAÇÃO OPERACIONAL`, title: 'Etapas formais do fluxo administrativo — Top 20',
    bars: [['Intimações', t[1]], ['Autos de Infração', t[2]], ['Defesas', t[3]], ['Parecer do Relator', t[4]], ['Recurso ao CFA', t[5]], ['Concluídos / Débito', t[6]]].map(([label, value]) => ({ label: String(label), value: Number(value), text: n(Number(value)) })),
    table: [['Município', 'Total', 'Int.', 'AI', 'Def.', 'Parecer', 'CFA', 'Concl.'], ...tr.rows.slice(0, 7).map((r) => [String(r[0]), ...r.slice(1).map((v) => n(Number(v)))]), ['TOTAL ESTADO', ...t.map(n)]],
    narration: `Na tramitação, ${n(t[1])} processos passaram por intimação, ${n(t[2])} por auto de infração, ${n(t[3])} tiveram defesa prévia ou defesa ao auto de infração, ${n(t[4])} tiveram parecer do conselheiro relator, ${n(t[5])} chegaram ao recurso ao CFA e ${n(t[6])} foram concluídos, com arquivamento ou notificação de débito. Os números não são excludentes: um mesmo processo pode passar por mais de uma etapa.`
  })
  slides.push({ kicker: 'ENCERRAMENTO', title: 'Obrigado', narration: 'Obrigado.' })
  return { name: `Relatório executivo ${D.year}`, fileBase: `Executivo_${D.year}`, slides }
}

/** Texto do roteiro (txt): um bloco por quadro, com a duração sugerida da fala. */
export function roteiroTxt(sb: Storyboard): string {
  const out = [`ROTEIRO — ${sb.name.toUpperCase()}`, `Gerado pelo Painel da Fiscalização CRA em ${dt(new Date())}. Os números seguem a base carregada.`, '']
  sb.slides.forEach((s, i) => {
    out.push(`QUADRO ${i + 1} — ${s.kicker}`, s.title, '', s.narration, `(duração sugerida da fala: ${Math.max(6, Math.round(s.narration.split(/\s+/).length / 2.5))} s)`, '', '------------------------------------------------------------', '')
  })
  return out.join('\n')
}

/** Duração de cada quadro: fixa (segundos) ou pelo tamanho do texto. */
/** Texto visível de um quadro (para o tempo de leitura). */
export const slideText = (s: VSlide) => [s.kicker, s.title, ...(s.kpis || []).flatMap((k) => [k.value, k.label, k.sub || '']), ...(s.bars || []).flatMap((b) => [b.label, b.text]), ...(s.table || []).flat(), ...((s as { bullets?: string[] }).bullets || [])].join(' ')
/** Tempo do quadro: o maior entre a narração (2,5 palavras/s) e a leitura do que está escrito (tempoLeitura), entre 10 e 60 s (pedido de 10/12/2026: tempo para as pessoas lerem). */
export const slideSeconds = (s: VSlide, fixed: number | 'auto') => (fixed === 'auto' ? Math.min(60, Math.max(tempoLeitura(slideText(s)), Math.round(s.narration.split(/\s+/).length / 2.5) + 2)) : fixed)

/** Roteiro e quadros do relatório das metas do setor (os mesmos números dos slides). */
export function sectorStoryboard(goals: SectorGoal[], opts: { withFiscal: boolean; asOf: Date; year: number }): Storyboard {
  const asOf = dt(opts.asOf), by = (id: number) => goals.find((g) => g.id === id)!
  const SHORT: Record<number, string> = { 1: 'Abrir processos de Prospecta PJ', 2: 'Abrir processos de Falta de RT', 3: 'Abrir processos de Prospecta PF', 4: 'Arquivar 70% do estoque de 30/09', 5: 'Estoque abertos até 2024', 6: 'Estoque abertos em 2025', 7: 'Multa de autuação PJ', 8: 'Multa de autuação RT', 9: 'Processos encaminhados à Plenária' }
  const num = (g: SectorGoal) => parseFloat(String(g.pctText).replace(',', '.')) || 0
  const say = (g: SectorGoal) => `${SHORT[g.id]}: previsto ${n(g.planned || 0)}, realizado ${n(g.done || 0)}, ${g.pctText}.`
  const fiscalName = (v: string | number) => first(String(v).replace(/ \(Projeto IA.*\)/, ''))
  const slides: VSlide[] = []
  slides.push({ kicker: `COORDENAÇÃO DE FISCALIZAÇÃO • EXERCÍCIO ${opts.year}`, title: 'Metas do Setor',
    kpis: [{ value: String(goals.length), label: 'Metas acompanhadas' }, { value: String(goals.filter((g) => num(g) >= 100).length), label: 'Metas atingidas' }, { value: asOf, label: 'Posição em' }],
    narration: `Este vídeo apresenta as metas do setor de fiscalização do ${REGIONAL.nome} para ${opts.year}, com posição em ${asOf}. São ${goals.length} metas, das quais ${goals.filter((g) => num(g) >= 100).length} já foram atingidas.` })
  slides.push({ kicker: 'PANORAMA', title: 'As 9 metas do setor',
    table: [['Nº', 'Meta', 'Previsto', 'Realizado', '%'], ...goals.map((g) => [String(g.id), SHORT[g.id], n(g.planned || 0), n(g.done || 0), g.pctText || ''])],
    narration: 'Visão geral das nove metas. ' + goals.map(say).join(' ') })
  const group = (kicker: string, title: string, ids: number[], extra = '') => slides.push({ kicker, title,
    kpis: ids.map((id) => ({ value: by(id).pctText || '', label: SHORT[id], sub: `Previsto ${n(by(id).planned || 0)} • Realizado ${n(by(id).done || 0)}` })),
    bars: ids.map((id) => ({ label: `Meta ${id}`, value: Math.min(num(by(id)), 100), text: by(id).pctText || '' })),
    narration: ids.map((id) => say(by(id))).join(' ') + extra })
  group('ABERTURAS', 'Metas 1 a 3 — abertura de processos', [1, 2, 3], ' O realizado conta os processos abertos no ano, por tipo de motivo.')
  group('META 4', 'Meta 4 — 70% dos abertos até 30/09', [4], ' A meta considera os processos abertos no ano até 30 de setembro, por fiscal, sem os processos do Projeto IA, e exige arquivar pelo menos setenta por cento até 31 de dezembro.')
  group('ESTOQUE ANTIGO', 'Metas 5 e 6 — estoque antigo (80%)', [5, 6], ' O previsto é oitenta por cento do total da meta na época, e o realizado foi informado pela coordenação.')
  group('AUTUAÇÃO', 'Metas 7 e 8 — multa de autuação (80%)', [7, 8], ' O realizado conta as autuações criadas no ano pelos fiscais, sem o Projeto IA.')
  group('PLENÁRIA', 'Meta 9 — julgamento em Plenária', [9], ' Conta o processo com o parecer do Conselheiro Relator lançado no ano.')
  if (opts.withFiscal) {
    const tableOf = (ids: number[]) => { const fiscals = [...new Set(ids.flatMap((id) => (by(id).byFiscal?.rows || []).map((r) => String(r[0]))).filter((f) => !f.startsWith('Total')))]
      return [['Fiscal', ...ids.map((id) => `Meta ${id}`)], ...fiscals.map((f) => [fiscalName(f), ...ids.map((id) => { const r = by(id).byFiscal?.rows.find((x) => x[0] === f); return r ? `${n(Number(r[1]))} (${r[2]})` : '—' })]),
        ['Total', ...ids.map((id) => { const r = by(id).byFiscal?.rows.find((x) => String(x[0]).startsWith('Total')); return r ? n(Number(r[1])) : '—' })]] }
    const t13 = tableOf([1, 2, 3]), t78 = tableOf([7, 8]), g4 = by(4).byFiscal
    slides.push({ kicker: 'POR FISCAL', title: 'Metas 1 a 3 — aberturas por fiscal', table: t13, narration: 'Aberturas por fiscal. ' + t13.slice(1, -1).map((r) => `${r[0]}: ${r.slice(1).map((v, i) => `meta ${i + 1}, ${v}`).join('; ')}.`).join(' ') })
    if (g4) slides.push({ kicker: 'POR FISCAL', title: 'Meta 4 — abertos até 30/09 por fiscal', table: [g4.columns, ...g4.rows.map((r) => r.map((v, i) => (i ? (typeof v === 'number' ? n(v) : String(v)) : fiscalName(v))))],
      narration: 'Meta 4 por fiscal. ' + g4.rows.filter((r) => !String(r[0]).startsWith('Total') && r[2] !== '—').map((r) => `${fiscalName(r[0])} abriu ${n(Number(r[1]))} processos até 30 de setembro, com meta de arquivar ${n(Number(r[2]))}, e fez ${n(Number(r[3]))}, ${r[5]} da meta.`).join(' ') })
    slides.push({ kicker: 'POR FISCAL', title: 'Metas 7 e 8 — autuações por fiscal', table: t78, narration: 'Autuações por fiscal. ' + t78.slice(1, -1).map((r) => `${r[0]}: meta 7, ${r[1]}; meta 8, ${r[2]}.`).join(' ') })
  }
  slides.push({ kicker: 'ENCERRAMENTO', title: 'Obrigado', narration: 'Obrigado. Este foi o relatório das metas do setor de fiscalização.' })
  return { name: 'Metas do setor', fileBase: `Metas_do_setor_${opts.year}${opts.withFiscal ? '_com_fiscais' : ''}`, slides }
}

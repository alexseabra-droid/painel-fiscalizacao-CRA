import { summaryData } from './summaryData'
import type { ProcessingResult, RawRow } from './processData'
import type { Payment } from './recebimentos'
import { META_YEAR, REGIONAL } from './config'
import type { Storyboard, VSlide } from './storyboard'
import { registroComparativo } from './registroPJ'

const n = (v: number) => v.toLocaleString('pt-BR')
const pc = (a: number, b: number) => `${(b ? (a / b) * 100 : 0).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const varTxt = (a: number, b: number) => (b ? `${a >= b ? '+' : ''}${(((a - b) / b) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%` : '—')

/** Apresentação resumida em quadros (navegador, vídeo e reunião): mesmos números e ordem do PPTX (`summaryDeck.ts`). */
export function summaryStoryboard(result: ProcessingResult, rows: RawRow[], extras: Record<string, string[]>, payments: Payment[]): Storyboard {
  const d = summaryData(result, rows, extras, payments), C = d.carteira, M = d.meta, E = d.exec, P = d.pagas, I = d.inad
  const asOf = d.asOf.toLocaleDateString('pt-BR'), slides: VSlide[] = []
  slides.push({ kicker: `${d.regional} • COORDENAÇÃO DE FISCALIZAÇÃO`, title: `Resultados da Fiscalização — situação em ${d.year}`,
    kpis: [{ value: n(C.total), label: `Processos no acervo (${d.since}–${d.year})` }, { value: n(C.active), label: 'Ativos' }, { value: n(C.finalized), label: 'Finalizados' }, ...(d.meta4 ? [{ value: pc(d.meta4.finalized, d.meta4.target), label: `Meta 4 de ${d.meta4.year} realizada`, sub: `${n(d.meta4.finalized)} de ${n(d.meta4.target)} • abertos em ${d.meta4.year}` }] : M ? [{ value: pc(M.finalized, M.target), label: 'Meta realizada' }] : [])],
    narration: `Resultados da fiscalização do ${d.nome}, situação em ${asOf}. Período pesquisado: processos de ${d.since} a ${d.year}. O acervo tem ${n(C.total)} processos: ${n(C.active)} ativos e ${n(C.finalized)} finalizados.` })
  if (M) slides.push({ kicker: `META DE ${Math.round(M.pct * 100)}%`, title: `${pc(M.finalized, M.target)} da meta realizada`,
    kpis: [{ value: n(M.base), label: `Abertos em ${META_YEAR}` }, { value: n(M.target), label: 'Meta' }, { value: n(M.finalized), label: 'Finalizados' }, { value: M.reached ? 'Atingida' : n(M.missing), label: M.reached ? 'Meta' : 'Faltam' }],
    table: [['Fiscal', 'Abertos', 'Meta', 'Finalizados', '% da meta'], ...M.rows.map((r) => [r.fiscal.split(' ')[0], n(r.base), n(r.target), n(r.finalized), pc(r.finalized, r.target)]), ['TOTAL', n(M.base), n(M.target), n(M.finalized), pc(M.finalized, M.target)]],
    narration: `Na meta de ${Math.round(M.pct * 100)}% dos processos abertos no ano, foram finalizados ${n(M.finalized)} de ${n(M.target)} processos: ${pc(M.finalized, M.target)} da meta realizada.` + (M.reached ? ' A meta foi atingida.' : ` Faltam ${n(M.missing)}; ${n(M.oficio)} estão em Ofício Recurso ao CFA.`) })
  if (d.goals.length) slides.push({ kicker: 'METAS DO SETOR', title: `${d.goals.filter((g) => g.reached).length} de ${d.goals.length} metas atingidas`,
    table: [['Meta', 'Previsto', 'Realizado', '%'], ...d.goals.map((g) => [`${g.id}. ${g.title}`, n(g.planned), n(g.done), g.pctText])],
    narration: 'Metas do setor: ' + d.goals.map((g) => `${g.title}, ${g.pctText}`).join('; ') + '.' })
  if (E) slides.push({ kicker: `PROCESSOS ABERTOS EM ${E.year}`, title: `${n(E.total)} processos abertos em ${E.year}, em ${n(E.municipios)} municípios`,
    kpis: [{ value: n(E.total), label: `Abertos em ${E.year}` }, { value: n(E.municipios), label: 'Municípios' }, { value: `${(E.rmsPct * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`, label: 'Salvador e RMS' }],
    table: [['Motivo mais frequente', 'Processos', '%'], ...E.motivos.map((r) => [r.motive.replace(/\s*\(.*\)$/, ''), n(r.total), pc(r.total, E.motTotal)])],
    narration: `Em ${E.year} foram abertos ${n(E.total)} processos em ${n(E.municipios)} municípios. Os motivos mais frequentes: ${E.motivos.slice(0, 3).map((r) => r.motive.replace(/\s*\(.*\)$/, '').toLowerCase()).join(', ')}.` })
  if (P || I) slides.push({ kicker: 'RECEBIMENTOS', title: P ? `${brl(P.value)} em multas pagas em ${P.year}` : `Inadimplência PJ ${I!.year}`,
    kpis: [...(P ? [{ value: brl(P.value), label: `Multas pagas até ${P.cut.split('-').reverse().join('/')}` }, { value: P.prevSame !== null ? varTxt(P.value, P.prevSame) : '—', label: `× mesmo período de ${P.prevYear ?? '—'}` }, { value: n(P.payers), label: 'Pagadores', sub: `${n(P.empresas)} empresas • ${n(P.pessoas)} PF` }] : []), ...(I ? [{ value: `${n(I.paid)} de ${n(I.inspected)}`, label: 'Inadimplência PJ: pagaram', sub: brl(I.value) }] : [])],
    narration: (P ? `As multas pagas em ${P.year} somam ${brl(P.value)}` + (P.prevSame !== null ? `, ${varTxt(P.value, P.prevSame)} em relação ao mesmo período de ${P.prevYear}` : '') + `, de ${n(P.empresas)} empresas e ${n(P.pessoas)} pessoas físicas. ` : '') + (I ? `Na inadimplência de pessoa jurídica, ${n(I.paid)} de ${n(I.inspected)} fiscalizados pagaram, somando ${brl(I.value)}.` : '') })
  if (d.cobranca) slides.push(cobAnosFrame(d.cobranca.anos))
  slides.push({ kicker: 'ENCERRAMENTO', title: 'Obrigado', narration: 'Obrigado.' })
  return { name: 'Apresentação resumida', fileBase: `Resumo_${d.regional.replace(/\W/g, '')}_${d.year}`, slides }
}

type PaidDeck = { year: number; months: { value: number; cnpjs: number }[]; total: { value: number; payments: number; cnpjs: number }; payers: { total: number; empresas: number; pessoas: number }
  gen: { rows: { label: string; generated: number; paid: number; complete: number; incomplete: number; value: number }[]; total: { generated: number; paid: number; complete: number; incomplete: number; value: number } }
  byYear: { year: number; payers: number; payments: number; value: number }[]; prev: { months: { value: number }[]; total: { value: number } } | null
  byCity?: { top: { city: string; payers: number; value: number }[]; total: { payers: number; value: number } } | null
  cobranca?: { year: number; list: { text: string; date: string; value: number }[]; total: number; sent: number; removed: number; anos?: { year: number; total: number; count: number; informed: boolean }[] } | null
  installments?: { rows: { label: string; payers: number; plans: number; parcels: number; value: number; cardToReceive: number }[]; total: { payers: number; plans: number; parcels: number; value: number; cardToReceive: number } }
  period?: string; perYear?: { year: number; months: { value: number }[]; total: { value: number; payments: number }; payers: { total: number; empresas: number; pessoas: number }; gen: { generated: number; paid: number; complete: number; incomplete: number; value: number } }[] }
const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

/** Multas pagas em quadros (navegador, vídeo e reunião): mesmos slides do PPTX. */
/** Quadro dos municípios (os 10 maiores pelo valor pago) para o navegador, vídeo e reunião; o PPTX traz os 20. */
function citySlide(d: PaidDeck, label: string): VSlide | null {
  const C = d.byCity; if (!C?.top.length) return null
  return { kicker: 'POR MUNICÍPIO', title: `Multas pagas por município (${label})`,
    table: [['Município', 'Pagadores', 'Valor pago'], ...C.top.slice(0, 10).map((r) => [r.city, n(r.payers), brl(r.value)]), ['TOTAL (todos)', n(C.total.payers), brl(C.total.value)]],
    narration: `Os municípios com mais valor pago em multas: ${C.top.slice(0, 3).map((r) => `${r.city}, ${brl(r.value)}`).join('; ')}.` }
}
/** Parcelamentos: boleto só o recebido; cartão de crédito considerado pago (mesma lâmina do PPTX). */
function instSlide(d: PaidDeck, label: string): VSlide | null {
  const I = d.installments; if (!I?.total.plans) return null
  const cp = (v: number, c: number) => brl(Math.round((v + c) * 100) / 100)
  return { kicker: 'PARCELAMENTOS', title: `Multas pagas por forma de pagamento (${label})`,
    table: [['Forma de pagamento', 'Pagadores', 'Parcelas recebidas', 'Valor recebido', 'Considerado pago'], ...I.rows.map((r) => [r.label, n(r.payers), n(r.parcels), brl(r.value), cp(r.value, r.cardToReceive)]), ['TOTAL', n(I.total.payers), n(I.total.parcels), brl(I.total.value), cp(I.total.value, I.total.cardToReceive)]],
    narration: `No boleto conta só o que já foi recebido; parcelado no cartão de crédito é considerado pago. Recebido: ${brl(I.total.value)}${I.total.cardToReceive ? `, mais ${brl(I.total.cardToReceive)} a creditar no cartão` : ''}.` }
}
/** Encaminhado para cobrança nos últimos 3 anos (mesma lâmina do PPTX; pedido de 12/12/2026). */
export function cobAnosFrame(anos: { year: number; total: number; count: number; informed: boolean }[]): VSlide {
  const inf = anos.filter((a) => a.informed), last = anos[anos.length - 1]
  const tot = Math.round(inf.reduce((x, a) => x + a.total, 0) * 100) / 100
  return { kicker: 'ENCAMINHADO PARA COBRANÇA — ÚLTIMOS 3 ANOS', title: `Multas PJ encaminhadas para cobrança, ${anos[0].year} a ${last.year}`,
    ...(inf.length >= 2 ? { bars: inf.map((a) => ({ label: String(a.year), value: a.total, text: brl(a.total) })) } : {}),
    table: [['Ano', 'Valor encaminhado'], ...anos.map((a) => [String(a.year), a.informed ? brl(a.total) : 'não informado']), ['SOMA', brl(tot)], ...(inf.length ? [['MÉDIA POR ANO', brl(Math.round((tot / inf.length) * 100) / 100)]] : [])],
    narration: `Encaminhado para cobrança nos últimos três anos: ` + anos.map((a) => `${a.year}, ${a.informed ? brl(a.total) : 'não informado'}`).join('; ') + '.' + (inf.length ? ` Soma ${brl(tot)}, média de ${brl(Math.round((tot / inf.length) * 100) / 100)} por ano.` : '') }
}
/** Multas PJ encaminhadas para cobrança (mesma lâmina do PPTX). */
function cobSlide(d: PaidDeck): VSlide | null {
  const C = d.cobranca; if (!C?.list.length) return null
  return { kicker: 'ENCAMINHADO PARA COBRANÇA', title: `Multas PJ encaminhadas para cobrança em ${C.year}: ${brl(C.total)}`,
    table: [['Encaminhamento', 'Data do envio', 'Valor'], ...C.list.map((c) => [c.text, c.date.split('-').reverse().join('/'), c.value < 0 ? `(${brl(-c.value)})` : brl(c.value)]), [`TOTAL ${C.year}`, '', brl(C.total)]],
    narration: `Em ${C.year} foram encaminhados para cobrança ${brl(C.total)} em multas de pessoa jurídica.` }
}
export function multasPagasStoryboard(d: PaidDeck): Storyboard {
  const withCity = (sb: Storyboard, label: string): Storyboard => { const c = [citySlide(d, label), instSlide(d, label), cobSlide(d), d.cobranca?.list.length && d.cobranca.anos ? cobAnosFrame(d.cobranca.anos) : null].filter((x): x is VSlide => Boolean(x)); if (!c.length) return sb; const sl = [...sb.slides]; sl.splice(sl.length - 1, 0, ...c); return { ...sb, slides: sl } }
  return withCity(multasPagasStoryboardBase(d), d.year === 0 ? d.period || '' : String(d.year))
}
function multasPagasStoryboardBase(d: PaidDeck): Storyboard {
  const P = d.payers, G = d.gen.total, y = d.year
  if (y === 0 && d.perYear) {
    const Y = d.period || '', PY = d.perYear
    const sl: VSlide[] = [
      { kicker: `${REGIONAL.sigla} • MULTAS PAGAS`, title: `Multas pagas ${Y}`, kpis: [{ value: brl(d.total.value), label: 'Valor recebido no período' }, { value: n(P.empresas), label: 'Empresas' }, { value: n(P.pessoas), label: 'Pessoas físicas' }],
        narration: `Multas pagas de ${Y}: ${brl(d.total.value)} recebidos de ${n(P.empresas)} empresas e ${n(P.pessoas)} pessoas físicas.` },
      { kicker: `RESUMO ${Y}`, title: `${n(P.total)} pagadores distintos no período`,
        table: [['Ano', 'Pagadores', 'Empresas', 'PF', 'Pagamentos', 'Valor pago'], ...PY.map((p) => [String(p.year), n(p.payers.total), n(p.payers.empresas), n(p.payers.pessoas), n(p.total.payments), brl(p.total.value)]), ['TOTAL', n(P.total), n(P.empresas), n(P.pessoas), n(d.total.payments), brl(d.total.value)]],
        narration: 'Por ano: ' + PY.map((p) => `${p.year}, ${n(p.payers.total)} pagadores e ${brl(p.total.value)}`).join('; ') + `. No período, ${brl(d.total.value)}.` },
      { kicker: 'GERADAS × PAGAS', title: `Multas geradas e pagas no mesmo ano — ${Y}`,
        table: [['Ano', 'Geradas', 'Pagas', 'Quitadas', 'Incompleto', '% pagas', 'Valor pago'], ...PY.map((p) => [String(p.year), n(p.gen.generated), n(p.gen.paid), n(p.gen.complete), n(p.gen.incomplete), pc(p.gen.paid, p.gen.generated), brl(p.gen.value)]), ['TOTAL', n(G.generated), n(G.paid), n(G.complete), n(G.incomplete), pc(G.paid, G.generated), brl(G.value)]],
        narration: `No período, das ${n(G.generated)} multas geradas, ${n(G.paid)} foram pagas no próprio ano, somando ${brl(G.value)}.` }]
    if (d.byYear.length > 1) sl.push({ kicker: 'COMPARATIVO ANUAL', title: `Pagamentos de multas por ano (${Y})`,
      bars: d.byYear.map((b) => ({ label: String(b.year), value: b.value, text: brl(b.value) })),
      table: [['Ano', 'Pagamentos', 'Valor pago'], ...d.byYear.map((b) => [String(b.year), n(b.payments), brl(b.value)]), ['TOTAL', n(d.total.payments), brl(d.total.value)]],
      narration: 'Por ano: ' + d.byYear.map((b) => `${b.year}, ${brl(b.value)}`).join('; ') + `. No total, ${brl(d.total.value)}.` })
    sl.push({ kicker: 'ENCERRAMENTO', title: 'Obrigado', narration: 'Obrigado.' })
    return { name: `Multas pagas ${Y}`, fileBase: `Multas_pagas_${Y.replace(/\W/g, '_')}`, slides: sl }
  }
  const slides: VSlide[] = [
    { kicker: `${REGIONAL.sigla} • MULTAS PAGAS`, title: `Multas pagas ${y}`, kpis: [{ value: brl(d.total.value), label: 'Valor recebido' }, { value: n(P.empresas), label: 'Empresas' }, { value: n(P.pessoas), label: 'Pessoas físicas' }],
      narration: `Multas pagas em ${y}: ${brl(d.total.value)} recebidos de ${n(P.empresas)} empresas e ${n(P.pessoas)} pessoas físicas.` },
    { kicker: `RESUMO ${y}`, title: `${n(P.total)} pagadores: ${n(P.empresas)} empresas e ${n(P.pessoas)} pessoas físicas`,
      kpis: [{ value: n(P.empresas), label: 'Empresas (CNPJ)' }, { value: n(P.pessoas), label: 'Pessoas físicas' }, { value: n(d.total.payments), label: 'Pagamentos (parcelas)' }, { value: brl(d.total.value), label: 'Valor recebido' }],
      narration: `Em ${y}, ${n(P.total)} pagadores: ${n(P.empresas)} empresas e ${n(P.pessoas)} pessoas físicas, em ${n(d.total.payments)} pagamentos, somando ${brl(d.total.value)}. Das multas geradas no ano, ${n(G.paid)} de ${n(G.generated)} foram pagas no ano.` },
    { kicker: 'GERADAS × PAGAS', title: `Multas geradas em ${y} e pagas em ${y}`,
      table: [['Tipo', 'Geradas', 'Pagas', 'Quitadas', 'Incompleto', '% pagas', 'Valor pago'], ...d.gen.rows.map((x) => [x.label, n(x.generated), n(x.paid), n(x.complete), n(x.incomplete), pc(x.paid, x.generated), brl(x.value)]), ['TOTAL', n(G.generated), n(G.paid), n(G.complete), n(G.incomplete), pc(G.paid, G.generated), brl(G.value)]],
      narration: `Das ${n(G.generated)} multas geradas em ${y}, ${n(G.paid)} foram pagas no próprio ano: ${n(G.complete)} quitadas e ${n(G.incomplete)} com pagamento incompleto, em parcelamento. Valor pago: ${brl(G.value)}.` }
  ]
  if (d.prev) {
    const pm = d.prev.months
    slides.push({ kicker: 'MÊS A MÊS', title: `Valor pago: ${y} × ${y - 1} (${varTxt(d.total.value, d.prev.total.value)})`,
      table: [['Mês', String(y - 1), String(y), 'Variação'], ...d.months.map((m, i) => [MONTHS[i], brl(pm[i].value), brl(m.value), varTxt(m.value, pm[i].value)]), ['TOTAL', brl(d.prev.total.value), brl(d.total.value), varTxt(d.total.value, d.prev.total.value)]],
      narration: `Comparando mês a mês, ${y} soma ${brl(d.total.value)} contra ${brl(d.prev.total.value)} em ${y - 1}, variação de ${varTxt(d.total.value, d.prev.total.value)}.` })
  }
  if (d.byYear.length > 1) {
    const tot = d.byYear.reduce((a, b) => a + b.value, 0)
    slides.push({ kicker: 'COMPARATIVO ANUAL', title: `Pagamentos de multas por ano (${d.byYear[0].year}–${d.byYear[d.byYear.length - 1].year})`,
      bars: d.byYear.map((b) => ({ label: String(b.year), value: b.value, text: brl(b.value) })),
      table: [['Ano', 'Pagamentos', 'Valor pago'], ...d.byYear.map((b) => [String(b.year), n(b.payments), brl(b.value)]), ['TOTAL', n(d.byYear.reduce((a, b) => a + b.payments, 0)), brl(Math.round(tot * 100) / 100)]],
      narration: 'Por ano: ' + d.byYear.map((b) => `${b.year}, ${brl(b.value)}`).join('; ') + `. No total, ${brl(Math.round(tot * 100) / 100)}.` })
  }
  slides.push({ kicker: 'ENCERRAMENTO', title: 'Obrigado', narration: 'Obrigado.' })
  return { name: `Multas pagas ${y}`, fileBase: `Multas_pagas_${y}`, slides }
}

/** Inadimplência PJ em quadros (navegador, vídeo e reunião): mesmos números do PPTX (`inadDeck.ts`). */
export function inadStoryboard(d: { records: { inspected: string; paidCount: number; paidValue: number; phase: string; parcelamento?: string }[]; totals: { inspected: number; paid: number; value: number; payments: number } }, year: number): Storyboard {
  const t = d.totals, paid = d.records.filter((r) => r.paidCount).sort((a, b) => b.paidValue - a.paidValue)
  const notPaid = d.records.filter((r) => !r.paidCount), ph: Record<string, number> = {}
  for (const r of notPaid) ph[r.phase] = (ph[r.phase] || 0) + 1
  const slides: VSlide[] = [
    { kicker: `${REGIONAL.sigla} • INADIMPLÊNCIA PJ`, title: `Inadimplência PJ ${year}`, kpis: [{ value: n(t.inspected), label: 'Fiscalizados (PJ)' }, { value: n(t.paid), label: 'Pagaram' }, { value: pc(t.paid, t.inspected), label: '% que pagou' }, { value: brl(t.value), label: 'Valor pago' }],
      narration: `Inadimplência de pessoa jurídica em ${year}: dos ${n(t.inspected)} fiscalizados, ${n(t.paid)} pagaram depois da abertura do processo, somando ${brl(t.value)}.` }]
  if (paid.length) slides.push({ kicker: 'QUEM PAGOU', title: `${n(t.paid)} fiscalizados pagaram ${brl(t.value)}`,
    table: [['Fiscalizado', 'Pagamentos', 'Parcelamento', 'Valor pago'], ...paid.slice(0, 12).map((r) => [r.inspected, n(r.paidCount), r.parcelamento || '—', brl(r.paidValue)]), ['TOTAL', n(t.payments), '', brl(t.value)]],
    narration: `Os maiores pagamentos: ${paid.slice(0, 3).map((r) => `${r.inspected}, ${brl(r.paidValue)}`).join('; ')}.` })
  const pr = Object.entries(ph).sort((a, b) => b[1] - a[1])
  if (pr.length) slides.push({ kicker: 'SEM PAGAMENTO', title: `${n(notPaid.length)} fiscalizados sem pagamento, por fase atual`,
    table: [['Fase atual', 'Fiscalizados'], ...pr.slice(0, 12).map(([f, c]) => [f, n(c)]), ['TOTAL', n(notPaid.length)]],
    narration: `${n(notPaid.length)} fiscalizados ainda sem pagamento; a maior parte em ${pr[0][0].toLowerCase()}.` })
  slides.push({ kicker: 'ENCERRAMENTO', title: 'Obrigado', narration: 'Obrigado.' })
  return { name: `Inadimplência PJ ${year}`, fileBase: `Inadimplencia_PJ_${year}`, slides }
}

/** Registro PJ em quadros (navegador, vídeo e reunião): mesmos números do PPTX (`registroPJDeck.ts`). */
export function registroPJStoryboard(d: import('./registroPJ').RegistroData): Storyboard {
  const t = d.totals, ys = d.byYear
  const period = ys.length ? (ys[0].year === ys[ys.length - 1].year ? String(ys[0].year) : `${ys[0].year} a ${ys[ys.length - 1].year}`) : ''
  const slides: VSlide[] = [
    { kicker: `${REGIONAL.sigla} • REGISTRO PJ`, title: `${n(t.fromFisc)} PJ registradas vieram da fiscalização`,
      kpis: [{ value: n(t.opened), label: `Processos abertos (${period})` }, { value: n(t.fromFisc), label: 'PJ registradas vindas por processos de Fiscalização' }, { value: pc(t.fromFisc, t.opened), label: '% registrados' }],
      narration: `De ${period}, foram abertos ${n(t.opened)} processos de Falta de Registro de PJ; ${n(t.fromFisc)} pessoas jurídicas se registraram a partir deles, ${pc(t.fromFisc, t.opened)}.` },
    { kicker: 'POR ANO', title: 'Processos abertos e PJ registradas, por ano',
      bars: ys.map((y) => ({ label: String(y.year), value: y.fromFisc, text: n(y.fromFisc) })),
      table: [['Ano', 'Processos abertos', 'PJ registradas', '%'], ...ys.flatMap((y) => [[String(y.year), n(y.opened), n(y.fromFisc), pc(y.fromFisc, y.opened)], ...(y.ia && y.fiscais ? ([['Projeto IA', y.ia], ['Fiscais', y.fiscais]] as const).map(([l, v]) => [`  ${l}`, n(v.opened), n(v.fromFisc), pc(v.fromFisc, v.opened)]) : [])]), ['TOTAL', n(t.opened), n(t.fromFisc), pc(t.fromFisc, t.opened)]],
      narration: 'Por ano: ' + ys.map((y) => `${y.year}, ${n(y.opened)} processos abertos e ${n(y.fromFisc)} PJ registradas` + (y.ia && y.fiscais ? `, sendo ${n(y.ia.fromFisc)} de processos da IA e ${n(y.fiscais.fromFisc)} dos fiscais` : '')).join('; ') + '.' }]
  const cmp = registroComparativo(d)
  if (cmp) slides.push({ kicker: 'COMPARATIVO COM O TOTAL', title: `Registros de PJ no ${REGIONAL.sigla} × vindos da fiscalização`,
    bars: cmp.rows.map((r) => ({ label: String(r.year), value: r.fromFisc, text: `${n(r.fromFisc)} de ${n(r.registered)}` })),
    table: [['Ano', `Total no ${REGIONAL.sigla}`, 'Da fiscalização', 'Demais', '%'], ...cmp.rows.map((r) => [String(r.year), n(r.registered), n(r.fromFisc), n(r.others), r.pct]), ['TOTAL', n(cmp.total.registered), n(cmp.total.fromFisc), n(cmp.total.others), cmp.total.pct]],
    narration: `Do total de PJ registradas no ${REGIONAL.sigla}, vieram da fiscalização: ` + cmp.rows.map((r) => `${r.year}, ${n(r.fromFisc)} de ${n(r.registered)}, ${r.pct}`).join('; ') + '.' })
  if (d.byFiscal.length) slides.push({ kicker: 'POR FISCAL', title: 'Fiscal do processo que levou ao registro',
    table: [['Fiscal', 'PJ registradas', '%'], ...d.byFiscal.map((f) => [f.fiscal.split(' ')[0], n(f.total), pc(f.total, t.fromFisc)]), ['TOTAL', n(t.fromFisc), '100,0%']],
    narration: 'Por fiscal: ' + d.byFiscal.map((f) => `${f.fiscal.split(' ')[0]}, ${n(f.total)}`).join('; ') + '.' })
  slides.push({ kicker: 'ENCERRAMENTO', title: 'Obrigado', narration: 'Obrigado.' })
  return { name: 'Registro PJ', fileBase: 'Registro_PJ', slides }
}

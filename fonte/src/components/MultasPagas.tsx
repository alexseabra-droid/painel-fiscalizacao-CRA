import { useEffect, useMemo, useRef, useState } from 'react'
import { META_RULES } from '../lib/config'
import * as XLSX from 'xlsx'
import { FINE_TYPES, generatedPaidInYear, ignoredFineTypes, NO_PROCESS, paidInstallments, PAID_GROUPS, paidByCity, paidByFiscalType, paidByMonth, payers, processCityOf, sampleYears, type CityPaidRow } from '../lib/multasPagas'
import { computeMultas, GROUP_LABEL, type MultaRecord } from '../lib/multas'
import type { RawRow } from '../lib/processData'
import { MOTIVE_GROUPS } from '../lib/executiveReport'
import { addReceiptFiles, loadReceipts, receiptsConsulted, receiptSources, type Payment, type SavedReceipts } from '../lib/recebimentos'
import { saveFile } from '../lib/saveFile'
import { comunicadoAoa, computeListaCobranca, conferenciaAoa } from '../lib/listaCobranca'
import { ENVIADOS_EVENT, desfazerUltimoLote, loadEnviados, marcarEnviados, semDuplicar, syncEnviados } from '../lib/cobrancaEnviados'
import { loadOperador, saveOperador } from '../lib/regularizadosMantidos'
import { cobrancaLastYears, cobrancaYear, fmtDate, loadCobranca, parseList, saveCobranca, type Cobranca } from '../lib/cobranca'

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const n = (v: number) => v.toLocaleString('pt-BR')
const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

/** Multas pagas por mês: relatório de recebimentos do SISCAF (mesmo da Inadimplência PJ) + lançamentos manuais. Tudo fica neste navegador. */
/** Dados da apresentação de multas pagas de um ano (aba Multas pagas e Relatórios usam a mesma conta). */
export function paidDeckData(all: Payment[], records: MultaRecord[], year: number, receipts: SavedReceipts | null, rows?: RawRow[]) {
  // Encaminhado para cobrança (lista informada na aba, só deste navegador): ano escolhido ou, em "Todos os anos", o mais recente da lista.
  const cobItems = loadCobranca(), cobYear = year || Math.max(0, ...cobItems.map((c) => Number(c.date.slice(0, 4))))
  const cobranca = cobYear ? { year: cobYear, ...cobrancaYear(cobItems, cobYear), anos: cobrancaLastYears(cobItems, cobYear) } : null
  const installments = paidInstallments(all, year === 0 ? sampleYears(all, records) : [year])
  const byCity = rows ? paidByCity(records, all, year === 0 ? sampleYears(all, records) : [year], processCityOf(rows)) : null
  const m = paidByMonth(all, year)
  const years = sampleYears(all, records).sort((a, b) => a - b)
  const byYear = years.map((y) => { const t = paidByMonth(all, y).total; return { year: y, payers: payers(all, y).total, payments: t.payments, value: t.value } })
  const prev = years.includes(year - 1) ? paidByMonth(all, year - 1) : null
  const label = (g: string) => GROUP_LABEL[g as keyof typeof GROUP_LABEL] || g
  const source = receiptsConsulted(receipts) // data da consulta ao SISCAF (fonte na última lâmina)
  // year = 0: todos os anos da amostra (quadros por ano + total do período)
  const perYear = year === 0 ? years.map((y) => { const pm = paidByMonth(all, y); return { year: y, months: pm.months, total: pm.total, payers: payers(all, y), gen: generatedPaidInYear(records, all, y, label, [...MOTIVE_GROUPS]).total } }) : []
  if (year === 0) {
    const total = perYear.reduce((t, p) => ({ ...t, payments: t.payments + p.total.payments, value: t.value + p.total.value }), { ...m.total, payments: 0, value: 0 })
    const gt = perYear.reduce((t, p) => ({ ...t, generated: t.generated + p.gen.generated, paid: t.paid + p.gen.paid, complete: t.complete + p.gen.complete, incomplete: t.incomplete + p.gen.incomplete, byBaseOnly: t.byBaseOnly + p.gen.byBaseOnly, value: t.value + p.gen.value }), { label: 'Total', generated: 0, paid: 0, complete: 0, incomplete: 0, byBaseOnly: 0, value: 0 })
    return { year: 0, period: years.length ? `${years[0]}–${years[years.length - 1]}` : '', perYear, months: m.months, total, payers: payers(all, years), byYear, prev: null, gen: { rows: [], total: gt }, source, byCity, installments, cobranca }
  }
  return { year, period: String(year), perYear, months: m.months, total: m.total, payers: payers(all, year), byYear, prev, gen: generatedPaidInYear(records, all, year, label, [...MOTIVE_GROUPS]), source, byCity, installments, cobranca }
}

const ALL = 0
const YEAR_COLORS = ['#13315c', '#1b998b', '#c99a2e', '#b23a48', '#6c5b7b', '#3a7ca5', '#7a9e3a', '#8d6e63']
/** Pagadores distintos por mês, uma linha por ano da amostra; o ano escolhido fica em destaque (clique na legenda para escolher). */
function YearsChart({ series, sel, onPick, cut }: { series: { year: number; months: number[]; value: number }[]; sel: number; onPick: (y: number) => void; cut: string }) {
  if (!series.length) return null
  const W = 900, H = 240, L = 40, R = 16, T = 16, B = 28
  const max = Math.max(1, ...series.flatMap((s) => s.months))
  const step = Math.pow(10, Math.floor(Math.log10(max))) / (max / Math.pow(10, Math.floor(Math.log10(max))) > 5 ? 0.5 : max / Math.pow(10, Math.floor(Math.log10(max))) > 2 ? 1 : 2)
  const top = Math.ceil(max / step) * step
  const x = (i: number) => L + (i * (W - L - R)) / 11, y = (v: number) => T + (H - T - B) * (1 - v / top)
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step)
  const ordered = [...series].sort((a, b) => (a.year === sel ? 1 : 0) - (b.year === sel ? 1 : 0))
  return <figure style={{ margin: '4px 0 12px' }}>
    <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 13, marginBottom: 4 }}>
      {series.map((s, i) => <button key={s.year} type="button" onClick={() => onPick(s.year)} style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 0, padding: 0, cursor: 'pointer', fontWeight: s.year === sel ? 700 : 400, color: '#1f2a37' }} title={`Ver só ${s.year}`}>
        <span style={{ width: 18, height: s.year === sel ? 4 : 3, background: YEAR_COLORS[i % YEAR_COLORS.length], display: 'inline-block', borderRadius: 2 }} /><span><strong>{s.year}</strong> · {s.value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span></button>)}
    </div>
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label={`Pagadores distintos por mês, anos ${series.map((s) => s.year).join(', ')}`}>
      {ticks.map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#e5eaf1" /><text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#5b6b7f">{t.toLocaleString('pt-BR')}</text></g>)}
      {MONTHS.map((m, i) => <text key={m} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="#5b6b7f">{m}</text>)}
      {ordered.map((s) => { const i = series.indexOf(s), c = YEAR_COLORS[i % YEAR_COLORS.length], on = s.year === sel, dim = sel !== ALL && !on
        return <g key={s.year} opacity={dim ? 0.45 : 1}>
          <polyline fill="none" stroke={c} strokeWidth={on ? 3 : sel === ALL ? 2.2 : 1.6} points={s.months.map((v, k) => `${x(k)},${y(v)}`).join(' ')} />
          {s.months.map((v, k) => <circle key={k} cx={x(k)} cy={y(v)} r={on ? 3.5 : 2} fill={c}><title>{`${MONTHS[k]}/${s.year}: ${v.toLocaleString('pt-BR')} pagadores`}</title></circle>)}
          {on && s.months.map((v, k) => v ? <text key={'t' + k} x={x(k)} y={y(v) - 8} textAnchor="middle" fontSize="11" fontWeight="700" fill={c}>{v.toLocaleString('pt-BR')}</text> : null)}
        </g> })}
    </svg>
    <figcaption style={{ fontSize: 12, opacity: .75 }}>Pagadores distintos (CPF/CNPJ) por mês, uma linha por ano da amostra; ao lado de cada ano, o valor arrecadado em multas no ano. Clique num ano para destacá-lo.{cut ? ` Último pagamento no relatório: ${cut.split('-').reverse().join('/')} (o mês dessa data ainda está incompleto).` : ''}</figcaption>
  </figure>
}

/** Quadro dos últimos 3 anos encaminhados para cobrança, com soma e média por ano (pedido de 13/12/2026). */
function CobrancaAnos({ items, year }: { items: Cobranca[]; year: number }) {
  const anos = cobrancaLastYears(items, year), inf = anos.filter((a) => a.informed), soma = inf.reduce((x, a) => x + a.total, 0)
  if (!anos.length) return null
  return <div className="fiscal-dashboard-table-wrap" style={{ margin: '0 0 14px' }}><table className="fiscal-dashboard-table"><thead><tr><th>Ano</th><th>Valor encaminhado</th><th>Variação</th></tr></thead><tbody>
    {anos.map((a, i) => { const p = anos[i - 1], v = a.informed && p?.informed && p.total ? (a.total / p.total - 1) * 100 : null
      return <tr key={a.year}><td><strong>{a.year}</strong></td><td className="dashboard-number">{a.informed ? brl(a.total) : 'não informado'}</td><td className="dashboard-number">{v === null ? '—' : `${v >= 0 ? '+' : ''}${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`}</td></tr> })}
    {inf.length > 0 && <><tr style={{ fontWeight: 700, background: '#eef3f8' }}><td>Soma {anos[0].year}–{anos[anos.length - 1].year}</td><td className="dashboard-number">{brl(soma)}</td><td></td></tr>
      <tr style={{ fontWeight: 700, background: '#eef3f8' }}><td>Média por ano</td><td className="dashboard-number">{brl(soma / inf.length)}</td><td></td></tr></>}
  </tbody></table></div>
}

export function MultasPagas({ part = 'pagas', reloadKey, onReceiptsChange, allowExport, rows, extras }: { part?: 'pagas' | 'cobranca' | 'lista'; reloadKey: number; onReceiptsChange: () => void; allowExport: boolean; rows: RawRow[]; extras?: Record<string, string[]> }) {
  const records = useMemo(() => computeMultas(rows, extras).records, [rows, extras])
  const [receipts, setReceipts] = useState<SavedReceipts | null>(null)
  const [note, setNote] = useState('')
  const [pend, setPend] = useState<string[] | null>(null), [opNome, setOpNome] = useState(() => loadOperador()), [nEnv, setNEnv] = useState(() => loadEnviados().length)
  useEffect(() => { const on = () => setNEnv(loadEnviados().length); window.addEventListener(ENVIADOS_EVENT, on); void syncEnviados(); return () => window.removeEventListener(ENVIADOS_EVENT, on) }, [])
  const [year, setYear] = useState<number>(ALL)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { void loadReceipts().then(setReceipts) }, [reloadKey])
  useEffect(() => { setCob(loadCobranca()) }, [reloadKey])
  // Encaminhado para cobrança (CI ao Financeiro): lista informada pela coordenação, guardada só neste navegador.
  const [cob, setCob] = useState<Cobranca[]>(() => loadCobranca())
  const [cobEdit, setCobEdit] = useState<string | null>(null)
  const cobYears = useMemo(() => [...new Set(cob.map((c) => Number(c.date.slice(0, 4))))].sort((a, b) => b - a), [cob])

  const all = useMemo(() => receipts?.payments || [], [receipts])
  const lista = useMemo(() => computeListaCobranca(records, all, (g) => GROUP_LABEL[g as keyof typeof GROUP_LABEL] || g), [records, all])
  const { novos: novosLista, repetidos: repetidosLista } = useMemo(() => semDuplicar([...lista.encaminhar, ...lista.conferir]), [lista, nEnv]) // eslint-disable-line react-hooks/exhaustive-deps
  const naoPagosCount = { conferir: novosLista.filter((x) => lista.conferir.some((y) => y.number === x.number)).length }
  const years = useMemo(() => sampleYears(all, records), [all, records])
  const sel = year === ALL || years.includes(year) ? year : ALL
  const one = sel === ALL ? years[0] ?? new Date().getFullYear() : sel // ano usado na apresentação e nos quadros de um ano só
  const isAll = sel === ALL
  const yearsSel = useMemo(() => (isAll ? years : [sel]), [isAll, years, sel])
  const label = isAll ? (years.length ? `${years[years.length - 1]}–${years[0]}` : '') : String(sel)
  const who = useMemo(() => payers(all, yearsSel), [all, yearsSel])
  const byFiscal = useMemo(() => paidByFiscalType(records, all, yearsSel), [records, all, yearsSel])
  const cityOf = useMemo(() => processCityOf(rows), [rows])
  const byCity = useMemo(() => paidByCity(records, all, yearsSel, cityOf), [records, all, yearsSel, cityOf])
  const cityRows = [...byCity.top.map((r, i) => ({ ...r, rank: String(i + 1) })), ...[byCity.others, byCity.noCity, byCity.noProcess].filter((r): r is CityPaidRow => Boolean(r)).map((r) => ({ ...r, rank: '' }))]
  const data = useMemo(() => paidByMonth(all, one), [all, one])
  const inst = useMemo(() => paidInstallments(all, yearsSel), [all, yearsSel])
  const perYear = useMemo(() => years.map((y) => ({ year: y, m: paidByMonth(all, y), who: payers(all, y), gen: generatedPaidInYear(records, all, y, (g) => GROUP_LABEL[g as keyof typeof GROUP_LABEL] || g, [...MOTIVE_GROUPS]).total })), [all, years, records])
  const series = useMemo(() => perYear.map((p) => ({ year: p.year, months: p.m.months.map((m) => m.cnpjs), value: p.m.total.value })), [perYear])
  // Multas geradas: 1º Auto de Infração no ano (mesma regra do quadro geradas × pagas). Canceladas ficam de fora até haver relatório próprio do SISCAF.
  const aiYear = (r: (typeof records)[number]) => { const ds = r.ai.map((a) => a.date).filter((d): d is Date => Boolean(d)).sort((a, b) => a.getTime() - b.getTime()); return ds[0]?.getFullYear() ?? null }
  const activeOf = (ys: number[]) => { const rs = records.filter((r) => ys.includes(aiYear(r) ?? -1)); return { total: rs.length } }
  const act = activeOf(yearsSel)
  const sumPay = perYear.reduce((s, p) => s + p.m.total.payments, 0), sumVal = perYear.reduce((s, p) => s + p.m.total.value, 0)
  const groups = PAID_GROUPS.filter((g) => data.total.byGroup[g] > 0)
  const gen = useMemo(() => generatedPaidInYear(records, all, one, (g) => GROUP_LABEL[g as keyof typeof GROUP_LABEL] || g, [...MOTIVE_GROUPS]), [records, all, one])
  async function exportPptx() {
    try {
      const { buildMultasPagasDeck } = await import('../lib/multasPagasDeck')
      const saved = await saveFile(`Multas_pagas_${isAll ? label : sel}.pptx`, await buildMultasPagasDeck(paidDeckData(all, records, isAll ? 0 : sel, receipts, rows)))
      setNote(saved.ok ? 'Apresentação gerada.' : saved.message)
    } catch (e) { setNote(e instanceof Error ? e.message : 'Não foi possível gerar a apresentação.') }
  }

  async function upload(list: FileList | null) {
    if (!list?.length) return
    const r = await addReceiptFiles(Array.from(list))
    if (r.added) { setReceipts(r.data); onReceiptsChange() }
    setNote([r.added ? `${r.added} relatório(s) incluído(s); em uso ${n(r.data?.payments.length || 0)} pagamentos sem repetição.${r.stored ? '' : ' Não foi possível guardar neste navegador.'}` : '', ...r.errors].filter(Boolean).join(' '))
    if (input.current) input.current.value = ''
  }
  const cobY = part === 'cobranca' || isAll ? cobYears[0] ?? new Date().getFullYear() : sel
  const cobData = cobrancaYear(cob, cobY)
  const cobAoa = () => [['Encaminhamento', 'Data do envio', 'Valor (R$)'], ...cobData.list.map((c) => [c.text, fmtDate(c.date), c.value]), [`Total encaminhado para cobrança em ${cobY}`, '', cobData.total]]
  function saveCob() {
    const { items, ignored } = parseList(cobEdit || '')
    const ok = saveCobranca(items); setCob(items); setCobEdit(null)
    setNote(`${items.length} encaminhamento(s) guardado(s)${ok ? '' : ' (não foi possível guardar neste navegador)'}.${ignored.length ? ` Linhas sem data ou valor, ignoradas: ${ignored.join(' • ')}` : ''}`)
  }
  const instAoa = () => [['Forma de pagamento', 'Pagadores (CPF/CNPJ)', 'Multas (débitos)', 'Parcelas recebidas', 'Valor recebido (R$)', 'A creditar no cartão (R$)', 'Considerado pago (R$)'],
    ...[...inst.rows, inst.total].map((r) => [r.label, r.payers, r.plans, r.parcels, r.value, r.cardToReceive, Math.round((r.value + r.cardToReceive) * 100) / 100]), [],
    ['Parcelamentos (CPF/CNPJ)', 'Tipo de multa', 'Situação', 'Parcelas pagas', 'Nº de parcelas', 'Valor recebido (R$)', 'A creditar no cartão (R$)'],
    ...inst.plans.filter((x) => x.total > 1).map((x) => [x.payer, x.tipo, x.text, x.paid, x.total, x.value, x.cardToReceive])]
  async function exportCobranca() {
    const L = computeListaCobranca(records, all, (g) => GROUP_LABEL[g as keyof typeof GROUP_LABEL] || g)
    const wb = XLSX.utils.book_new()
    type Rows = Parameters<typeof comunicadoAoa>[0]
    const sheet = (name: string, aoa: unknown[][], widths: number[], total = false) => {
      const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = widths.map((wch) => ({ wch }))
      if (total) { const last = aoa.length + 1; XLSX.utils.sheet_add_aoa(ws, [['', '', '', '', 'Total:', '', '', '']], { origin: `A${last}` }); ws[`F${last}`] = { t: 'n', f: `SUM(F2:F${Math.max(2, aoa.length)})`, z: '"R$" #,##0.00' }; ws['!ref'] = `A1:H${last}` }
      XLSX.utils.book_append_sheet(wb, ws, name)
    }
    const COM = [14, 44, 20, 16, 16, 16, 16, 44], CONF = [14, 24, 16, 18, 44, 14, 14, 14, 18, 14, 30]
    const comunicado = (name: string, rows: Rows, total = false) => sheet(name, comunicadoAoa(rows), COM, total)
    const conferencia = (name: string, rows: Rows) => sheet(name, conferenciaAoa(rows), CONF)
    const todos = [...L.encaminhar, ...L.conferir], { novos, repetidos } = semDuplicar(todos)
    comunicado('Comunicado - encaminhar', novos, true); conferencia('Conferencia (interno)', novos)
    sheet('Ja encaminhados - nao repetir', comunicadoAoa(repetidos).map((r, i) => [...r, i === 0 ? 'Encaminhado em' : repetidos[i - 1].enviadoEm, i === 0 ? 'Encaminhado por' : repetidos[i - 1].enviadoPor]), [...COM, 16, 18]); conferencia('Ja pagos - nao encaminhar', L.jaPagos)
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Lista para o Financeiro - multas de processos em Notificação de Débito'], [`Gerada em ${new Date().toLocaleDateString('pt-BR')} • consulta aos recebimentos do SISCAF: ${receiptsConsulted(receipts) || 'relatório não carregado'}`], [],
      ['Comunicado - encaminhar', `${novos.length} processo(s) NOVOS, sem multa quitada e ainda não encaminhados: ${novos.filter((x) => L.encaminhar.some((y) => y.number === x.number)).length} sem nenhum pagamento localizado e ${novos.filter((x) => L.conferir.some((y) => y.number === x.number)).length} com parcelamento incompleto (ver aba Conferencia; conferir o saldo no SISCAF). Layout do Comunicado ao Financeiro; preencher Valor e Data de vencimento da multa, que não constam na base.`],
      ['Ja encaminhados - nao repetir', `${repetidos.length} processo(s) não pagos que JÁ foram encaminhados em listas anteriores (controle pelo número do processo): não enviar de novo.`],
      ['Ja pagos - nao encaminhar', `${L.jaPagos.length} processo(s) com multa quitada (andamento MULTA PAGA ou pagamento localizado).`], [],
      ['Observações'], ['O valor da multa não consta na base de andamentos: preencher a coluna "Valor da multa (R$)" antes de enviar.'],
      ['O cruzamento é pelo CNPJ/CPF do fiscalizado (o relatório de recebimentos não informa a qual Auto de Infração o pagamento se refere): conferir no SISCAF antes de cobrar.'],
      ['Preencher "Checado por" e "Data da checagem" em cada linha conferida. Depois de enviar ao Financeiro, marque a lista como encaminhada no painel para não repetir.'], ...(L.semRecebimentos ? [['ATENÇÃO: o relatório de recebimentos não estava carregado; nenhum pagamento foi cruzado.']] : [])]), 'Leia-me')
    const saved = await saveFile(`Lista_para_o_Financeiro_${new Date().toISOString().slice(0, 10)}.xlsx`, XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer)
    setNote(saved.ok ? `Lista gerada: ${novos.length} novos para encaminhar, ${repetidos.length} já encaminhados antes (fora da lista), ${L.jaPagos.length} já pagos.` : saved.message)
    if (saved.ok) setPend(novos.map((x) => x.number))
  }

  async function exportXlsx() {
    if (isAll) {
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Ano', 'Pagadores (CPF/CNPJ)', 'Empresas', 'Pessoas físicas', 'Pagamentos (parcelas)', 'Valor arrecadado (R$)'], ...perYear.map((p) => [p.year, p.who.total, p.who.empresas, p.who.pessoas, p.m.total.payments, p.m.total.value]), [`Total ${label}`, who.total, who.empresas, who.pessoas, sumPay, sumVal]]), 'Pagas por ano')
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Ano', 'Geradas no ano', 'Pagas no ano', 'Quitadas', 'Pagamento incompleto (parcelado)', 'Pagas só pelo andamento', '% pagas', 'Valor pago (R$)'], ...perYear.map((p) => [p.year, p.gen.generated, p.gen.paid, p.gen.complete, p.gen.incomplete, p.gen.byBaseOnly, p.gen.generated ? p.gen.paid / p.gen.generated : 0, p.gen.value])]), 'Geradas x pagas por ano')
      for (const p of perYear) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Mês', 'Pagadores (CPF/CNPJ)', 'Pagamentos (parcelas)', 'Valor (R$)'], ...p.m.months.map((m, i) => [`${MONTHS[i]}/${p.year}`, m.cnpjs, m.payments, m.value]), [`Total ${p.year} (distintos no ano)`, p.m.total.cnpjs, p.m.total.payments, p.m.total.value]]), `Mes a mes ${p.year}`)
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['#', 'Município', 'Pagadores (CPF/CNPJ)', 'Pagamentos (parcelas)', 'Valor pago (R$)'], ...cityRows.map((r) => [r.rank, r.city, r.payers, r.payments, r.value]), ['', 'Total', byCity.total.payers, byCity.total.payments, byCity.total.value]]), 'Por municipio')
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(instAoa()), 'Parcelamentos')
      if (cobData.list.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(cobAoa()), `Cobranca ${cobY}`)
      const saved = await saveFile(`Multas_pagas_${label}.xlsx`, XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer)
      setNote(saved.ok ? 'Planilha gerada.' : saved.message); return
    }
    const head = ['Mês', 'Pagadores (CPF/CNPJ)', ...groups, 'Pagamentos (parcelas)', 'Valor (R$)']
    const row = (m: typeof data.total, label: string) => [label, m.cnpjs, ...groups.map((g) => m.byGroup[g]), m.payments, m.value]
    const ws = XLSX.utils.aoa_to_sheet([head, ...data.months.map((m, i) => row(m, `${MONTHS[i]}/${one}`)), row(data.total, `Total ${one} (CNPJs distintos)`)])
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, `Pagas por mes ${one}`)
    const ws2 = XLSX.utils.aoa_to_sheet([['Tipo de processo', `Geradas em ${one}`, `Pagas em ${one}`, 'Quitadas', 'Pagamento incompleto (parcelado)', 'Pagas só pelo andamento', '% pagas', `Valor pago em ${one} (R$)`], ...[...gen.rows, gen.total].map((x) => [x.label, x.generated, x.paid, x.complete, x.incomplete, x.byBaseOnly, x.generated ? x.paid / x.generated : 0, x.value])])
    XLSX.utils.book_append_sheet(wb, ws2, `Geradas x pagas ${one}`)
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['#', 'Município', 'Pagadores (CPF/CNPJ)', 'Pagamentos (parcelas)', 'Valor pago (R$)'], ...cityRows.map((r) => [r.rank, r.city, r.payers, r.payments, r.value]), ['', 'Total', byCity.total.payers, byCity.total.payments, byCity.total.value]]), `Por municipio ${one}`)
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(instAoa()), 'Parcelamentos')
      if (cobData.list.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(cobAoa()), `Cobranca ${cobY}`)
    const saved = await saveFile(`Multas_pagas_por_mes_${one}.xlsx`, XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer)
    setNote(saved.ok ? 'Planilha gerada.' : saved.message)
  }

  return <div className="fiscal-dashboard">
    {part === 'pagas' && <>
    <div className="section-heading compact"><div><p className="eyebrow">MULTAS PAGAS</p><h3>Multas pagas por mês e geradas × pagas no ano</h3>
      <p>Pelo Relatório de Recebimentos Analítico do SISCAF (o mesmo da aba Inadimplência PJ). Conta a data do pagamento; estornos não entram. Fica guardado só neste navegador.</p>
      {META_RULES && <details style={{ fontSize: 13, margin: '4px 0 0' }}><summary>Tipos de débito considerados multa ({FINE_TYPES.length})</summary><ul style={{ margin: '6px 0', paddingLeft: 18 }}>{FINE_TYPES.map((t) => <li key={t}>{t}</li>)}</ul></details>}
      {ignoredFineTypes(all).length > 0 && <p style={{ fontSize: 13, color: '#8a5a00', margin: '4px 0 0' }}>Fora da conta (não estão na lista de multas da fiscalização): {ignoredFineTypes(all).join('; ')}.</p>}</div></div>
    <p style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', margin: '0 0 12px' }}>
      <button className="secondary-button" onClick={() => input.current?.click()}>{receipts ? 'Incluir mais relatórios' : 'Carregar relatórios de recebimentos'}</button>
      <input ref={input} type="file" multiple accept=".xlsx,.xls" hidden onChange={(e) => void upload(e.target.files)} />
      <span style={{ fontSize: 13 }}>{receipts ? `Em uso: ${receiptSources(receipts).length > 1 ? `${receiptSources(receipts).length} relatórios` : receipts.fileName}${receipts.generatedAt ? ` (gerado em ${receipts.generatedAt})` : ''} · ${n(receipts.payments.length)} pagamentos${receiptSources(receipts).length > 1 ? ' sem repetição' : ''} · gerencie na aba Bases` : 'Nenhum relatório carregado. Pode incluir mais de um.'}</span>
      <label style={{ marginLeft: 'auto' }}>Ano: <select value={sel} onChange={(e) => setYear(Number(e.target.value))}><option value={ALL}>Todos os anos</option>{years.map((y) => <option key={y} value={y}>{y}</option>)}</select></label>
      {allowExport && <button className="primary-button" onClick={() => void exportPptx()}>Gerar apresentação (PPTX)</button>}
      {allowExport && <button className="secondary-button" onClick={() => void exportXlsx()}>Baixar quadros (Excel)</button>}
</p>


    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '0 0 12px' }}>
      {[[`Pagadores ${isAll ? `de ${label}` : `em ${sel}`} (CPF/CNPJ)`, n(who.total)], ['Empresas (CNPJ)', n(who.empresas)], ['Pessoas físicas (CPF)', n(who.pessoas)], ['Municípios com multas pagas', n(byCity.cities)], ['Pagamentos (parcelas)', n(isAll ? sumPay : data.total.payments)], [isAll ? `Valor recebido ${label}` : 'Valor recebido', brl(isAll ? sumVal : data.total.value)], ...(inst.total.cardToReceive ? [['A creditar no cartão (considerado pago)', brl(inst.total.cardToReceive)]] : [])].map(([l, v]) =>
        <div key={l} style={{ flex: '1 1 180px', padding: '10px 14px', border: '1px solid #cfd8e6', borderRadius: 10, background: '#fff' }}><small style={{ display: 'block', opacity: .7 }}>{l}</small><strong style={{ fontSize: 22 }}>{v}</strong></div>)}
    </div>
    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '0 0 12px' }}>
      {[[`Multas geradas ${isAll ? label : `em ${sel}`} (Auto de Infração)`, act.total, '#cfd8e6']].map(([l, v, b]) =>
        <div key={String(l)} style={{ flex: '1 1 220px', padding: '10px 14px', border: `1px solid ${b}`, borderRadius: 10, background: '#fff' }}><small style={{ display: 'block', opacity: .7 }}>{l}</small><strong style={{ fontSize: 22 }}>{n(Number(v))}</strong></div>)}
    </div>

    </>}
    {part === 'lista' && <>
      <div className="section-heading compact"><div><p className="eyebrow">COBRANÇA ADMINISTRATIVA</p><h3>Lista para o Financeiro</h3>
        <p>Processos em <b>Notificação de Débito</b> com Auto de Infração e sem multa quitada, no formato do Comunicado ao Financeiro. Cruza os pagamentos de multa do Relatório de Recebimentos Analítico (por CNPJ/CPF, depois do 1º AI). Processos <b>já encaminhados</b> em listas anteriores não se repetem (controle pelo número do processo). Valor e vencimento da multa não constam na base: preencha na planilha.</p></div></div>
      {!receipts && <p role="status" style={{ color: '#b42318', fontSize: 14 }}>Relatório de recebimentos não carregado (aba Bases): nenhum pagamento será cruzado e todos os processos aparecem como não pagos.</p>}
      <p style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', margin: '0 0 12px' }}>
        {allowExport && <button className="primary-button" onClick={() => void exportCobranca()} disabled={!novosLista.length && !repetidosLista.length}>Baixar lista para o Financeiro (Excel)</button>}
        <span style={{ fontSize: 14 }}><b>{novosLista.length.toLocaleString('pt-BR')}</b> novo(s) a encaminhar{naoPagosCount.conferir ? ` (${naoPagosCount.conferir} com parcelamento incompleto)` : ''} • {repetidosLista.length.toLocaleString('pt-BR')} já encaminhado(s) antes • {lista.jaPagos.length.toLocaleString('pt-BR')} já pago(s)</span></p>
    {allowExport && (pend?.length || nEnv > 0) ? <div style={{ margin: '0 0 12px', padding: '10px 12px', border: '1px solid #cfd8e6', borderRadius: 10, background: '#f4f7fb', fontSize: 14 }}>
      {pend?.length ? <form style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }} onSubmit={(e) => { e.preventDefault(); if (opNome.trim()) saveOperador(opNome); const k = marcarEnviados(pend, opNome); setNote(`${k} processo(s) registrados como encaminhados hoje: não entram mais nas próximas listas.`); setPend(null) }}>
        <span style={{ flex: '1 1 260px' }}><b>Você enviou esta lista ao Financeiro?</b> Registre os {pend.length} processo(s) como encaminhados para não repetir na próxima.</span>
        <label style={{ display: 'flex', flexDirection: 'column', fontSize: 12, gap: 2 }}>Quem encaminhou<input value={opNome} onChange={(e) => setOpNome(e.target.value)} placeholder="Seu nome" /></label>
        <button type="submit" className="primary-button">Marcar como encaminhados</button><button type="button" className="ghost-button" onClick={() => setPend(null)}>Ainda não enviei</button></form> : null}
      {nEnv > 0 && <p style={{ margin: pend?.length ? '8px 0 0' : 0 }}>Controle de encaminhados: <b>{nEnv.toLocaleString('pt-BR')}</b> processo(s) já enviados ao Financeiro (a lista não os repete). <button type="button" className="ghost-button" onClick={() => { const k = desfazerUltimoLote(); setNote(`${k} processo(s) do último lote voltaram a poder entrar na lista.`) }}>Desfazer o último lote</button></p>}
    </div> : null}
      {novosLista.length > 0 ? <div className="fiscal-dashboard-table-wrap"><table className="fiscal-dashboard-table"><thead><tr><th>Nº do PAF</th><th>Nome/Razão Social</th><th>CPF/CNPJ</th><th>Nº do AI</th><th>Emissão do AI</th><th>Tipo de infração</th><th>Situação</th></tr></thead>
        <tbody>{novosLista.map((r) => <tr key={r.number}><td>{r.number}</td><td>{r.inspected}</td><td>{r.cnpj}</td><td>{r.aiNumber || '—'}</td><td>{r.aiDate ? r.aiDate.toLocaleDateString('pt-BR') : '—'}</td><td>{r.motive}</td><td>{r.situacao}</td></tr>)}</tbody></table></div>
        : <p style={{ fontSize: 14, opacity: .8 }}>Nenhum processo novo a encaminhar com as bases carregadas.</p>}
      {novosLista.length > 0 && !novosLista.some((r) => r.aiNumber) && <p style={{ fontSize: 13, opacity: .8 }}>O nº do Auto de Infração vem da Relação de Processos ou das Informações de Processos (coluna “Nº do Auto de Infração”/NumeroUltimoAutoInfracao). Carregue uma delas em Bases para preenchê-lo.</p>}
    </>}
    {part === 'cobranca' && <><div className="section-heading compact"><div><p className="eyebrow">COBRANÇA</p><h3>Multas encaminhadas para cobrança</h3><p>Comunicações internas (CI) ao Financeiro, informadas pela coordenação; não vêm das bases.</p></div></div><CobrancaAnos items={cob} year={cobY} /></>}
    {part === 'cobranca' && <section style={{ margin: '0 0 14px', padding: '12px 14px', border: '1px solid #cfd8e6', borderRadius: 10, background: '#fff' }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <h4 style={{ margin: 0 }}>Multas PJ encaminhadas para cobrança em {cobY}</h4>
        {cobData.list.length > 0 && <strong style={{ fontSize: 22 }}>{brl(cobData.total)}</strong>}
        <button className="secondary-button" style={{ marginLeft: 'auto' }} onClick={() => setCobEdit(cobEdit === null ? cob.map((c) => `${c.text} - ${c.value < 0 ? `(${c.value.toLocaleString('pt-BR', { minimumFractionDigits: 2 }).replace('-', '')})` : brl(c.value)}`).join('\n') : null)}>{cobEdit === null ? (cob.length ? 'Editar lista' : 'Informar encaminhamentos') : 'Cancelar'}</button>
      </div>
      {cobEdit !== null ? <div style={{ marginTop: 8 }}>
        <p style={{ fontSize: 13, margin: '0 0 6px' }}>Cole uma linha por encaminhamento, com a data e o valor. Exemplo: <em>CI Nº. 4 - Janeiro 2026 - enviado em 29/01/2026 - R$ 209.842,77</em>. Valor entre parênteses = retirada (diminui o total). Fica guardado só neste navegador.</p>
        <textarea value={cobEdit} onChange={(e) => setCobEdit(e.target.value)} rows={10} style={{ width: '100%', fontFamily: 'inherit', fontSize: 13 }} />
        <button className="primary-button" onClick={saveCob}>Salvar lista</button>
      </div> : cobData.list.length ? <>
        <p style={{ fontSize: 12, opacity: .75, margin: '6px 0 0' }}>Comunicações internas (CI) ao Financeiro, informadas pela coordenação; não vêm das bases.{cobYears.length > 1 ? ` Outros anos na lista: ${cobYears.filter((y) => y !== cobY).join(', ')} (escolha o ano acima).` : ''}</p>
      </> : <p style={{ fontSize: 13, margin: '6px 0 0' }}>Nenhum encaminhamento informado para {cobY}.</p>}
    </section>}

    {part === 'pagas' && <>
    <YearsChart series={series} sel={sel} onPick={setYear} cut={all.reduce((m, p) => (p.date > m ? p.date : m), '')} />

    {isAll ? <div className="fiscal-dashboard-table-wrap"><table className="fiscal-dashboard-table"><thead><tr><th>Ano</th><th>Pagadores (CPF/CNPJ)</th><th>Empresas</th><th>Pessoas físicas</th><th>Pagamentos (parcelas)</th><th>Valor arrecadado</th></tr></thead><tbody>
      {perYear.map((p) => <tr key={p.year} style={{ cursor: 'pointer' }} onClick={() => setYear(p.year)} title={`Ver ${p.year}`}><td><strong>{p.year}</strong></td><td className="dashboard-number"><strong>{n(p.who.total)}</strong></td><td className="dashboard-number">{n(p.who.empresas)}</td><td className="dashboard-number">{n(p.who.pessoas)}</td><td className="dashboard-number">{n(p.m.total.payments)}</td><td className="dashboard-number">{brl(p.m.total.value)}</td></tr>)}
      <tr style={{ fontWeight: 700, background: '#eef3f8' }}><td>Total {label}</td><td className="dashboard-number">{n(who.total)}</td><td className="dashboard-number">{n(who.empresas)}</td><td className="dashboard-number">{n(who.pessoas)}</td><td className="dashboard-number">{n(sumPay)}</td><td className="dashboard-number">{brl(sumVal)}</td></tr>
    </tbody></table></div> : <>
    <div className="fiscal-dashboard-table-wrap"><table className="fiscal-dashboard-table"><thead><tr><th>Mês</th><th>Pagadores (CPF/CNPJ)</th>{groups.map((g) => <th key={g}>{g}</th>)}</tr></thead><tbody>
      {data.months.map((m, i) => <tr key={m.month}><td><strong>{MONTHS[i]}/{one}</strong></td><td className="dashboard-number"><strong>{n(m.cnpjs)}</strong></td>{groups.map((g) => <td key={g} className="dashboard-number">{m.byGroup[g] ? n(m.byGroup[g]) : '—'}</td>)}</tr>)}
      <tr style={{ fontWeight: 700, background: '#eef3f8' }}><td>Total no ano</td><td className="dashboard-number">{n(data.total.cnpjs)}</td>{groups.map((g) => <td key={g} className="dashboard-number">{n(data.total.byGroup[g])}</td>)}</tr>
    </tbody></table></div>

    </>}
    <p style={{ fontSize: 13 }}>Empresas: CNPJ agrupado pela raiz (matriz e filiais = 1 empresa){who.cnpjs !== who.empresas ? ` — ${n(who.cnpjs)} CNPJs são de ${n(who.empresas)} empresas` : ''}. Cada CNPJ/CPF conta uma vez por mês, mesmo pagando várias parcelas; no total, uma vez no período (por isso o total é menor que a soma das linhas).</p>

    {isAll ? <>
    <h4 style={{ margin: '16px 0 6px' }}>Multas geradas × pagas no mesmo ano, por ano</h4>
    <div className="fiscal-dashboard-table-wrap"><table className="fiscal-dashboard-table"><thead><tr><th>Ano</th><th>Geradas no ano</th><th>Pagas no ano</th><th>Quitadas</th><th>Pagamento incompleto (parcelado)</th><th>Pagas só pelo andamento</th><th>% pagas</th><th>Valor pago</th></tr></thead><tbody>
      {[...perYear.map((p) => ({ ...p.gen, label: String(p.year)})), perYear.reduce((t, p) => ({ label: t.label, generated: t.generated + p.gen.generated, paid: t.paid + p.gen.paid, complete: t.complete + p.gen.complete, incomplete: t.incomplete + p.gen.incomplete, byBaseOnly: t.byBaseOnly + p.gen.byBaseOnly, value: t.value + p.gen.value }), { label: `Total ${label}`, generated: 0, paid: 0, complete: 0, incomplete: 0, byBaseOnly: 0, value: 0 })].map((x) => <tr key={x.label} style={x.label.startsWith('Total') ? { fontWeight: 700, background: '#eef3f8' } : undefined}><td><strong>{x.label}</strong></td><td className="dashboard-number">{n(x.generated)}</td><td className="dashboard-number">{n(x.paid)}</td><td className="dashboard-number">{n(x.complete)}</td><td className="dashboard-number">{n(x.incomplete)}</td><td className="dashboard-number">{n(x.byBaseOnly)}</td><td className="dashboard-number">{x.generated ? (x.paid / x.generated * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%' : '—'}</td><td className="dashboard-number">{brl(x.value)}</td></tr>)}
    </tbody></table></div>
    <p style={{ fontSize: 13 }}>Cada linha: multas com o primeiro Auto de Infração no ano × pagas no mesmo ano (multa daquele ano). Escolha um ano para ver por tipo de processo.</p>
    </> : <>
    <h4 style={{ margin: '16px 0 6px' }}>Multas geradas em {one} × pagas em {one}</h4>
    <div className="fiscal-dashboard-table-wrap"><table className="fiscal-dashboard-table"><thead><tr><th>Tipo de processo</th><th>Geradas em {one}</th><th>Pagas em {one}</th><th>Quitadas</th><th>Pagamento incompleto (parcelado)</th><th>Pagas só pelo andamento</th><th>% pagas</th><th>Valor pago em {one}</th></tr></thead><tbody>
      {[...gen.rows, gen.total].map((x) => <tr key={x.label} style={x.label === 'Total' ? { fontWeight: 700, background: '#eef3f8' } : undefined}><td><strong>{x.label}</strong></td><td className="dashboard-number">{n(x.generated)}</td><td className="dashboard-number">{n(x.paid)}</td><td className="dashboard-number">{n(x.complete)}</td><td className="dashboard-number" style={x.incomplete ? { color: '#b45309', fontWeight: 700 } : undefined}>{n(x.incomplete)}</td><td className="dashboard-number">{n(x.byBaseOnly)}</td><td className="dashboard-number">{x.generated ? (x.paid / x.generated * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%' : '—'}</td><td className="dashboard-number">{brl(x.value)}</td></tr>)}
    </tbody></table></div>
    <p style={{ fontSize: 13 }}>Geradas: processos com o primeiro Auto de Infração em {one} (base de andamentos). Pagas: o CNPJ/CPF do processo pagou em {one} multa lançada em {one} (relatório de recebimentos) ou o processo tem "MULTA PAGA" em {one}. Quitadas: parcela única, última parcela paga ou parcelado no cartão de crédito (considerado pago). Pagamento incompleto: boleto parcelado em andamento (ex.: 3/10), o valor pago é parcial. "Só pelo andamento": sem pagamento no relatório, por isso sem valor.</p>

    </>}
    <h4 style={{ margin: '16px 0 6px' }}>Parcelamentos ({label})</h4>
    <div className="fiscal-dashboard-table-wrap"><table className="fiscal-dashboard-table"><thead><tr><th>Forma de pagamento</th><th>Pagadores (CPF/CNPJ)</th><th>Multas (débitos)</th><th>Parcelas recebidas</th><th>Valor recebido</th><th>A creditar no cartão</th><th>Considerado pago</th></tr></thead><tbody>
      {[...inst.rows, inst.total].map((r) => <tr key={r.label} style={r.label === 'Total' ? { fontWeight: 700, background: '#eef3f8' } : undefined}><td><strong>{r.label}</strong></td><td className="dashboard-number">{n(r.payers)}</td><td className="dashboard-number">{n(r.plans)}</td><td className="dashboard-number">{n(r.parcels)}</td><td className="dashboard-number">{brl(r.value)}</td><td className="dashboard-number">{r.cardToReceive ? brl(r.cardToReceive) : '—'}</td><td className="dashboard-number">{brl(r.value + r.cardToReceive)}</td></tr>)}
    </tbody></table></div>
    {(() => { const pays = isAll ? sumPay : data.total.payments, val = isAll ? sumVal : data.total.value, ok = inst.total.parcels === pays && Math.abs(inst.total.value - val) < 0.01
      return <p style={{ fontSize: 13, fontWeight: 700, color: ok ? '#0b7d4e' : '#b42318' }}>{ok ? `✓ Conferido: Parcelamentos (${label}) = Pagamentos (${label}): ${n(pays)} pagamentos (parcelas) e ${brl(val)}.` : `Atenção: Parcelamentos (${n(inst.total.parcels)} parcelas, ${brl(inst.total.value)}) diferem dos Pagamentos (${n(pays)}, ${brl(val)}) em ${label}.`}</p> })()}
    <p style={{ fontSize: 13 }}>Boleto: conta só as parcelas já recebidas (ex.: 3 de 10). Cartão de crédito parcelado: considerado pago; as parcelas que ainda não aparecem no relatório entram em "A creditar no cartão" pela média das parcelas do mesmo parcelamento. Os demais quadros mostram só o valor recebido.</p>
    <h4 style={{ margin: '16px 0 6px' }}>Multas pagas por fiscal e tipo de processo ({label})</h4>
    <div className="fiscal-dashboard-table-wrap"><table className="fiscal-dashboard-table"><thead><tr><th>Fiscal</th>{MOTIVE_GROUPS.map((g) => <th key={g}>{GROUP_LABEL[g]}</th>)}<th>Total de pagadores</th><th>Valor pago</th></tr></thead><tbody>
      {byFiscal.fiscals.map((f) => <tr key={f}><td><strong>{f}</strong></td>{MOTIVE_GROUPS.map((g) => <td key={g} className="dashboard-number">{f === NO_PROCESS ? '—' : n(byFiscal.cell(f, g).payers)}</td>)}<td className="dashboard-number"><strong>{n(byFiscal.fiscalTotal(f).payers)}</strong></td><td className="dashboard-number">{brl(byFiscal.fiscalTotal(f).value)}</td></tr>)}
      <tr style={{ fontWeight: 700, background: '#eef3f8' }}><td>Total</td>{MOTIVE_GROUPS.map((g) => <td key={g} className="dashboard-number">{n(byFiscal.groupTotal(g))}</td>)}<td className="dashboard-number">{n(byFiscal.total.payers)}</td><td className="dashboard-number">{brl(byFiscal.total.value)}</td></tr>
    </tbody></table></div>
    <p style={{ fontSize: 13 }}>Pagamentos de multa do relatório de recebimentos do SISCAF em {label} (os mesmos dos quadros acima), cruzados pelo CPF/CNPJ com os processos da base que têm Auto de Infração. Fiscal e tipo = os do processo autuado mais recente até a data do pagamento; tipo = o que o Auto de Infração autuou. Conta pagadores distintos (um CPF/CNPJ conta uma vez em cada linha e uma vez no total; quem pagou multas de tipos diferentes aparece em mais de uma coluna). "{NO_PROCESS}": pagador sem processo com Auto de Infração na planilha (na maioria, multas de exercícios antigos cujo processo não está na planilha). O total bate com os pagadores e o valor dos quadros acima.</p>
    <h4 style={{ margin: '16px 0 6px' }}>Multas pagas por município — 20 maiores ({label})</h4>
    <div className="fiscal-dashboard-table-wrap"><table className="fiscal-dashboard-table"><thead><tr><th>#</th><th>Município</th><th>Pagadores</th><th>Pagamentos (parcelas)</th><th>Valor pago</th><th>% do valor</th></tr></thead><tbody>
      {cityRows.map((r) => <tr key={r.city}><td>{r.rank}</td><td>{r.rank ? <strong>{r.city}</strong> : r.city}</td><td className="dashboard-number">{n(r.payers)}</td><td className="dashboard-number">{n(r.payments)}</td><td className="dashboard-number">{brl(r.value)}</td><td className="dashboard-number">{byCity.total.value ? (r.value / byCity.total.value * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%' : '—'}</td></tr>)}
      <tr style={{ fontWeight: 700, background: '#eef3f8' }}><td></td><td>Total ({n(byCity.cities)} municípios)</td><td className="dashboard-number">{n(byCity.total.payers)}</td><td className="dashboard-number">{n(byCity.total.payments)}</td><td className="dashboard-number">{brl(byCity.total.value)}</td><td className="dashboard-number">100,0%</td></tr>
    </tbody></table></div>
    <p style={{ fontSize: 13 }}>Mesmo cruzamento do quadro por fiscal: o município é o do processo autuado ligado ao pagamento. Ordem pelo valor pago. Pagadores distintos (um CPF/CNPJ que pagou multas de processos em municípios diferentes aparece em cada um). "{NO_PROCESS}": pagador sem processo com Auto de Infração na planilha.</p>
    {(() => { const card = isAll ? sumVal : data.total.value, ok = Math.abs(byCity.total.value - card) < 0.01 && Math.abs(byFiscal.total.value - card) < 0.01
      return <p style={{ fontSize: 13, fontWeight: 700, color: ok ? '#0b7d4e' : '#b42318' }}>{ok ? `✓ Conferido: o total por município e o total por fiscal são iguais ao valor recebido do quadro geral (${brl(card)}), com os mesmos pagamentos de ${label}.` : `Atenção: total por município ${brl(byCity.total.value)} / por fiscal ${brl(byFiscal.total.value)} diferente do quadro geral ${brl(card)}.`}</p> })()}
    </>}
    {note && <p role="status">{note}</p>}
  </div>
}

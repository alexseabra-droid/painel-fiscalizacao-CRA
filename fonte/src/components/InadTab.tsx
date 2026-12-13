import { useEffect, useMemo, useRef, useState } from 'react'
import * as XLSX from 'xlsx'
import { computeInad, isInadType, summarizeInad, clearReceipts, loadReceipts, addReceiptFiles, receiptSources, type SavedReceipts, type InadRecord } from '../lib/recebimentos'
import { paidInstallments } from '../lib/multasPagas'
import { saveFile } from '../lib/saveFile'
import type { RawRow } from '../lib/processData'
import { META_YEAR } from '../lib/config'

type Props = { onReceiptsChange?: () => void; rows: RawRow[]; extras?: Record<string, string[]>; allowExport: boolean; onOpenProcess?: (processNumber: string) => void; knownProcesses?: Set<string>; /** Muda quando a planilha de recebimentos é trocada na aba Bases. */ reloadKey?: number }
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const dBR = (d: Date | null) => (d ? d.toLocaleDateString('pt-BR') : '')
const isoBR = (s: string) => (s ? s.split('-').reverse().join('/') : '')
const stamp = (s: string) => (s ? new Date(s).toLocaleString('pt-BR') : '')
const PAGE = 40

/** Aba Inadimplência PJ: dos fiscalizados por inadimplência (PJ), quantos pagaram e quanto, pela última planilha de recebimentos carregada. */
type SortKey = 'fiscalizado' | 'processos' | 'abertura' | 'ai' | 'fase' | 'pagou' | 'parcelamento' | 'valor' | 'ultimo'
function sortValue(r: InadRecord, k: SortKey): string | number | null {
  switch (k) {
    case 'fiscalizado': return r.inspected
    case 'processos': return r.processes[0] || null
    case 'abertura': return r.opened ? r.opened.getTime() : null
    case 'ai': return r.aiDate ? r.aiDate.getTime() : null
    case 'fase': return r.phase
    case 'pagou': return r.paidCount
    case 'parcelamento': return r.parcelamento || null
    case 'valor': return r.paidCount ? r.paidValue : null
    case 'ultimo': return r.lastPayment || null
  }
}
export function InadTab({ rows, extras, allowExport, onOpenProcess, knownProcesses, reloadKey, onReceiptsChange }: Props) {
  const [saved, setSaved] = useState<SavedReceipts | null>(null)
  const [message, setMessage] = useState('')
  const [status, setStatus] = useState('Todos'), [page, setPage] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { void loadReceipts().then((v) => setSaved((cur) => cur || v)) }, [rows])
  useEffect(() => { if (reloadKey) void loadReceipts().then(setSaved) }, [reloadKey])
  const all = useMemo(() => { const d = computeInad(rows, extras || {}, saved?.payments || []); return summarizeInad(d.records.filter((r) => r.opened?.getFullYear() === META_YEAR)) }, [rows, extras, saved])
  const data = all
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 } | null>(null)
  const filtered = useMemo(() => data.records.filter((r) => status === 'Todos' || (status === 'Pagaram' && r.paidCount > 0) || (status === 'Não pagaram' && r.paidCount === 0)), [data, status])
  // Clique no título da coluna reorganiza a tabela (pedido de 13/12/2026); vazios ficam sempre no fim.
  const list = useMemo(() => {
    if (!sort) return filtered
    const col = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })
    return [...filtered].sort((a, b) => { const x = sortValue(a, sort.key), y = sortValue(b, sort.key)
      if (x === null || x === '') return y === null || y === '' ? 0 : 1
      if (y === null || y === '') return -1
      return (typeof x === 'number' && typeof y === 'number' ? x - y : col.compare(String(x), String(y))) * sort.dir })
  }, [filtered, sort])
  const sortBy = (key: SortKey) => { setSort((c) => (c?.key === key ? { key, dir: c.dir === 1 ? -1 : 1 } : { key, dir: 1 })); setPage(0) }
  const th = (key: SortKey, label: string) => <th key={key} onClick={() => sortBy(key)} aria-sort={sort?.key === key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'} title="Clique para ordenar" style={{ cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}>{label}{sort?.key === key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ' ↕'}</th>
  const pages = Math.max(1, Math.ceil(list.length / PAGE)), cur = Math.min(page, pages - 1)
  const t = data.totals
  const instPays = useMemo(() => data.records.flatMap((r) => r.payments), [data])
  const instYears = useMemo(() => [...new Set(instPays.map((p) => Number(p.date.slice(0, 4))))].sort(), [instPays])
  const inst = useMemo(() => paidInstallments(instPays, instYears, () => true), [instPays, instYears])
  const instLabel = instYears.length > 1 ? `${instYears[0]}–${instYears[instYears.length - 1]}` : String(instYears[0] ?? META_YEAR)
  const instOk = inst.total.parcels === t.payments && Math.abs(inst.total.value - t.value) < 0.01

  async function onFile(list: FileList | null) {
    if (!list?.length) return
    const r = await addReceiptFiles(Array.from(list))
    if (r.added) { setSaved(r.data); onReceiptsChange?.() }
    setMessage([r.added ? `${r.added} relatório(s) incluído(s); em uso ${(r.data?.payments.length || 0).toLocaleString('pt-BR')} pagamentos sem repetição.${r.stored ? ' Ficam guardados neste navegador.' : ' Não foi possível guardar neste navegador; valem só até fechar a página.'}` : '', ...r.errors].filter(Boolean).join(' '))
    if (input.current) input.current.value = ''
  }
  async function exportPptx() {
    if (!saved) return
    try {
      const { buildInadDeck } = await import('../lib/inadDeck')
      const r = await saveFile('Inadimplencia_PJ_pagamentos.pptx', await buildInadDeck(data, saved, { year: META_YEAR }))
      setMessage(r.ok ? 'Apresentação gerada.' : r.message || 'Não foi possível gerar a apresentação.')
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Não foi possível gerar a apresentação.') }
  }
  async function exportXlsx() {
    const head = [['Fiscalizados em Inadimplência PJ x recebimentos'], ['Data de carregamento da planilha de recebimentos', stamp(saved?.loadedAt || '')], ['Data de geração do relatório de recebimentos (pesquisa no SISCAF)', saved?.generatedAt || ''], ['Arquivo', saved?.fileName || ''], ['Débitos considerados', 'Anuidade, Anuidade Proporcional e Anuidade Complementar de Pessoa Jurídica'], ['Critério', 'Pagamento feito a partir da data de abertura do processo, pelo CNPJ. Boleto: só as parcelas já recebidas. Cartão de crédito: o parcelamento inteiro conta como pago (parcelas a creditar estimadas pela média).'], ['Processos considerados', `Motivo Inadimplência, pessoa jurídica, abertos em ${META_YEAR}`], []]
    const cols = ['Fiscalizado', 'CNPJ', 'Processos', 'Abertura', 'Data do A.I.', 'Fase atual', 'Pagou?', 'Nº de pagamentos', 'Parcelamento', 'Valor pago (R$)', 'Dos quais a creditar no cartão (R$)', 'Último pagamento']
    const body = list.map((r) => [r.inspected, r.cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5'), r.processes.join(', '), dBR(r.opened), dBR(r.aiDate), r.phase, r.paidCount ? 'Sim' : 'Não', r.paidCount, r.parcelamento, r.paidValue, r.cardToReceive, isoBR(r.lastPayment)])
    const pay = [['Fiscalizado', 'CNPJ', 'Data do pagamento', 'Tipo', 'Exercício', 'Parcela', 'Forma', 'Valor (R$)'], ...list.flatMap((r) => r.payments.map((p) => [r.inspected, r.cnpj, isoBR(p.date), p.tipo, p.exercicio, p.parcela, p.forma, p.valor]))]
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([...head, cols, ...body]), 'Fiscalizados')
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([...head, ...pay]), 'Pagamentos')
    const saved2 = await saveFile('Inadimplencia_PJ_pagamentos.xlsx', XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer)
    setMessage(saved2.ok ? 'Planilha gerada.' : saved2.message || 'Não foi possível gerar a planilha.')
  }

  return <div className="fiscal-dashboard"><div className="section-heading compact"><div><p className="eyebrow">INADIMPLÊNCIA PJ</p><h3>Fiscalizados que pagaram</h3>
    <p>Cruza o CNPJ dos fiscalizados com motivo Inadimplência (pessoa jurídica) com o Relatório de Recebimentos do SISCAF. Só contam Anuidade, Anuidade Proporcional e Anuidade Complementar de Pessoa Jurídica (multas e outros débitos ficam fora). Só processos abertos em {META_YEAR}. Conta só pagamentos feitos na data de abertura do processo ou depois{t.beforeOnly ? ` (${t.beforeOnly.toLocaleString("pt-BR")} fiscalizados também pagaram antes da abertura: esses pagamentos, ${t.beforeValue.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}, não entram)` : ""}. Clique no fiscalizado ou no número do processo para abri-lo em Processos (processos arquivados não aparecem lá e ficam sem link).</p></div></div>
    <div className="inad-upload">
      <div><strong>Planilha de recebimentos</strong>
        {saved ? <p style={{ margin: '4px 0 0' }}>{receiptSources(saved).length > 1 ? `${receiptSources(saved).length} relatórios: ${receiptSources(saved).map((x) => x.fileName).join('; ')}` : `Arquivo: ${saved.fileName}`} • {saved.payments.length.toLocaleString('pt-BR')} pagamentos ({saved.payments.filter((p) => isInadType(p.tipo)).length.toLocaleString('pt-BR')} de anuidade PJ{saved.payments.some((p) => isInadType(p.tipo)) ? '' : ': o relatório não tem anuidades — gere no SISCAF com Anuidade, Anuidade Proporcional e Anuidade Complementar de PJ'})<br /><strong>Carregada em {stamp(saved.loadedAt)}</strong>{saved.generatedAt && <> • <strong>Pesquisa feita em {saved.generatedAt}</strong></>}</p>
          : <p style={{ margin: '4px 0 0' }}>Nenhuma planilha carregada ainda. Carregue o “Relatório de Recebimentos Sintético”; ela fica guardada para as próximas vezes.</p>}</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <input ref={input} type="file" multiple accept=".xlsx,.xls" hidden onChange={(e) => void onFile(e.target.files)} />
        <button className="primary-button" onClick={() => input.current?.click()}>{saved ? 'Incluir mais planilhas' : 'Carregar planilhas'}</button>
        {saved && <button className="secondary-button" onClick={() => { void clearReceipts().then(() => onReceiptsChange?.()); setSaved(null); setMessage('Planilhas removidas deste navegador.') }}>Remover</button>}
        {allowExport && saved && <button className="primary-button" onClick={() => void exportPptx()}>Gerar apresentação (PPTX)</button>}
        {allowExport && saved && <button className="secondary-button" onClick={() => void exportXlsx()}>Baixar planilha</button>}</div></div>
    {message && <p role="status">{message}</p>}
    {saved && <>
      <p style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <label>Situação: <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(0) }}><option>Todos</option><option>Pagaram</option><option>Não pagaram</option></select></label></p>
      <div className="metric-grid" style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
        <div className="metric-card"><span>Fiscalizados (PJ, {META_YEAR})</span><strong>{t.inspected.toLocaleString('pt-BR')}</strong></div>
        <div className="metric-card"><span>Pagaram</span><strong>{t.paid.toLocaleString('pt-BR')}</strong></div>
        <div className="metric-card"><span>% que pagou</span><strong>{t.inspected ? (t.paid / t.inspected * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : '0'}%</strong></div>
        <div className="metric-card"><span>Valor pago</span><strong style={{ fontSize: 26 }}>{brl(t.value)}</strong></div></div>
      {inst.total.plans > 0 && <>
        <h4>Parcelamentos ({instLabel})</h4>
        <div className="fiscal-dashboard-table-wrap"><table className="fiscal-dashboard-table"><thead><tr><th>Forma de pagamento</th><th>Pagadores (CNPJ)</th><th>Débitos</th><th>Parcelas recebidas</th><th>Valor recebido</th><th>A creditar no cartão</th></tr></thead><tbody>
          {[...inst.rows, inst.total].map((r) => <tr key={r.label} style={r.label === 'Total' ? { fontWeight: 700, background: '#eef3f8' } : undefined}><td><strong>{r.label}</strong></td><td className="dashboard-number">{r.payers.toLocaleString('pt-BR')}</td><td className="dashboard-number">{r.plans.toLocaleString('pt-BR')}</td><td className="dashboard-number">{r.parcels.toLocaleString('pt-BR')}</td><td className="dashboard-number">{brl(r.value)}</td><td className="dashboard-number">{r.cardToReceive ? brl(r.cardToReceive) : '—'}</td></tr>)}
        </tbody></table></div>
        <p style={{ fontSize: 13, fontWeight: 700, color: instOk ? '#0b7d4e' : '#b42318' }}>{instOk ? `✓ Conferido: Parcelamentos (${instLabel}) = Pagamentos (${instLabel}): ${t.payments.toLocaleString('pt-BR')} pagamentos e ${brl(t.value)}.` : `Atenção: Parcelamentos (${inst.total.parcels.toLocaleString('pt-BR')} parcelas, ${brl(inst.total.value)}) diferem dos Pagamentos (${t.payments.toLocaleString('pt-BR')}, ${brl(t.value)}).`}</p>
        <p style={{ fontSize: 13 }}>Boleto: conta só as parcelas já recebidas. Cartão de crédito parcelado: considerado pago; as parcelas ainda não creditadas entram em "A creditar no cartão" pela média do parcelamento. Só pagamentos de anuidade de PJ feitos na data de abertura do processo ou depois.</p></>}
      <h4>Fiscalizados ({list.length.toLocaleString('pt-BR')})</h4>
      <div className="data-table-wrap"><table><thead><tr>{th('fiscalizado', 'Fiscalizado')}{th('processos', 'Processo(s)')}{th('abertura', 'Abertura')}{th('ai', 'Data do A.I.')}{th('fase', 'Fase atual')}{th('pagou', 'Pagou?')}{th('parcelamento', 'Parcelamento')}{th('valor', 'Valor pago')}{th('ultimo', 'Último pagamento')}</tr></thead><tbody>
        {list.slice(cur * PAGE, cur * PAGE + PAGE).map((r) => <tr key={r.cnpj}><td>{(() => { const n = r.processes.find((x) => knownProcesses?.has(x)); return n ? <a href="#processos" className="inad-link" onClick={(e) => { e.preventDefault(); onOpenProcess?.(n) }}>{r.inspected}</a> : r.inspected })()}</td><td>{r.processes.map((n, i) => <span key={n}>{i ? ', ' : ''}{knownProcesses?.has(n) ? <a href="#processos" className="inad-link" onClick={(e) => { e.preventDefault(); onOpenProcess?.(n) }}>{n}</a> : <span title="Processo arquivado: não aparece na lista de Processos">{n}</span>}</span>)}</td><td>{dBR(r.opened)}</td><td>{dBR(r.aiDate) || '—'}</td><td>{r.phase}</td>
          <td>{r.paidCount ? <><strong style={{ color: '#0b7d4e' }}>Sim ({r.paidCount})</strong></> : 'Não'}</td><td style={{ fontSize: 12 }}>{r.parcelamento || '—'}</td><td>{r.paidCount ? <>{brl(r.paidValue)}{r.cardToReceive ? <><br /><small style={{ color: '#5c6b7a' }}>inclui {brl(r.cardToReceive)} a creditar no cartão</small></> : null}</> : '—'}</td><td>{isoBR(r.lastPayment) || '—'}</td></tr>)}</tbody></table></div>
      {pages > 1 && <p style={{ display: 'flex', gap: 8, alignItems: 'center' }}><button className="secondary-button" disabled={cur === 0} onClick={() => setPage(cur - 1)}>Anterior</button>Página {cur + 1} de {pages}<button className="secondary-button" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>Próxima</button></p>}
    </>}</div>
}

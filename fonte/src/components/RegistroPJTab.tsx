import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import * as XLSX from 'xlsx'
import { REGIONAL } from '../lib/config'
import { brDate, clearRegistros, computeRegistroPJ, registroComparativo, fmtCnpj, loadRegistros, parseRegistros, pctTxt, procYear, saveRegistros, type SavedRegistros } from '../lib/registroPJ'
import { saveFile } from '../lib/saveFile'
import type { RawRow } from '../lib/processData'

type Props = { rows: RawRow[]; extras?: Record<string, string[]>; allowExport: boolean; asOf: Date; onOpenProcess?: (n: string) => void; knownProcesses?: Set<string>; onChange?: () => void; reloadKey?: number }
const n = (v: number) => v.toLocaleString('pt-BR')
const stamp = (s: string) => (s ? new Date(s).toLocaleString('pt-BR') : '')
const PAGE = 40

/** Aba Registro PJ: PJ registradas por ano e quantas vieram de processo de fiscalização (Falta de Registro de PJ). */
export function RegistroPJTab({ rows, extras, allowExport, asOf, onOpenProcess, knownProcesses, onChange, reloadKey }: Props) {
  const [saved, setSaved] = useState<SavedRegistros | null>(null)
  const [message, setMessage] = useState('')
  const [year, setYear] = useState('Todos'), [page, setPage] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { void loadRegistros().then(setSaved) }, [reloadKey])
  const data = useMemo(() => (saved ? computeRegistroPJ(rows, extras || {}, saved.registros) : null), [rows, extras, saved])
  const list = useMemo(() => (data?.records || []).filter((r) => r.process && (year === 'Todos' || String(r.year) === year)), [data, year])
  const pages = Math.max(1, Math.ceil(list.length / PAGE)), cur = Math.min(page, pages - 1)
  const t = data?.totals
  const cmp = useMemo(() => (data ? registroComparativo(data) : null), [data])
  const max = Math.max(1, ...(data?.byYear || []).map((y) => y.fromFisc))
  const ys = data?.byYear || [], period = ys.length ? (ys[0].year === ys[ys.length - 1].year ? String(ys[0].year) : `${ys[0].year}–${ys[ys.length - 1].year}`) : '—'

  async function onFile(files: FileList | null) {
    const f = files?.[0]; if (!f) return
    try {
      const v = parseRegistros(await f.arrayBuffer(), f.name)
      const stored = await saveRegistros(v)
      setSaved(v); onChange?.()
      setMessage(`${n(v.registros.length)} PJ registradas lidas de ${f.name}.${stored ? ' A planilha fica guardada neste navegador.' : ' Não foi possível guardar neste navegador; vale só até fechar a página.'}`)
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Não consegui ler a planilha.') }
    if (input.current) input.current.value = ''
  }
  async function exportPptx() {
    if (!data) return
    try {
      const { buildRegistroPJDeck } = await import('../lib/registroPJDeck')
      const r = await saveFile('Registro_PJ.pptx', await buildRegistroPJDeck(data, { asOf }))
      setMessage(r.ok ? 'Apresentação gerada.' : r.message || 'Não foi possível gerar a apresentação.')
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Não foi possível gerar a apresentação.') }
  }
  async function exportXlsx() {
    if (!data || !t) return
    const head = [['Registro PJ proveniente de fiscalização'], ['Critério', 'CNPJ (ou raiz) da PJ registrada com processo de Falta de Registro de PJ aberto até a data do requerimento do registro.'], ['Planilha de registros carregada em', stamp(saved?.loadedAt || '')], []]
    const year = [['Ano', 'Processos abertos no ano (Falta de Registro de PJ)', 'PJ registradas no ano vindas por processos de Fiscalização', '%'], ...data.byYear.flatMap((y) => [[y.year, y.opened, y.fromFisc, pctTxt(y.fromFisc, y.opened)], ...(y.ia && y.fiscais ? [[`  ${y.year} - Projeto IA`, y.ia.opened, y.ia.fromFisc, pctTxt(y.ia.fromFisc, y.ia.opened)], [`  ${y.year} - Fiscais`, y.fiscais.opened, y.fiscais.fromFisc, pctTxt(y.fiscais.fromFisc, y.fiscais.opened)]] : [])]), ['Total', t.opened, t.fromFisc, pctTxt(t.fromFisc, t.opened)]]
    const cmpX = cmp ? [['Ano', `Total de PJ registradas no ${REGIONAL.sigla}`, 'Vindas por processos de Fiscalização', 'Demais registros', '% da fiscalização'], ...cmp.rows.map((r) => [r.year, r.registered, r.fromFisc, r.others, r.pct]), ['Total', cmp.total.registered, cmp.total.fromFisc, cmp.total.others, cmp.total.pct]] : []
    const fisc = [['Fiscal', 'PJ registradas', '%'], ...data.byFiscal.map((f) => [f.fiscal, f.total, pctTxt(f.total, t.fromFisc)]), ['Total', t.fromFisc, '100,0%']]
    const cols = ['Empresa', 'CNPJ', 'Nº registro', 'Tipo', 'Situação', 'Cidade', 'Data do requerimento', 'Data do registro', 'Cruzamento', 'Processo', 'Ano do processo', 'Abertura do processo', 'Fiscal']
    const body = data.records.filter((r) => r.process).map((r) => [r.name, fmtCnpj(r.cnpj), r.number, r.tipo, r.situacao, r.cidade, brDate(r.requerimento), brDate(r.inscricao), r.via === 'cnpj' ? 'CNPJ' : 'Raiz do CNPJ', r.process!.number, procYear(r.process!), brDate(r.process!.opened), r.process!.fiscal])
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([...head, ...year]), 'Por ano')
    if (cmpX.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([...head, ...cmpX]), 'Comparativo total')
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([...head, ...fisc]), 'Por fiscal')
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([...head, cols, ...body]), 'Empresas')
    const r = await saveFile('Registro_PJ.xlsx', XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer)
    setMessage(r.ok ? 'Planilha gerada.' : r.message || 'Não foi possível gerar a planilha.')
  }
  const proc = (num: string) => (knownProcesses?.has(num) ? <a href="#processos" className="inad-link" onClick={(e) => { e.preventDefault(); onOpenProcess?.(num) }}>{num}</a> : <span title="Processo finalizado ou fora da lista de Processos">{num}</span>)

  return <div className="fiscal-dashboard"><div className="section-heading compact"><div><p className="eyebrow">REGISTRO PJ</p><h3>PJ registradas a partir da fiscalização</h3>
    <p>Cruza o CNPJ das pessoas jurídicas registradas (relação de profissionais e empresas do SISCAF) com os processos de fiscalização Falta de Registro de PJ. Conta como vinda da fiscalização a PJ cujo processo foi aberto até a data do requerimento do registro (CNPJ exato ou, sem ele, a raiz: matriz/filial).</p></div></div>
    <div className="inad-upload">
      <div><strong>Planilha de PJ registradas</strong>
        {saved ? <p style={{ margin: '4px 0 0' }}>Arquivo: {saved.fileName} • {n(saved.registros.length)} PJ<br /><strong>Carregada em {stamp(saved.loadedAt)}</strong></p>
          : <p style={{ margin: '4px 0 0' }}>Nenhuma planilha carregada ainda. Carregue a “relação de profissionais e empresas” (pessoas jurídicas); ela fica guardada para as próximas vezes.</p>}</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <input ref={input} type="file" accept=".xlsx,.xls" hidden onChange={(e) => void onFile(e.target.files)} />
        <button className="primary-button" onClick={() => input.current?.click()}>{saved ? 'Trocar planilha' : 'Carregar planilha'}</button>
        {saved && <button className="secondary-button" onClick={() => { void clearRegistros().then(() => onChange?.()); setSaved(null); setMessage('Planilha removida deste navegador.') }}>Remover</button>}
        {allowExport && data && <button className="primary-button" onClick={() => void exportPptx()}>Gerar apresentação (PPTX)</button>}
        {allowExport && data && <button className="secondary-button" onClick={() => void exportXlsx()}>Baixar planilha</button>}</div></div>
    {message && <p role="status" style={{ margin: "0 0 14px" }}>{message}</p>}
    {data && t && <>
      <div className="metric-grid" style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
        <div className="metric-card"><span>Processos abertos ({period})</span><strong>{n(t.opened)}</strong></div>
        <div className="metric-card"><span>PJ registradas vindas por processos de Fiscalização</span><strong>{n(t.fromFisc)}</strong></div>
        <div className="metric-card"><span>% registrados</span><strong>{pctTxt(t.fromFisc, t.opened)}</strong></div></div>
      <h4>Por ano</h4>
      <div className="fiscal-dashboard-table-wrap"><table className="fiscal-dashboard-table mf-table"><thead><tr><th>Ano</th><th>Processos abertos no ano</th><th>PJ registradas no ano</th><th>%</th><th style={{ textAlign: 'left' }}></th></tr></thead><tbody>
        {data.byYear.map((y) => <Fragment key={y.year}><tr style={{ cursor: 'pointer' }} onClick={() => { setYear(String(y.year)); setPage(0) }} title="Ver as empresas deste ano"><td><strong>{y.year}</strong></td><td className="dashboard-number">{n(y.opened)}</td><td className="dashboard-number"><strong>{n(y.fromFisc)}</strong></td><td className="dashboard-number">{pctTxt(y.fromFisc, y.opened)}</td>
          <td style={{ minWidth: 180 }}><div style={{ height: 10, background: '#e6ecf3', borderRadius: 5, overflow: 'hidden' }}><div style={{ width: `${(y.fromFisc / max) * 100}%`, height: '100%', background: '#1b998b' }} /></div></td></tr>
          {y.ia && y.fiscais && ([['Projeto IA', y.ia], ['Fiscais', y.fiscais]] as const).map(([label, v]) => <tr key={label} style={{ color: '#5c6b7a', fontSize: 13 }}><td style={{ paddingLeft: 22 }}>{label}</td><td className="dashboard-number">{n(v.opened)}</td><td className="dashboard-number">{n(v.fromFisc)}</td><td className="dashboard-number">{pctTxt(v.fromFisc, v.opened)}</td><td /></tr>)}</Fragment>)}
        <tr style={{ fontWeight: 700 }}><td>Total</td><td className="dashboard-number">{n(t.opened)}</td><td className="dashboard-number">{n(t.fromFisc)}</td><td className="dashboard-number">{pctTxt(t.fromFisc, t.opened)}</td><td /></tr>
      </tbody></table></div>
      <p style={{ fontSize: 12, color: '#5c6b7a', margin: '6px 0 0' }}>Só os anos da relação de processos carregada. Processos abertos = só os com motivo informado "Falta de Registro de Pessoa Jurídica" (sem motivo deduzido; ano do número do processo). PJ registradas no ano = data da inscrição no SISCAF, com processo de Falta de Registro de PJ aberto antes do pedido de registro (de qualquer ano da base); {n(t.principal)} principais e {n(t.secundario)} secundárias (filiais).</p>
      {cmp && <><h4>Comparativo com o total de registros no {REGIONAL.sigla}</h4>
        <div className="fiscal-dashboard-table-wrap"><table className="fiscal-dashboard-table mf-table"><thead><tr><th>Ano</th><th>Total de PJ registradas no {REGIONAL.sigla}</th><th>Vindas por processos de Fiscalização</th><th>Demais registros</th><th>% da fiscalização</th><th style={{ textAlign: 'left' }}></th></tr></thead><tbody>
          {cmp.rows.map((r) => <tr key={r.year}><td><strong>{r.year}</strong></td><td className="dashboard-number">{n(r.registered)}</td><td className="dashboard-number"><strong>{n(r.fromFisc)}</strong></td><td className="dashboard-number">{n(r.others)}</td><td className="dashboard-number"><strong>{r.pct}</strong></td>
            <td style={{ minWidth: 180 }}><div style={{ display: 'flex', height: 10, background: '#e6ecf3', borderRadius: 5, overflow: 'hidden', width: `${(r.registered / Math.max(1, ...cmp.rows.map((x) => x.registered))) * 100}%` }} title={`${n(r.fromFisc)} de ${n(r.registered)}`}><div style={{ width: `${r.registered ? r.fromFisc / r.registered * 100 : 0}%`, background: '#1b998b' }} /><div style={{ flex: 1, background: '#9fb3c8' }} /></div></td></tr>)}
          <tr style={{ fontWeight: 700 }}><td>Total</td><td className="dashboard-number">{n(cmp.total.registered)}</td><td className="dashboard-number">{n(cmp.total.fromFisc)}</td><td className="dashboard-number">{n(cmp.total.others)}</td><td className="dashboard-number">{cmp.total.pct}</td><td /></tr>
        </tbody></table></div>
        <p style={{ fontSize: 12, color: '#5c6b7a', margin: '6px 0 0' }}>Total = todas as PJ da relação do SISCAF com inscrição no ano (principais e filiais); a relação carregada vai de {cmp.from} a {cmp.to}. Barra: verde = vindas por processos de Fiscalização, cinza = demais registros.</p></>}
      {data.byFiscal.length > 0 && <><h4>Por fiscal do processo</h4>
        <div className="fiscal-dashboard-table-wrap"><table className="fiscal-dashboard-table mf-table"><thead><tr><th>Fiscal</th><th>PJ registradas</th><th>%</th></tr></thead><tbody>
          {data.byFiscal.map((f) => <tr key={f.fiscal}><td><strong>{f.fiscal}</strong></td><td className="dashboard-number">{n(f.total)}</td><td className="dashboard-number">{pctTxt(f.total, t.fromFisc)}</td></tr>)}
          <tr style={{ fontWeight: 700 }}><td>Total</td><td className="dashboard-number">{n(t.fromFisc)}</td><td className="dashboard-number">100,0%</td></tr></tbody></table></div></>}
      <p style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', marginTop: 18 }}>
        <label>Ano do registro: <select value={year} onChange={(e) => { setYear(e.target.value); setPage(0) }}><option>Todos</option>{data.byYear.map((y) => <option key={y.year}>{y.year}</option>)}</select></label></p>
      <h4>Empresas ({n(list.length)})</h4>
      <div className="data-table-wrap"><table><thead><tr><th>Empresa</th><th>Nº registro</th><th>Data do registro</th><th>Tipo</th><th>Processo</th><th>Abertura</th><th>Fiscal</th></tr></thead><tbody>
        {list.slice(cur * PAGE, cur * PAGE + PAGE).map((r) => <tr key={r.cnpj + r.number + r.inscricao}><td>{r.name}<br /><small style={{ color: '#5c6b7a' }}>{fmtCnpj(r.cnpj)}{r.via === 'raiz' ? ' • pela raiz do CNPJ' : ''}</small></td><td>{r.number}</td><td>{brDate(r.inscricao)}</td><td>{r.tipo}</td>
          <td>{r.process ? proc(r.process.number) : '—'}</td><td>{r.process ? brDate(r.process.opened) : '—'}</td><td>{r.process?.fiscal.split(' ')[0] || '—'}</td></tr>)}</tbody></table></div>
      {pages > 1 && <p style={{ display: 'flex', gap: 8, alignItems: 'center' }}><button className="ghost-button" disabled={cur === 0} onClick={() => setPage(cur - 1)}>Anterior</button><span>Página {cur + 1} de {pages}</span><button className="ghost-button" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>Próxima</button></p>}
    </>}
  </div>
}

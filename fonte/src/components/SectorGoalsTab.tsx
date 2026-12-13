import { useMemo, useState } from 'react'
import * as XLSX from 'xlsx'
import { computeSectorGoals } from '../lib/sectorGoals'
import { CUSTOM_GOALS, REGIONAL, SECTOR_GOALS } from '../lib/config'
import { saveFile } from '../lib/saveFile'
import type { ProcessingResult, RawRow } from '../lib/processData'

type Props = { rows: RawRow[]; extras?: Record<string, string[]>; result: ProcessingResult; allowExport: boolean; /** Abre a aba Processos só com estes processos. */ onOpenProcesses?: (numbers: string[], label: string) => void }
const STORE = 'fiscflux-sector-notes'
const load = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(STORE) || '{}') } catch { return {} } }

/** Seção "Metas do setor": as 8 metas da planilha, com previsto, realizado e percentual. */
export function SectorGoalsTab({ rows, extras, result, allowExport, onOpenProcesses }: Props) {
  const goals = useMemo(() => computeSectorGoals(rows, extras || {}, result), [rows, extras, result])
  const [notes, setNotes] = useState<Record<string, string>>(load)
  const [message, setMessage] = useState('')
  const [withFiscal, setWithFiscal] = useState(true)
  const [busy, setBusy] = useState(false)
  const save = (next: Record<string, string>) => { setNotes(next); try { localStorage.setItem(STORE, JSON.stringify(next)) } catch { /* sem armazenamento */ } }
  const setNote = (id: number, text: string) => save({ ...notes, [id]: text })
  const resetNote = (id: number) => { const next = { ...notes }; delete next[id]; save(next) }
  // Texto da meta: o automático até o coordenador editar; depois, o texto dele (guardado neste navegador).
  const noteOf = (g: { id: number; note?: string }) => notes[g.id] ?? g.note ?? ''
  async function exportDeck() {
    setBusy(true)
    try {
      const { buildSectorDeck } = await import('../lib/sectorDeck')
      const saved = await saveFile(`Metas_do_setor_${SECTOR_GOALS.year}${withFiscal ? '_com_fiscais' : ''}.pptx`, await buildSectorDeck(goals, { withFiscal, asOf: result.generatedAt || new Date(), year: SECTOR_GOALS.year }))
      setMessage(saved.ok ? 'Apresentação das metas do setor gerada.' : saved.message)
    } catch (e) { setMessage(`Não foi possível gerar a apresentação: ${e instanceof Error ? e.message : e}`) } finally { setBusy(false) }
  }
  async function exportXlsx() {
    const body: (string | number)[][] = [['Meta', 'Indicador', 'Valor', 'Observações']]
    for (const g of goals) g.lines.forEach((l, i) => body.push([i === 0 ? `${g.id} - ${g.title}` : '', l.label, l.value, i === 0 ? noteOf(g) : '']))
    const ws = XLSX.utils.aoa_to_sheet(body); ws['!cols'] = [90, 52, 14, 40].map((wch) => ({ wch }))
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Metas do setor')
    const split: (string | number)[][] = []
    for (const g of goals) if (g.byFiscal) { split.push([`${g.id} - ${g.title}`], g.byFiscal.columns, ...g.byFiscal.rows, []) }
    const wsF = XLSX.utils.aoa_to_sheet(split); wsF['!cols'] = [60, 20, 26, 22, 14, 12].map((wch) => ({ wch }))
    XLSX.utils.book_append_sheet(wb, wsF, 'Por fiscal')
    const saved = await saveFile(`Metas_do_setor_${SECTOR_GOALS.year}.xlsx`, new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
    setMessage(saved.ok ? 'Planilha das metas do setor gerada.' : saved.message)
  }
  return <div className="fiscal-dashboard"><div className="section-heading compact"><div><p className="eyebrow">METAS DO SETOR</p><h3>Metas do setor — {SECTOR_GOALS.year}</h3>
    <p>{CUSTOM_GOALS ? `Metas do ${REGIONAL.sigla}, carregadas do arquivo de metas em "Meu regional". Previsto, realizado e percentual calculados da base carregada.` : `Previsto, realizado e percentual de cada meta, calculados da base carregada. As metas 1 a 3 contam processos abertos em ${SECTOR_GOALS.year} por tipo de motivo; as metas 4 a 6 não incluem os processos do Projeto IA.`}</p></div>
    {allowExport && <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
      {!CUSTOM_GOALS && <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}><input type="checkbox" checked={withFiscal} onChange={(e) => setWithFiscal(e.target.checked)} />Incluir metas por fiscal</label>}
      {!CUSTOM_GOALS && <button className="primary-button" disabled={busy} onClick={() => void exportDeck()}>{busy ? 'Gerando…' : 'Gerar apresentação (PPTX)'}</button>}
      <button className="secondary-button" onClick={() => void exportXlsx()}>Baixar planilha</button></div>}</div>
    {message && <p role="status">{message}</p>}
    {CUSTOM_GOALS && !goals.length && <p className="alert">Nenhuma meta carregada. Clique em "Meu regional" (barra lateral) e carregue o arquivo de metas do {REGIONAL.sigla}.</p>}
    <div className="sector-grid">
      {goals.map((g) => <section key={g.id} className={`sector-card${(g.pctText && parseFloat(g.pctText.replace(',', '.')) >= 100) ? ' done' : ''}`}>
        <div className="sector-head"><small>META {g.id}</small>{g.pctText && <span className="sector-pill">{g.pctText}</span>}</div>
        <h4>{g.title.replace(/^\d+\s*-\s*/, '')}</h4>
        {g.lines.map((l) => <div key={l.label} className="sector-line"><span>{l.label}</span><strong>{typeof l.value === 'number' ? l.value.toLocaleString('pt-BR') : l.value}</strong></div>)}
        {g.lines.filter((l) => l.pct !== undefined).slice(0, 1).map((l) => <div key="bar" className="sector-bar"><div style={{ width: `${Math.min(100, l.pct || 0)}%` }} /></div>)}
        {g.byFiscal && <details open style={{ margin: '8px 0' }}><summary style={{ cursor: 'pointer', fontWeight: 600 }}>Desmembramento por fiscal</summary>
          <div className="sector-split"><table className="fiscal-dashboard-table"><thead><tr>{g.byFiscal.columns.map((c, j) => <th key={c} style={{ textAlign: j ? 'center' : 'left' }}>{c}</th>)}</tr></thead><tbody>
            {g.byFiscal.rows.map((r, i) => <tr key={i} style={String(r[0]).startsWith('Total') ? { fontWeight: 700, background: '#eef3f8' } : undefined}>{r.map((v, j) => { const nums = j === 1 && onOpenProcesses ? g.fiscalNumbers?.[String(r[0])] : undefined, txt = typeof v === 'number' ? v.toLocaleString('pt-BR') : v
              return <td key={j} style={{ textAlign: j ? 'center' : 'left' }}>{nums?.length ? <a href="#" title="Ver estes processos na aba Processos" onClick={(e) => { e.preventDefault(); onOpenProcesses!(nums, `Meta ${g.id} — ${String(r[0]) === 'Total' ? 'todos os fiscais' : String(r[0])}`) }}>{txt}</a> : txt}</td> })}</tr>)}</tbody></table></div></details>}
        <label style={{ display: 'block', fontSize: 12 }}>Observações (editável pela coordenação)<textarea value={noteOf(g)} onChange={(e) => setNote(g.id, e.target.value)} rows={3} placeholder="Escreva aqui as observações desta meta" style={{ width: '100%', marginTop: 3, fontSize: 12 }} /></label>
        {notes[g.id] !== undefined && notes[g.id] !== (g.note ?? '') && <button type="button" className="link-button" style={{ fontSize: 12 }} onClick={() => resetNote(g.id)}>{g.note ? 'Voltar ao texto automático' : 'Limpar'}</button>}
      </section>)}
    </div></div>
}

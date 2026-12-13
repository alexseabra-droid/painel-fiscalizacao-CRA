import { MetaProgress } from './MetaProgress'
import { useMemo, useState } from 'react'
import { META_YEAR, OFICIO_PROJECTION_DATE, TARGET_PERCENT } from '../lib/config'
import { ALL_FISCALS_LABEL, computeFiscalGoalEvolution, finalizationYears, type FiscalGoalRow } from '../lib/dashboards'
import { formatPercent, monthLabel } from '../lib/format'
import { computeMeta, isHighlightedFiscal, type MetaRow, metaClosed } from '../lib/meta'
import type { ProcessingResult } from '../lib/processData'

const short = (month: string) => monthLabel(month).replace(' de ', '/').slice(0, 3) + '/' + month.slice(2, 4)
const pctTxt = Math.round(TARGET_PERCENT * 100)
const n = (v: number) => v.toLocaleString('pt-BR')

export function TrendCell({ row }: { row: MetaRow }) {
  const box: React.CSSProperties = { background: '#d9f5e3', color: '#0b6b3a', borderLeft: '4px solid #1faa59' }
  const base: React.CSSProperties = { display: 'inline-block', padding: '5px 10px', borderRadius: 8, fontWeight: 800, fontSize: 13, color: '#fff' }
  const ok = row.projectedReaches
  return <td style={{ ...box, padding: '8px 10px', minWidth: 170 }}>
    <span style={{ ...base, background: '#1faa59', boxShadow: '0 2px 8px rgba(31,170,89,.35)' }}>▲ {n(row.oficioPending)} em Ofício CFA</span>
    <div style={{ fontSize: 12, marginTop: 4, fontWeight: 700 }}>{!row.applies ? 'sem meta (Projeto IA)' : row.reached ? '✔ meta já atingida' : ok ? `✔ BATE A META: ${n(row.projected)}/${n(row.target)}` : <span style={{ color: '#b42318' }}>✖ NÃO BATE: {n(row.projected)}/{n(row.target)} · faltam {n(row.projectedMissing)}</span>}</div></td>
}

function status(row: MetaRow) {
  if (!row.applies) return 'Sem meta (Projeto IA)'
  return row.reached ? 'Meta atingida' : `Faltam ${n(row.missing)}`
}

/** Conferência da contagem de Ofício Recurso ao CFA: o módulo Processos conta todos; a meta só conta os abertos no ano dos fiscais com meta. */
export function OficioNote({ result, meta }: { result: ProcessingResult; meta: NonNullable<ReturnType<typeof computeMeta>> }) {
  const module = result.allProcesses.filter((r) => r.currentPhase === 'Ofício Recurso ao CFA').length
  const withGoal = meta.total.oficioPending
  const withoutGoal = meta.rows.filter((r) => !r.applies).reduce((sum, r) => sum + r.oficioPending, 0)
  const outside = module - withGoal - withoutGoal
  // Por fiscal: Acompanhamento dos Processos × meta. Fora da meta: abertos antes de 2026, abertos em janeiro (linha do Projeto IA) e prazo depois de 30/12.
  const rec = new Map(result.processRecords.map((r) => [r.number, r]))
  const iaName = meta.rows.find((r) => !r.applies)?.fiscal
  const perFiscal = meta.rows.map((row) => {
    const list = result.allProcesses.filter((r) => r.currentPhase === 'Ofício Recurso ao CFA' && r.fiscal === row.fiscal)
    // abertos em janeiro de fiscais com meta passam para a linha do Projeto IA (regra de 09/12/2026): entram na contagem dela
    const janFrom = (name: string) => result.allProcesses.filter((r) => r.currentPhase === 'Ofício Recurso ao CFA' && r.fiscal === name && rec.get(r.processNumber)?.year === META_YEAR && rec.get(r.processNumber)?.firstDate?.getMonth() === 0).length
    const old = list.filter((r) => (rec.get(r.processNumber)?.year ?? META_YEAR) < META_YEAR).length
    const jan = row.applies ? janFrom(row.fiscal) : 0
    const late = list.filter((r) => { const q = rec.get(r.processNumber); return q && q.year === META_YEAR && q.oficioDue && q.oficioDue > OFICIO_PROJECTION_DATE }).length
    const gained = !row.applies && iaName === row.fiscal ? meta.rows.filter((x) => x.applies).reduce((sum, x) => sum + janFrom(x.fiscal), 0) : 0
    return { row, total: list.length, old, jan, late, gained }
  })
  return <div style={{ fontSize: 13, margin: '10px 0 0' }}>
    <p style={{ fontSize: 13, margin: '10px 0 0' }}><strong>Conferência de Ofício Recurso ao CFA:</strong> o módulo Processos mostra {n(module)} = {n(withGoal)} dos fiscais com meta (linha Total) + {n(withoutGoal)} do Projeto IA (sem meta, fora do Total) + {n(outside)} de processos abertos em outros anos (não contam para a meta). A soma da coluna inclui o Projeto IA: {n(withGoal + withoutGoal)}.</p>
    <p style={{ margin: '8px 0 2px' }}><strong>Por fiscal (Acompanhamento dos Processos × meta):</strong></p>
    <ul style={{ margin: 0, paddingLeft: 18 }}>{perFiscal.map(({ row, total, old, jan, late, gained }) => <li key={row.fiscal}>{row.fiscal}: {n(total)} em Ofício no Acompanhamento; {n(row.oficioPending)} na meta{old ? `; ${n(old)} aberto(s) antes de ${META_YEAR}` : ''}{jan ? `; ${n(jan)} aberto(s) em janeiro (contam na linha do Projeto IA)` : ''}{late ? `; ${n(late)} com prazo após 30/12` : ''}{gained ? `; inclui ${n(gained)} abertos em janeiro dos demais fiscais` : ''}.</li>)}</ul>
  </div>
}

export function FiscalGoalEvolution({ result }: { result: ProcessingResult }) {
  const meta = useMemo(() => computeMeta(result), [result])
  const asOf = result.generatedAt

  return <div className="fiscal-dashboard"><div className="section-heading compact"><div><p className="eyebrow">EVOLUÇÃO DA META POR FISCAL</p><h3>Meta de {pctTxt}% dos processos abertos em {META_YEAR}</h3>
    <p>A meta é finalizar {pctTxt}% dos processos abertos em {META_YEAR} (número do processo do ano) por cada fiscal, sem Projeto IA. Abertos em janeiro ficam só no total geral, na linha do Projeto IA. Finalizado: arquivado, notificação de débito ou enviado recurso ao CFA.</p></div></div>
    {metaClosed(asOf) && <p className="meta-closed" role="note"><strong>Meta de {META_YEAR} encerrada.</strong> Resultado final em 31/12/{META_YEAR}: as finalizações de {META_YEAR + 1} em diante não entram nesta meta.</p>}

    {meta && meta.rows.length > 0 ? <div className="fiscal-dashboard-table-wrap"><table className="fiscal-dashboard-table mf-table"><thead><tr><th>Fiscal</th><th>Abertos em {META_YEAR}</th><th>Meta ({pctTxt}%)</th><th>Finalizados</th><th style={{ textAlign: 'left' }}>Andamento da meta</th><th>Faltam</th><th style={{ background: '#d9f5e3', color: '#0b6b3a' }}>▲ Ofício → Débito até 30/12</th><th>Situação</th></tr></thead><tbody>
      {meta.rows.map((r) => <tr key={r.fiscal}><td><strong>{r.fiscal}</strong></td><td className="dashboard-number">{n(r.base)}</td><td className="dashboard-number">{r.applies ? n(r.target) : '—'}</td><td className="dashboard-number">{n(r.finalized)}</td><td>{r.applies ? <MetaProgress m={r} pct={pctTxt} /> : <small>{formatPercent(r.pct)} dos abertos · sem meta</small>}</td><td className="dashboard-number">{r.applies ? n(r.missing) : '—'}</td><TrendCell row={r} /><td><span className="target-badge" style={r.applies ? { background: r.reached ? '#e3f6f3' : '#fdeceb', color: r.reached ? '#127a6f' : '#b02a2a' } : undefined}>{status(r).toUpperCase()}</span></td></tr>)}
      <tr style={{ fontWeight: 700 }}><td>{meta.total.fiscal}</td><td className="dashboard-number">{n(meta.total.base)}</td><td className="dashboard-number">{n(meta.total.target)}</td><td className="dashboard-number">{n(meta.total.finalized)}</td><td><MetaProgress m={meta.total} pct={pctTxt} /></td><td className="dashboard-number">{n(meta.total.missing)}</td><TrendCell row={meta.total} /><td>{status(meta.total)}</td></tr>
    </tbody></table></div> : <p>Não há processos abertos em {META_YEAR} nas bases carregadas.</p>}
    {meta && meta.rows.length > 0 && <OficioNote result={result} meta={meta} />}

  </div>
}

const PALETTE = ['#2d5bff', '#1faa59', '#e0a100', '#8a4fff', '#d1495b']
const IA_COLOR = '#9db0cc'

/** Finalizados por mês: um gráfico de colunas empilhadas por fiscal + uma tabela compacta (fiscal × mês). */
export function MonthlyFinalized({ result }: { result: ProcessingResult }) {
  const years = useMemo(() => finalizationYears(result), [result])
  const [year, setYear] = useState(years.includes(META_YEAR) ? String(META_YEAR) : 'all')
  const [fiscal, setFiscal] = useState('all')
  const now = result.generatedAt
  const all = useMemo(() => computeFiscalGoalEvolution(result, now, 12, year === 'all' ? null : Number(year), true), [result, year, now])
  const total = all.find((r) => r.fiscal === ALL_FISCALS_LABEL)
  const people = all.filter((r) => r.fiscal !== ALL_FISCALS_LABEL).sort((a, b) => Number(isHighlightedFiscal(a.fiscal)) - Number(isHighlightedFiscal(b.fiscal)) || a.fiscal.localeCompare(b.fiscal, 'pt-BR'))
  const shown = fiscal === 'all' ? people : people.filter((r) => r.fiscal === fiscal)
  const months = (total?.months || []).map((m) => m.month)
  const colorOf = (name: string) => (isHighlightedFiscal(name) ? IA_COLOR : PALETTE[people.filter((r) => !isHighlightedFiscal(r.fiscal)).findIndex((r) => r.fiscal === name) % PALETTE.length])
  const totals = months.map((_, i) => shown.reduce((a, r) => a + (r.months[i]?.finalized || 0), 0))
  const sum = totals.reduce((a, v) => a + v, 0)
  const active = totals.filter((v) => v > 0).length || 1
  const bestIdx = totals.indexOf(Math.max(...totals, 0))
  const currentKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const W = 760, H = 270, L = 38, R = 12, T = 26, B = 30
  const max = Math.max(10, ...totals), top = Math.ceil(max / 10) * 10
  const slot = (W - L - R) / Math.max(1, months.length), bw = Math.min(slot * 0.62, 52)
  const y = (v: number) => H - B - (v / top) * (H - T - B)

  return <div style={{ marginTop: 26 }}>
    <div className="section-heading compact" style={{ marginBottom: 8 }}><div><p className="eyebrow">FINALIZAÇÕES</p><h3>Processos finalizados por mês</h3>
      <p>Arquivado, notificação de débito ou enviado recurso ao CFA, por mês de finalização. O último mês pode estar em andamento (*).</p></div></div>
    <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', margin: '0 0 12px', alignItems: 'center' }}>
      <label>Ano: <select value={year} onChange={(event) => setYear(event.target.value)}><option value="all">Últimos 12 meses</option>{years.map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
      <label>Fiscal: <select value={fiscal} onChange={(event) => setFiscal(event.target.value)}><option value="all">Todos (empilhado)</option>{people.map((r) => <option key={r.fiscal} value={r.fiscal}>{r.fiscal.split(' ')[0]}</option>)}</select></label></div>
    {!months.length || !sum ? <p>Não há processos finalizados para este filtro.</p> : <>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', margin: '0 0 12px' }}>
        {[['Total no período', n(sum)], ['Média por mês', n(Math.round(sum / active))], ['Melhor mês', `${short(months[bestIdx])} · ${n(totals[bestIdx])}`]].map(([k, v]) => <div key={k} style={{ flex: '1 1 150px', background: '#fff', border: '1px solid #d6dfeb', borderRadius: 12, padding: '10px 14px' }}><small style={{ color: '#5c6b7a', display: 'block' }}>{k}</small><strong style={{ fontSize: 22 }}>{v}</strong></div>)}</div>
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', margin: '0 0 6px', fontSize: 13 }}>
        {shown.map((r) => <span key={r.fiscal} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><i style={{ width: 12, height: 12, borderRadius: 3, background: colorOf(r.fiscal), display: 'inline-block' }} />{r.fiscal.split(' ')[0]}{isHighlightedFiscal(r.fiscal) ? ' (Projeto IA)' : ''}</span>)}</div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Processos finalizados por mês" style={{ width: '100%', height: 'auto', display: 'block', background: '#fff', border: '1px solid #d6dfeb', borderRadius: 12 }}>
        {[0, 0.5, 1].map((f) => <g key={f}><line x1={L} x2={W - R} y1={y(top * f)} y2={y(top * f)} stroke="#e3e9f1" /><text x={L - 6} y={y(top * f) + 4} fontSize="10" textAnchor="end" fill="#5c6b7a">{Math.round(top * f)}</text></g>)}
        {months.map((month, i) => { const cx = L + slot * i + slot / 2; let acc = 0
          return <g key={month} opacity={month === currentKey ? 0.75 : 1}>
            {shown.map((r) => { const v = r.months[i]?.finalized || 0; if (!v) return null; const y0 = y(acc), y1 = y(acc + v); acc += v
              return <g key={r.fiscal}><rect x={cx - bw / 2} y={y1} width={bw} height={y0 - y1} fill={colorOf(r.fiscal)}><title>{`${r.fiscal}: ${v} em ${monthLabel(month)}`}</title></rect>
                {y0 - y1 >= 15 && <text x={cx} y={y1 + (y0 - y1) / 2 + 4} fontSize="10.5" textAnchor="middle" fill={isHighlightedFiscal(r.fiscal) ? '#14213d' : '#fff'} fontWeight="700">{v}</text>}</g> })}
            <text x={cx} y={y(acc) - 6} fontSize="12" textAnchor="middle" fill="#14213d" fontWeight="800">{acc || ''}</text>
            <text x={cx} y={H - 10} fontSize="11" textAnchor="middle" fill="#5c6b7a">{short(month)}{month === currentKey ? '*' : ''}</text></g> })}
      </svg>
      <div className="fiscal-dashboard-table-wrap" style={{ marginTop: 12 }}><table className="fiscal-dashboard-table mf-table"><thead><tr><th>Fiscal</th>{months.map((m) => <th key={m}>{short(m)}</th>)}<th>Total</th></tr></thead><tbody>
        {shown.map((r) => <tr key={r.fiscal}><td><i style={{ width: 10, height: 10, borderRadius: 2, background: colorOf(r.fiscal), display: 'inline-block', marginRight: 6 }} /><strong>{r.fiscal.split(' ')[0]}</strong></td>{r.months.map((m) => <td key={m.month} className="dashboard-number">{m.finalized || '·'}</td>)}<td className="dashboard-number"><strong>{n(r.months.reduce((a, m) => a + m.finalized, 0))}</strong></td></tr>)}
        {shown.length > 1 && <tr style={{ fontWeight: 800, background: '#f4f7fb' }}><td>Total</td>{totals.map((v, i) => <td key={months[i]} className="dashboard-number">{v}</td>)}<td className="dashboard-number">{n(sum)}</td></tr>}
      </tbody></table></div></>}
  </div>
}

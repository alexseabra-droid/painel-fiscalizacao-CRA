import { useMemo } from 'react'
import { L } from '../lib/config'
import { fiscalGoalMatrix } from '../lib/fiscalSectorGoals'
import { computeSectorGoals } from '../lib/sectorGoals'
import type { ProcessingResult, RawRow } from '../lib/processData'

const n = (v: number) => v.toLocaleString('pt-BR')
const first = (s: string) => s.split(' ')[0]
const th: React.CSSProperties = { padding: '8px 6px', fontSize: 11, color: '#5c6b7a', borderBottom: '2px solid #cfd8e6', textAlign: 'center', verticalAlign: 'bottom', lineHeight: 1.25, letterSpacing: 0, textTransform: 'none', minWidth: 96 }
const td: React.CSSProperties = { padding: '8px 6px', borderBottom: '1px solid #e6ecf3', textAlign: 'center', fontVariantNumeric: 'tabular-nums', verticalAlign: 'top' }

/** Aba Metas dos Fiscais (pedido de 11/12/2026): metas do setor desmembradas por fiscal, com a meta individual onde o setor define. */
export function FiscalSectorGoals({ rows, extras, result, onOpenProcesses }: { rows: RawRow[]; extras: Record<string, string[]>; result: ProcessingResult; onOpenProcesses: (numbers: string[], label: string) => void }) {
  const m = useMemo(() => fiscalGoalMatrix(computeSectorGoals(rows, extras, result), result), [rows, extras, result])
  if (!m.cols.length || !m.rows.length) return null
  return <div className="fiscal-dashboard">
    <div className="section-heading compact"><div><p className="eyebrow">METAS POR FISCAL</p><h3>Metas individuais dos fiscais</h3>
      <p>Meta proporcional de cada fiscal (sem o Projeto IA): metas 1, 2 e 3 = meta do setor dividida pelos {m.fiscais} fiscais; meta 4 = mínimo de 70% do que o fiscal abriu nas metas 1, 2 e 3 (feitos = desses, os que chegaram a fase final); meta 7 = 80% do que abriu na meta 1; meta 8 = 80% do que abriu na meta 2. Clique no número para ver os processos.</p>
      {m.naBase < m.fiscais && <p role="status" style={{ margin: '6px 0 0', padding: '8px 12px', borderRadius: 8, background: '#fff4d6', border: '1px solid #e2b93b', fontSize: 13 }}>A base carregada tem {m.naBase === 1 ? 'só 1 fiscal' : `só ${m.naBase} fiscais`} dos {m.fiscais} do setor: cada um aparece com a sua meta individual (a meta do setor continua dividida pelos {m.fiscais}).</p>}</div></div>
    <div className="fiscal-dashboard-table-wrap"><table style={{ width: '100%', borderCollapse: 'collapse' }}>
      <thead><tr><th style={{ ...th, textAlign: 'left' }}>{L('Fiscal')}</th>{m.cols.map((c) => <th key={c.id} style={th}><span style={{ color: '#13315c' }}>{c.label.split(' • ')[0]}</span><br />{c.label.split(' • ')[1]}<br /><span style={{ fontWeight: 400 }}>{c.rule}</span></th>)}</tr></thead>
      <tbody>
        {m.rows.map((r) => <tr key={r.fiscal}><td style={{ ...td, textAlign: 'left' }}><strong>{first(r.fiscal)}</strong></td>
          {m.cols.map((c) => { const x = r.cells[c.id]
            if (!x) return <td key={c.id} style={td}>—</td>
            const val = x.numbers?.length ? <a href="#" title="Ver estes processos na aba Processos" onClick={(e) => { e.preventDefault(); onOpenProcesses(x.numbers!, `Meta ${c.id} — ${r.fiscal}`) }}>{n(x.done)}</a> : n(x.done)
            const ok = x.target ? x.done >= x.target : null
            return <td key={c.id} style={td}><strong style={{ fontSize: 15 }}>{val}</strong>
              {x.target ? <><span style={{ opacity: .7 }}> de {n(x.target)}</span><br /><span style={{ fontWeight: 700, color: ok ? '#0b7d4e' : '#b42318' }}>{x.pct}{ok ? ' ✓' : ''}</span></> : null}</td> })}</tr>)}
        <tr style={{ fontWeight: 700, background: '#f4f7fb' }}><td style={{ ...td, textAlign: 'left' }}>Realizado dos fiscais</td>{m.cols.map((c) => <td key={c.id} style={td}>{n(c.totalDone)}</td>)}</tr>
      </tbody></table></div>
  </div>
}

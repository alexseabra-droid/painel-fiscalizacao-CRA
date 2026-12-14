import { useMemo, useState } from 'react'
import { L } from '../lib/config'
import { computeOndeEsta, type LocalResumo } from '../lib/ondeEsta'
import type { RawRow } from '../lib/processData'

const n = (v: number) => v.toLocaleString('pt-BR')
const dt = (d: Date | null) => (d ? d.toLocaleDateString('pt-BR') : '—')
const first = (s: string) => s.split(' ')[0]
const th: React.CSSProperties = { textAlign: 'left', padding: '6px 8px', fontSize: 12, color: '#5c6b7a', borderBottom: '2px solid #cfd8e6' }
const td: React.CSSProperties = { padding: '6px 8px', borderBottom: '1px solid #e6ecf3', fontSize: 13 }
const card: React.CSSProperties = { flex: '1 1 300px', padding: '14px 16px', border: '1px solid #cfd8e6', borderRadius: 12, background: '#fff' }

/** Aba "Outras informações" (pedido de 10/12/2026): dados úteis que não pertencem às outras abas. Hoje: processos no Jurídico e no CFA. */
export function OutrasInformacoes({ rows, asOf, onOpenProcess, onFilter }: { rows: RawRow[]; asOf: Date; onOpenProcess: (number: string) => void; onFilter?: (place: string) => void }) {
  const data = useMemo(() => computeOndeEsta(rows, asOf), [rows, asOf])
  return <div className="fiscal-dashboard">
    <div className="section-heading compact"><div><p className="eyebrow">OUTRAS INFORMAÇÕES</p><h3>Onde estão os processos fora do setor</h3>
      <p>Pelo último andamento de cada processo, sem contar os de AR. Jurídico: "PAF tramitado ao Jurídico". CFA: "em grau de recurso no CFA", "apresentou recurso ao CFA" ou "ofício remessa ao CFA". Dias contados até {dt(asOf)}.</p>
      <p style={{ fontSize: 13, color: '#8a5a00', background: '#fff6e0', padding: '6px 10px', borderRadius: 6 }}>Atenção: depende do lançamento dos andamentos no SisDoc, que pode estar incompleto. Use para acompanhamento interno; esta informação não entra nos relatórios nem nas apresentações.</p></div></div>
    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>{data.map((l) => <div key={l.local} style={card}>
      <small style={{ opacity: .7 }}>{l.label.toUpperCase()}</small>
      <div style={{ fontSize: 26, fontWeight: 800, color: '#13315c' }}>{n(l.total)} processos</div>
      <div style={{ fontSize: 13 }}>{l.medianDays !== null ? <>Tempo típico lá: <b>{n(l.medianDays)} dias</b> (mediana) • </> : null}há mais de 180 dias: <b style={{ color: l.over180 ? '#b42318' : undefined }}>{n(l.over180)}</b>{l.oldest && <> • mais antigo desde {dt(l.oldest)}</>}</div>
      <div style={{ fontSize: 13, marginTop: 6 }}>{l.byFiscal.map((f) => `${first(f.fiscal)} ${n(f.total)}`).join(' • ')}</div>
      {onFilter && <button type="button" className="ghost-button" style={{ marginTop: 8 }} onClick={() => onFilter(l.local === 'juridico' ? 'No Jurídico' : 'No CFA')}>Acompanhar na aba Processos →</button>}
    </div>)}</div>
    {data.map((l) => <Lista key={l.local} l={l} onOpenProcess={onOpenProcess} />)}
  </div>
}

function Lista({ l, onOpenProcess }: { l: LocalResumo; onOpenProcess: (number: string) => void }) {
  const [open, setOpen] = useState(false)
  if (!l.total) return null
  return <details open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)} style={{ marginBottom: 12 }}>
    <summary style={{ cursor: 'pointer', fontWeight: 700 }}>{l.label}: lista ({n(l.total)}), do mais antigo ao mais recente</summary>
    {open && <div className="fiscal-dashboard-table-wrap"><table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 8 }}>
      <thead><tr><th style={th}>{L('Processo')}</th><th style={th}>{L('Fiscal')}</th><th style={th}>{L('Fiscalizado')}</th><th style={th}>Desde</th><th style={{ ...th, textAlign: 'right' }}>Dias</th><th style={th}>Último andamento</th></tr></thead>
      <tbody>{l.list.map((p) => <tr key={p.number}>
        <td style={td}><button type="button" className="ghost-button" style={{ padding: 0 }} onClick={() => onOpenProcess(p.number)} title="Abrir na aba Processos">{p.number}</button></td>
        <td style={td}>{first(p.fiscal)}</td><td style={td}>{p.inspected}</td><td style={td}>{dt(p.since)}</td>
        <td style={{ ...td, textAlign: 'right', color: (p.days ?? 0) > 180 ? '#b42318' : undefined, fontWeight: (p.days ?? 0) > 180 ? 700 : undefined }}>{p.days ?? '—'}</td><td style={td}>{p.andamento}</td></tr>)}</tbody>
    </table></div>}
  </details>
}

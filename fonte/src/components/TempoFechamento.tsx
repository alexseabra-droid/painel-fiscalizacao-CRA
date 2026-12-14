import { useMemo, useState } from 'react'
import { META_YEAR, L } from '../lib/config'
import { computeTempoFechamento, type TempoStats } from '../lib/tempoFechamento'
import type { ProcessingResult } from '../lib/processData'

const n = (v: number) => v.toLocaleString('pt-BR')
const first = (s: string) => s.split(' ')[0]
const th: React.CSSProperties = { padding: '8px 6px', fontSize: 11, color: '#5c6b7a', borderBottom: '2px solid #cfd8e6', textAlign: 'center', verticalAlign: 'bottom', textTransform: 'none', letterSpacing: 0 }
const td: React.CSSProperties = { padding: '8px 6px', borderBottom: '1px solid #e6ecf3', textAlign: 'center', fontVariantNumeric: 'tabular-nums' }
const sep: React.CSSProperties = { borderLeft: '2px solid #cfd8e6' }
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

function Cells({ s, base, left }: { s: TempoStats; base?: TempoStats; left?: boolean }) {
  const diff = base && s.avg !== null && base.avg !== null ? s.avg - base.avg : null
  return <>
    <td style={{ ...td, ...(left ? sep : {}) }}>{n(s.closed)}</td>
    <td style={td}><strong style={{ fontSize: 15 }}>{s.avg === null ? '—' : `${n(s.avg)} dias`}</strong>
      {diff !== null && diff !== 0 && <><br /><span style={{ fontSize: 12, fontWeight: 700, color: diff < 0 ? '#0b7d4e' : '#b42318' }}>{diff < 0 ? '▼' : '▲'} {n(Math.abs(diff))} dias</span></>}</td>
    <td style={td}>{s.median === null ? '—' : `${n(s.median)} dias`}</td>
  </>
}

/** Aba Metas dos Fiscais (pedido de 11/12/2026): tempo médio de fechamento no ano × dos fechados desde uma data (padrão 01/10). */
export function TempoFechamento({ result }: { result: ProcessingResult }) {
  const [since, setSince] = useState(iso(new Date(META_YEAR, 9, 1)))
  const d = useMemo(() => computeTempoFechamento(result, new Date(since + 'T00:00:00')), [result, since])
  if (!d.rows.length) return null
  const label = new Date(since + 'T00:00:00').toLocaleDateString('pt-BR')
  return <div className="fiscal-dashboard">
    <div className="section-heading compact"><div><p className="eyebrow">TEMPO DE FECHAMENTO</p><h3>Média de dias para fechar os processos abertos em {META_YEAR}</h3>
      <p>Dias do 1º andamento até a fase final (arquivado, notificação de débito ou recurso ao CFA; ofício vencido conta na data do vencimento, como na meta). À direita, só os fechados a partir da data escolhida: mostra se o ritmo recente melhorou (▼ verde = mais rápido que a média do ano).</p></div></div>
    <p style={{ margin: '0 0 8px' }}><label>Fechados a partir de: <input type="date" value={since} onChange={(e) => e.target.value && setSince(e.target.value)} /></label></p>
    <div className="fiscal-dashboard-table-wrap"><table style={{ width: '100%', borderCollapse: 'collapse' }}>
      <thead>
        <tr><th style={th} /><th style={th} colSpan={3}>Ano de {META_YEAR} (todos os fechados)</th><th style={{ ...th, ...sep }} colSpan={3}>Fechados a partir de {label}</th></tr>
        <tr><th style={{ ...th, textAlign: 'left' }}>{L('Fiscal')}</th><th style={th}>Fechados</th><th style={th}>Média</th><th style={th}>Mediana</th><th style={{ ...th, ...sep }}>Fechados</th><th style={th}>Média</th><th style={th}>Mediana</th></tr></thead>
      <tbody>
        {d.rows.map((r) => <tr key={r.fiscal} style={r.ia ? { color: '#5c6b7a' } : undefined}><td style={{ ...td, textAlign: 'left' }}><strong>{first(r.fiscal)}</strong>{r.ia && <span style={{ fontSize: 12 }}> (Projeto IA)</span>}</td><Cells s={r.year} /><Cells s={r.since} base={r.year} left /></tr>)}
        <tr style={{ fontWeight: 700, background: '#f4f7fb' }}><td style={{ ...td, textAlign: 'left' }}>{d.total.fiscal}</td><Cells s={d.total.year} /><Cells s={d.total.since} base={d.total.year} left /></tr>
      </tbody></table></div>
  </div>
}

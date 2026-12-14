import { computeStatusDashboardRows } from '../lib/dashboards'
import { useMemo } from 'react'
import { IA_NAME, META_RULES, META_YEAR, TARGET_PERCENT, L } from '../lib/config'
import { formatPercent } from '../lib/format'
import { MetaProgress as Progress } from './MetaProgress'
import { OficioNote, TrendCell } from './FiscalGoalEvolution'
import { computeMeta, type MetaRow, metaClosed } from '../lib/meta'
import { FINAL_PHASES, type ProcessingResult } from '../lib/processData'
import type { ProcessFilters } from '../lib/filters'
import { portfolioPeriod, portfolioRows } from '../lib/overview'
export { portfolioPeriod }

const n = (v: number) => v.toLocaleString('pt-BR')
const first = (name: string) => name.split(' ')[0]
const th: React.CSSProperties = { textAlign: 'right', padding: '8px 6px', fontSize: 11, letterSpacing: 0, lineHeight: 1.2, color: '#5c6b7a', borderBottom: '2px solid #cfd8e6', whiteSpace: 'normal', verticalAlign: 'bottom' }
const td: React.CSSProperties = { textAlign: 'right', padding: '9px 6px', borderBottom: '1px solid #e6ecf3', fontVariantNumeric: 'tabular-nums' }

type Row = { fiscal: string; active: number; meta: MetaRow | null }



/** Visão do gestor: uma única tabela por fiscal (carteira, vencidos e meta) + leituras objetivas. Substitui três painéis que repetiam números. */
/** Aba "Metas dos Fiscais" (pedido de 10/12/2026): `meta`; Visão geral: `carteira` (no CRA-BA a meta saiu da Visão geral para a aba própria). */
export function ManagerOverview({ result, onPick, mode = 'carteira' }: { result: ProcessingResult; onPick: (patch: Partial<ProcessFilters>) => void; mode?: 'carteira' | 'meta' }) {
  return META_RULES && mode === 'meta' ? <MetaOverview result={result} onPick={onPick} /> : <PortfolioOverview result={result} onPick={onPick} />
}

/** Outros regionais: só a carteira por fiscal (o que a planilha tem), sem metas. */
function PortfolioOverview({ result, onPick }: { result: ProcessingResult; onPick: (patch: Partial<ProcessFilters>) => void }) {
  const { rows, sum } = portfolioRows(result)
  const period = portfolioPeriod(result)
  return <div className="fiscal-dashboard">
    <div className="section-heading compact"><div><p className="eyebrow">VISÃO DO GESTOR</p><h3>Carteira por fiscal {period.label && <span style={{ fontSize: '0.8em', fontWeight: 600, color: '#1f5fa8' }}>• {period.label}</span>}</h3>
      <p>Período: <strong>{period.label || 'sem processos'}</strong> (ano no número do processo){period.asOf && <> • situação em <strong>{period.asOf}</strong></>}. Para outro período, use “Ano dos processos” acima. Processos da planilha carregada. Finalizado: arquivado, notificação de débito ou recurso. Clique em um fiscal para ver seus processos.</p></div></div>
    <div className="fiscal-dashboard-table-wrap"><table style={{ width: '100%', borderCollapse: 'collapse' }}>
      <thead><tr><th style={{ ...th, textAlign: 'left' }}>{L('Fiscal')}</th><th style={th}>Ativos</th><th style={th}>Finalizados</th><th style={th}>Total</th><th style={th}>% finalizado</th></tr></thead>
      <tbody>
        {rows.map((r) => <tr key={r.fiscal} style={{ cursor: 'pointer' }} onClick={() => onPick({ fiscal: r.fiscal, view: 'Ativos' } as Partial<ProcessFilters>)} title="Filtrar processos deste fiscal">
          <td style={{ ...td, textAlign: 'left' }}><strong>{first(r.fiscal)}</strong></td><td style={td}>{n(r.active)}</td><td style={td}>{n(r.finalized)}</td><td style={td}>{n(r.total)}</td><td style={td}>{formatPercent(r.total ? r.finalized / r.total : 0)}</td></tr>)}
        <tr style={{ fontWeight: 700, background: '#f4f7fb' }}><td style={{ ...td, textAlign: 'left' }}>Total</td><td style={td}>{n(sum.active)}</td><td style={td}>{n(sum.finalized)}</td><td style={td}>{n(sum.total)}</td><td style={td}>{formatPercent(sum.total ? sum.finalized / sum.total : 0)}</td></tr>
      </tbody></table></div>
  </div>
}

function MetaOverview({ result, onPick }: { result: ProcessingResult; onPick: (patch: Partial<ProcessFilters>) => void }) {
  const meta = useMemo(() => computeMeta(result), [result])
  const rows: Row[] = useMemo(() => result.reports.filter((r) => r.metrics.total > 0).map((r) => {
    const open = r.processes.filter((p) => !FINAL_PHASES.includes(p.currentPhase))
    return { fiscal: r.fiscal, active: open.length, meta: meta?.rows.find((m) => m.fiscal === r.fiscal) || null }
  }).sort((a, b) => b.active - a.active), [result, meta])
  const totalActive = rows.reduce((s, r) => s + r.active, 0)
  const t = meta?.total
  const pct = Math.round(TARGET_PERCENT * 100)
  const reading: string[] = []
  const closed = metaClosed(result.generatedAt)
  // Meta geral do setor não aparece em Metas dos Fiscais (pedido de 11/12/2026): só as metas individuais.
  const ia = computeStatusDashboardRows(result).find((r) => r.tone === 'ai')
  if (ia && ia.total > 0) reading.push(`Projeto IA (${result.iaSubjectNumbers ? 'assunto “PROJETO IA”' : 'desde 2025'}): ${n(ia.total)} processos criados com a IA, ${n(ia.active)} ativos e ${n(ia.finalized)} finalizados.`)
  const behind = (meta?.rows || []).filter((m) => m.applies && !m.reached).sort((a, b) => a.pct - b.pct)[0]
  if (behind && !closed) reading.push(`Mais atrasado na meta: ${first(behind.fiscal)}, com ${formatPercent(behind.target ? behind.finalized / behind.target : 0)} da meta realizada (faltam ${n(behind.missing)}).`)

  return <div className="fiscal-dashboard">
    <div className="section-heading compact"><div><p className="eyebrow">VISÃO DO GESTOR</p><h3>Carteira e meta de {pct}% por fiscal</h3>
      <p>Meta de {pct}% dos processos abertos em {META_YEAR} (número do processo do ano), sem Projeto IA. Feitos: processos desse grupo arquivados, em notificação de débito ou com recurso enviado ao CFA. Clique em um fiscal para ver os processos dele abertos no ano.</p></div></div>
    <ul style={{ margin: '0 0 14px', paddingLeft: 18, fontSize: 14, lineHeight: 1.6 }}>{reading.map((line) => <li key={line}>{line}</li>)}</ul>
    <div className="fiscal-dashboard-table-wrap"><table style={{ width: '100%', borderCollapse: 'collapse' }}>
      <thead><tr><th style={{ ...th, textAlign: 'left' }}>{L('Fiscal')}</th><th style={th}>Ativos</th><th style={th}>Abertos em {META_YEAR}</th><th style={th}>Meta {pct}%</th><th style={th}>Feitos</th><th style={th}>Faltam</th><th style={{ ...th, textAlign: 'left' }}>Andamento da meta</th><th style={{ ...th, textAlign: 'left', background: '#d9f5e3', color: '#0b6b3a' }}>▲ Ofício → Débito até 30/12</th></tr></thead>
      <tbody>
        {rows.map((r) => { const m = r.meta; return <tr key={r.fiscal} style={{ cursor: 'pointer' }} onClick={() => onPick({ fiscal: r.fiscal, year: String(META_YEAR) } as Partial<ProcessFilters>)} title="Filtrar processos deste fiscal abertos no ano">
          <td style={{ ...td, textAlign: 'left' }}><strong>{first(r.fiscal)}</strong></td><td style={td}>{n(r.active)}</td>
          {m ? <><td style={td}>{n(m.base)}</td><td style={td}>{m.applies ? n(m.target) : 'sem meta'}</td><td style={td}>{n(m.finalized)}</td><td style={td}>{m.applies ? n(m.missing) : '—'}</td>
            <td style={{ ...td, textAlign: 'left' }}>{m.applies ? <Progress m={m} pct={pct} plain /> : <small style={{ color: '#5c6b7a' }}>sem meta</small>}</td><TrendCell row={m} /></> : <td style={td} colSpan={6}>—</td>}</tr> })}
        <tr style={{ fontWeight: 700, background: '#f4f7fb' }}><td style={{ ...td, textAlign: 'left' }}>Total</td><td style={td}>{n(totalActive)}</td>
          <td style={td}>{t ? n(t.base) : '—'}</td><td style={td}>—</td><td style={td}>{t ? n(t.finalized) : '—'}</td><td style={td}>—</td><td style={td}>—</td><td style={td}>—</td></tr>
      </tbody></table></div>
    <p style={{ fontSize: 12, color: '#5c6b7a', margin: '8px 0 0' }}>Total soma só os fiscais sem Projeto IA, sem meta geral (cada fiscal tem a sua); a linha do {IA_NAME} mostra os abertos dele sem meta. Abertos em janeiro de {META_YEAR} ficam só no total geral, na linha do {IA_NAME}, fora da meta individual. Andamento da meta: Feitos ÷ Abertos (máximo 100%); o marcador vermelho é a meta de {pct}% (passar dele é bater a meta). Verde = meta atingida.</p>
    {meta && meta.rows.length > 0 && <OficioNote result={result} meta={meta} />}
  </div>
}

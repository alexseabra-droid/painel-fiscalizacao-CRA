import { useEffect, useState } from 'react'
import { ActivesChart } from './OverviewHighlights'
import { subscribeSummary, type MobileSummary as Summary, type SummaryState } from '../lib/summary'
import '../mobile.css'
import { META_RULES } from '../lib/config'
import { DiarioTab } from './DiarioTab'

const pct = (v: number) => `${(v * 100).toFixed(1).replace('.', ',')}%`
const when = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
const num = (v: number) => v.toLocaleString('pt-BR')

/** Visão resumida para celular (abra o link da página com #resumo no final). */
export function MobileSummary({ onOpenFull, owner = false }: { onOpenFull?: () => void; owner?: boolean }) {
  // Aba Diário de bordo no resumo do celular, só para o dono (o diário fica no banco do dono; nunca vai dentro do resumo publicado).
  const [aba, setAba] = useState<'resumo' | 'diario'>('resumo')
  const [state, setState] = useState<SummaryState>({ loading: true, summary: null, unavailable: false, stale: false })
  useEffect(() => subscribeSummary(setState), [])
  const s = state.summary

  return <div className="ms"><div className="ms-wrap">
    <div className="ms-head"><div><h1>Painel da Fiscalização CRA • Resumo</h1>
      <p className="ms-sub">{s ? `Atualizado em ${when(s.updatedAt)}` : 'Resumos da Visão geral'}</p></div>
      <span className="ms-sub" role="status" style={{ whiteSpace: 'nowrap' }}>{state.loading ? 'Conectando…' : state.stale ? '● Pode estar desatualizado' : '● Atualiza sozinho'}</span></div>

    {owner && <div role="tablist" aria-label="Seções do celular" style={{ display: 'flex', gap: 8, margin: '4px 0 14px' }}>
      {([['resumo', 'Resumo'], ['diario', 'Diário de bordo']] as const).map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={aba === id} className="ms-btn" onClick={() => setAba(id)} style={{ flex: 1, opacity: aba === id ? 1 : .55, fontWeight: aba === id ? 800 : 500 }}>{label}</button>)}</div>}
    {owner && aba === 'diario' ? <DiarioTab standalone /> : <>
    {!s && <div className="ms-msg" role="status">{state.loading ? 'Carregando o último resumo…' : state.unavailable
      ? 'Não consegui abrir o resumo. Ele é restrito ao criador do painel; confirme também que você está logado na sua conta Claude e com internet.'
      : 'Ainda não há resumo publicado. No computador, abra o Painel da Fiscalização CRA e processe as bases; o resumo chega aqui sozinho.'}</div>}

    {s && <SummaryView s={s} />}
    {onOpenFull && <p style={{ textAlign: 'center', marginTop: 22 }}><button className="ms-btn" onClick={onOpenFull}>Abrir o sistema completo</button></p>}
    </>}
  </div></div>
}

/** Conteúdo do resumo: só os resumos da Visão geral (Principais resultados e Carteira por fiscal). */
export function SummaryView({ s }: { s: Summary }) {
  return <>
    {s.version !== 2 && <div className="ms-msg" role="status">Este resumo é de uma versão anterior. No computador, publique o resumo de novo (Relatórios &gt; Resumo para o celular) para ver os resumos da Visão geral.</div>}
    {s.version === 2 && <>
      {s.overview.cards.filter((c) => !c.screenOnly).length > 0 && <><h2>Principais resultados de {s.overview.year}</h2>
        <div className="ms-list">{s.overview.cards.filter((c) => !c.screenOnly).map((c) => <div className="ms-card" key={c.key}>
          <small className="ms-sub">{c.kicker}</small>
          <div style={{ fontSize: 22, fontWeight: 800, margin: '2px 0 6px' }}>{c.value}</div>
          {c.chart && <ActivesChart bars={c.chart} />}
          {c.table && <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, margin: '0 0 6px' }}><tbody>{c.table.map((r, i) => <tr key={i} className={i === 0 ? 'ms-sub' : ''}>{r.map((x, j) => <td key={j} style={{ padding: '2px 4px', borderBottom: '1px solid #e6ecf3', textAlign: j ? 'right' : 'left', fontWeight: /^= |^Ativos em/.test(r[0]) ? 700 : undefined }}>{x}</td>)}</tr>)}</tbody></table>}
          {c.goals && c.goals.map((g) => <div className="ms-row" key={g.id} style={{ padding: '3px 0', alignItems: 'baseline' }}><span>{g.id}. {g.label} <span className="ms-sub">({num(g.done)} de {num(g.planned)})</span></span><b className={g.reached ? 'ms-good' : 'ms-bad'}>{g.pctText}</b></div>)}
          {c.lines.map((l, i) => <p key={i} className={l.tone === 'good' || l.tone === 'money' ? 'ms-good' : l.tone === 'bad' ? 'ms-bad' : l.tone === 'muted' ? 'ms-sub' : ''} style={{ margin: '3px 0', ...(l.tone === 'money' ? { fontSize: 20, fontWeight: 800 } : {}) }}>{l.strong && <b>{l.strong} </b>}{l.text}</p>)}
        </div>)}</div></>}
      {!META_RULES && s.carteira.rows.length > 0 && <><h2>Carteira por fiscal{s.carteira.period ? ` • ${s.carteira.period}` : ''}</h2>
        <p className="ms-sub" style={{ margin: '0 0 6px' }}>Período: {s.carteira.period || 'sem processos'} (ano no número do processo){s.carteira.asOf ? ` • situação em ${s.carteira.asOf}` : ''}. Finalizado: arquivado, notificação de débito ou recurso.</p>
        <div className="ms-card"><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead><tr><th style={{ textAlign: 'left' }}>Fiscal</th><th style={{ textAlign: 'right' }}>Ativos</th><th style={{ textAlign: 'right' }}>Finaliz.</th><th style={{ textAlign: 'right' }}>Total</th><th style={{ textAlign: 'right' }}>%</th></tr></thead>
          <tbody>{s.carteira.rows.map((r) => <tr key={r.fiscal}><td>{r.fiscal}</td><td style={{ textAlign: 'right' }}>{num(r.active)}</td><td style={{ textAlign: 'right' }}>{num(r.finalized)}</td><td style={{ textAlign: 'right' }}>{num(r.total)}</td><td style={{ textAlign: 'right' }}>{pct(r.total ? r.finalized / r.total : 0)}</td></tr>)}
            <tr style={{ fontWeight: 700, borderTop: '1px solid #cfd8e6' }}><td>Total</td><td style={{ textAlign: 'right' }}>{num(s.carteira.sum.active)}</td><td style={{ textAlign: 'right' }}>{num(s.carteira.sum.finalized)}</td><td style={{ textAlign: 'right' }}>{num(s.carteira.sum.total)}</td><td style={{ textAlign: 'right' }}>{pct(s.carteira.sum.total ? s.carteira.sum.finalized / s.carteira.sum.total : 0)}</td></tr></tbody>
        </table></div></>}
    </>}
  </>
}

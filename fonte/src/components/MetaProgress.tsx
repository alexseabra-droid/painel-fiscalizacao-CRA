import { formatPercent } from '../lib/format'
import { META_YEAR } from '../lib/config'

/**
 * Andamento da meta numa célula só. Barra = Feitos ÷ Abertos (0 a 100%), com marcador no % da meta (70%): passar do marcador
 * é bater a meta. Número = o mesmo da barra (Feitos ÷ Abertos, máximo 100%), pedido do Alexandre em 09/12/2026; abaixo, % da meta realizada (máx. 100%).
 */
export function MetaProgress({ m, pct, of = `dos abertos em ${META_YEAR}`, plain = false }: { m: { finalized: number; target: number; pct: number; missing: number }; pct: number | string; of?: string; plain?: boolean }) {
  const done = Math.min(1, m.target ? m.finalized / m.target : 0), ok = m.missing === 0
  const bar = Math.min(1, m.pct)
  const mark = Number(pct)
  const color = ok ? '#127a6f' : '#1a56db'
  return <div style={{ minWidth: 190 }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div style={{ flex: 1, position: 'relative', paddingTop: 11 }} title={`${formatPercent(bar)} ${of} finalizados · marcador: meta de ${mark}% · ${formatPercent(done)} da meta realizada`}>
        <span style={{ position: 'absolute', top: 0, left: `${mark}%`, transform: 'translateX(-50%)', fontSize: 9, lineHeight: 1, fontWeight: 700, color: '#b42318' }}>{mark}%</span>
        <div style={{ height: 10, background: '#e6ecf3', borderRadius: 5, overflow: 'hidden' }}><div style={{ width: `${bar * 100}%`, height: '100%', background: color }} /></div>
        <span aria-hidden style={{ position: 'absolute', top: 9, bottom: -2, left: `${mark}%`, width: 2, marginLeft: -1, background: '#b42318', borderRadius: 1 }} />
      </div>
      <strong style={{ color, minWidth: 52 }}>{formatPercent(bar)}</strong></div>
    {plain ? (ok ? <small style={{ display: 'block', color: '#127a6f', marginTop: 3, textAlign: 'left' }}>meta atingida</small> : null)
      : <small style={{ display: 'block', color: '#5c6b7a', marginTop: 3, textAlign: 'left' }}>{formatPercent(done)} da meta realizada{ok ? ' · meta atingida' : ''}</small>}</div>
}

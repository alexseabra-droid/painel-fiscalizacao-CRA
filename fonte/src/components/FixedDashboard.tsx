import { META_YEAR, TARGET_PERCENT } from '../lib/config'
import { formatPercent } from '../lib/format'
import type { ProcessFilters } from '../lib/filters'
import type { MetaData } from '../lib/meta'

type Props = {
  hasResult: boolean
  active: number; finalized: number; overdue: number; dueSoon: number
  meta: MetaData | null
  yearFilter: string; allYears: string; yearOptions: string[]; onYear: (year: string) => void
  baseDate: string
  onPick: (patch: Partial<ProcessFilters>) => void
}
const n = (v: number) => v.toLocaleString('pt-BR')

/** Dashboard fixo no topo (no lugar da faixa "13 dias de prazo"): números principais sempre à vista, com o filtro de ano. */
export function FixedDashboard({ hasResult, active, finalized, overdue, dueSoon, meta, yearFilter, allYears, yearOptions, onYear, baseDate, onPick }: Props) {
  const metaApplies = yearFilter === allYears || Number(yearFilter) === META_YEAR
  const total = meta?.total
  const tile = (label: string, value: string, patch: Partial<ProcessFilters> | null, alert = false) =>
    <button type="button" className="fd-tile" disabled={!hasResult || !patch} onClick={() => patch && onPick(patch)} title={patch ? 'Filtrar a tabela de processos' : undefined}>
      <span className="fd-label">{label}</span><strong className={alert ? 'fd-alert' : undefined}>{value}</strong></button>
  return <section className="fixed-dash" aria-label="Painel fixo">
    <div className="fd-head"><div><p className="eyebrow light">PAINEL DA FISCALIZAÇÃO CRA</p><h2>{hasResult ? 'Situação dos processos' : 'Carregue as bases'}</h2>
      <p className="fd-sub">{hasResult ? `Base de ${baseDate}` : 'O cruzamento fica por conta do sistema; os números aparecem aqui.'}</p></div>
      {hasResult && <label className="fd-year">Ano dos processos<select value={yearFilter} onChange={(event) => onYear(event.target.value)}><option value={allYears}>{allYears}</option>{yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}</select></label>}</div>
    <div className="fd-tiles">
      {tile('Ativos', hasResult ? n(active) : '—', { view: 'Ativos' })}
      {tile('Finalizados', hasResult ? n(finalized) : '—', { view: 'Finalizados' })}
      {tile('Vencidos', hasResult ? n(overdue) : '—', { view: 'Ativos', due: 'Vencidos' }, overdue > 0)}
      {tile('A vencer (3 dias)', hasResult ? n(dueSoon) : '—', { view: 'Ativos', due: 'A vencer' })}
      <div className="fd-tile fd-meta" aria-live="polite">
        <span className="fd-label">Meta {Math.round(TARGET_PERCENT * 100)}% · abertos em {META_YEAR} (sem IA)</span>
        {!hasResult ? <strong>—</strong> : !metaApplies ? <strong className="fd-muted">Não se aplica a {yearFilter}</strong> : total && total.base > 0 ? <>
          <strong className={total.reached ? 'fd-good' : undefined}>{formatPercent(total.pct)}</strong>
          <span className="fd-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, total.pct * 100)}%` }} /><b style={{ left: `${TARGET_PERCENT * 100}%` }} /></span>
          <span className="fd-sub">{n(total.finalized)} de {n(total.base)} · {total.reached ? 'meta atingida' : `faltam ${n(total.missing)} para a meta`}</span></> : <strong className="fd-muted">Sem processos no ano</strong>}
      </div>
    </div>
  </section>
}

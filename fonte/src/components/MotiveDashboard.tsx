import { useMemo, useState } from 'react'
import { L } from '../lib/config'
import { computeMotives } from '../lib/dashboards'
import { ProcessFilters } from '../lib/filters'
import { processYear } from '../lib/format'
import type { ProcessingResult } from '../lib/processData'

type Props = { result: ProcessingResult; onPick: (patch: Partial<ProcessFilters>) => void }
const ALL = 'Todos os anos'

export function MotiveDashboard({ result, onPick }: Props) {
  const years = useMemo(() => [...new Set([...result.allProcesses, ...(result.archivedProcesses || [])].map(processYear))].sort((a, b) => b.localeCompare(a, 'pt-BR')), [result])
  const [chosen, setChosen] = useState<string | null>(null)
  const year = chosen ?? years[0] ?? ALL
  const { rows, unidentified, total } = useMemo(() => computeMotives(result, year === ALL ? undefined : year), [result, year])
  const top = rows.slice(0, 10)
  const max = Math.max(1, ...top.map((row) => row.total))
  return <div className="fiscal-dashboard"><div className="section-heading compact"><div><p className="eyebrow">DASHBOARD DE MOTIVOS • {year === ALL ? 'TODOS OS ANOS' : `ANO ${year}`}</p><h3>Motivos mais frequentes{year === ALL ? '' : ` — ${year}`}</h3><p>Processos da listagem detalhada por motivo, separados em PF e PJ. Clique numa linha para filtrar a tabela.</p>
    <p style={{ margin: '8px 0 0' }}><label>Ano do processo: <select value={year} onChange={(event) => setChosen(event.target.value)}>{years.map((y) => <option key={y} value={y}>{y}</option>)}<option value={ALL}>{ALL}</option></select></label></p></div>
    <span className="target-badge">{unidentified.toLocaleString('pt-BR')} NÃO IDENTIFICADOS{total ? ` · ${((unidentified / total) * 100).toFixed(0)}%` : ''}</span></div>
    <div className="fiscal-dashboard-table-wrap"><table className="fiscal-dashboard-table"><thead><tr><th>{L('Motivo')}</th><th>Total</th><th>PF</th><th>PJ</th></tr></thead><tbody>
      {top.map((row) => <tr key={row.motive} style={{ cursor: 'pointer' }} title="Filtrar a tabela por este motivo" onClick={() => onPick({ motive: row.motive, year: year === ALL ? ALL : year })}>
        <td><strong>{row.motive}</strong><span style={{ display: 'block', height: 6, marginTop: 4, borderRadius: 3, background: '#3b6fd4', width: `${(row.total / max) * 100}%` }} /></td>
        <td className="dashboard-number">{row.total}</td><td className="dashboard-number">{row.pf}</td><td className="dashboard-number">{row.pj}</td></tr>)}
    </tbody></table></div>{rows.length > top.length && <p style={{ margin: '8px 0 0', opacity: .7 }}>Mostrando os 10 mais frequentes de {rows.length} motivos.</p>}</div>
}

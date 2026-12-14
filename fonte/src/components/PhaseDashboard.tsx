import { ALL_AI, ProcessFilters } from '../lib/filters'
import { L } from '../lib/config'
import { FiscalReport, Phase } from '../lib/processData'

type Props = { activeReports: FiscalReport[]; onPick?: (patch: Partial<ProcessFilters>) => void }

const AI_PHASES: Phase[] = ['4a. AI — Falta de Registro PJ', '4b. AI — Falta de Responsável Técnico', '4c. AI — Inadimplência PJ', '4d. AI — Outros Tipos']
const COLUMNS: { label: string; phases: Phase[]; filter?: string }[] = [
  { label: 'Termo de Abertura', phases: ['Termo de Abertura'], filter: 'Termo de Abertura' },
  { label: 'Intimação', phases: ['Intimação'], filter: 'Intimação' },
  { label: 'Defesa Prévia', phases: ['Defesa Prévia'], filter: 'Defesa Prévia' },
  { label: 'Auto de Infração', phases: AI_PHASES, filter: ALL_AI },
  { label: 'Folha de Informação', phases: ['Folha de Informações'], filter: 'Folha de Informações' },
  { label: 'Ofício Recurso ao CFA', phases: ['Ofício Recurso ao CFA'], filter: 'Ofício Recurso ao CFA' },
  { label: 'Em fase de parecer', phases: ['Parecer do Conselheiro Relator'], filter: 'Parecer do Conselheiro Relator' },
  { label: 'Enviado CI ao Financeiro', phases: ['Enviado CI ao Financeiro'], filter: 'Enviado CI ao Financeiro' },
  { label: 'Outras fases', phases: ['Outras'], filter: 'Outras' }
]
const count = (report: FiscalReport, phases: Phase[]) => phases.reduce((sum, phase) => sum + (report.phaseCounts[phase] || 0), 0)
const fmt = (v: number) => v.toLocaleString('pt-BR')

export function PhaseDashboard({ activeReports, onPick }: Props) {
  const totals = COLUMNS.map((col) => activeReports.reduce((sum, report) => sum + count(report, col.phases), 0))
  const grand = totals.reduce((a, b) => a + b, 0)
  return <div className="fiscal-dashboard phase-dashboard"><div className="section-heading compact"><div><p className="eyebrow">DASHBOARD DE FASES</p><h3>Processos por fase atual</h3><p>Visão das categorias operacionais por fiscal, com o total de cada coluna. Clique num número para filtrar a tabela.</p></div><span className="target-badge">FASES ATIVAS</span></div>
    <div className="fiscal-dashboard-table-wrap"><table className="fiscal-dashboard-table"><thead><tr><th>{L('Fiscal')}</th>{COLUMNS.map((col) => <th key={col.label}>{col.label}</th>)}<th>Total</th></tr></thead><tbody>
      {activeReports.map((report) => { const cells = COLUMNS.map((col) => count(report, col.phases)); return <tr key={`phase-${report.fiscal}`}>
        <td><strong style={{ cursor: 'pointer', textDecoration: 'underline dotted' }} title="Filtrar a tabela por este fiscal" onClick={() => onPick?.({ fiscal: report.fiscal })}>{report.fiscal}</strong><small>quantidade de processos na fase atual</small></td>
        {COLUMNS.map((col, i) => <td key={col.label} className="dashboard-number" style={col.filter ? { cursor: 'pointer' } : undefined} title={col.filter ? 'Filtrar a tabela por fiscal e fase' : undefined} onClick={col.filter ? () => onPick?.({ fiscal: report.fiscal, phase: col.filter }) : undefined}>{fmt(cells[i])}</td>)}
        <td className="dashboard-number"><strong>{fmt(cells.reduce((a, b) => a + b, 0))}</strong></td></tr> })}
      <tr style={{ fontWeight: 700, background: '#eef3f8' }}><td>Total</td>{totals.map((t, i) => <td key={COLUMNS[i].label} className="dashboard-number">{fmt(t)}</td>)}<td className="dashboard-number">{fmt(grand)}</td></tr>
    </tbody></table></div></div>
}

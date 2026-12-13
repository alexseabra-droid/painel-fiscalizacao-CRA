import { MonthlyFinalizedRow, MonthlyStockRow } from '../lib/dashboards'
import { computeStockFlow } from '../lib/meta'
import { monthLabel } from '../lib/format'
import type { ProcessingResult } from '../lib/processData'
import { MonthlyFinalized } from './FiscalGoalEvolution'

type Props = { result: ProcessingResult; /** Não usados: o painel usa o fluxo do estoque da meta (computeStockFlow). Mantidos opcionais por compatibilidade. */ monthlyFinalized?: MonthlyFinalizedRow[]; monthlyStock?: MonthlyStockRow[] }
const n = (v: number) => v.toLocaleString('pt-BR')

/** Aba "Finalizados por mês": gráfico por fiscal + fluxo do estoque e finalizações por tipo (Eber, Luis e Vanessa), em tabelas compactas. */
export function MonthlyDashboard({ result }: Props) {
  const flow = computeStockFlow(result)
  return <div className="fiscal-dashboard monthly-dashboard">
    <MonthlyFinalized result={result} />
    <div className="section-heading compact" style={{ marginTop: 28 }}><div><p className="eyebrow">ESTOQUE DE 30/09/2026 · EBER, LUIS E VANESSA</p><h3>Fluxo do estoque e tipo de finalização</h3>
      <p>Só o estoque de 30/09/2026. Processos abertos a partir de 01/10 não entram. Estoque final = estoque inicial − saídas (finalizados no mês).</p></div></div>
    <div className="fiscal-dashboard-table-wrap"><table className="fiscal-dashboard-table mf-table"><thead><tr><th>Mês</th><th>Estoque inicial</th><th>− Saídas</th><th>Estoque final</th><th>Notif. Débito</th><th>Recurso CFA</th><th>Arquivado</th></tr></thead><tbody>
      {flow.map((row) => <tr key={row.month}><td><strong>{monthLabel(row.month)}</strong></td>
        <td className="dashboard-number">{n(row.initial)}</td><td className="dashboard-number">{n(row.exits)}</td><td className="dashboard-number"><strong>{n(row.ending)}</strong></td>
        <td className="dashboard-number">{n(row.debtNotice)}</td><td className="dashboard-number">{n(row.appeal)}</td><td className="dashboard-number">{n(row.archived)}</td></tr>)}
    </tbody></table></div>
  </div>
}

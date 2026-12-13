import { existsSync, readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import App from '../../App'
import { DownloadPanel } from '../../components/DownloadPanel'
import { MetricGrid } from '../../components/MetricGrid'
import { MonthlyDashboard } from '../../components/MonthlyDashboard'
import { OperationalView } from '../../components/OperationalView'
import { PhaseDashboard } from '../../components/PhaseDashboard'
import { StatusDashboard } from '../../components/StatusDashboard'
import { StatusSummary } from '../../components/StatusSummary'
import { computeGlobalMetrics, computeMonthlyFinalized, computeMonthlyStock, computeStatusDashboardRows, computeStatusMetrics } from '../dashboards'
import { buildDataset, parseFile } from '../processData'

const arquivo = 'bases-referencia/AcompanhamentodeEtapasdeProcessos(59).xlsx'

describe('renderização (smoke)', () => {
  it('tela inicial (sem bases)', () => {
    const html = renderToStaticMarkup(<App />)
    expect(html).toContain('Carregue suas bases')
    expect(html).toContain('Painel da Fiscalização CRA')
    expect(html).not.toContain('Prévia conferida')
  })

  it.skipIf(!existsSync(arquivo))('painéis com a base 59', async () => {
    const p = await parseFile(new File([readFileSync(arquivo)], 'base59.xlsx'))
    const result = buildDataset(p.rows, p.extraMotives, new Date(2026, 11, 1))
    const html = renderToStaticMarkup(<>
      <StatusSummary processView="Ambos" setProcessView={() => {}} processStatusMetrics={computeStatusMetrics(result)} />
      <MetricGrid globalMetrics={computeGlobalMetrics(result)} />
      <StatusDashboard statusDashboardRows={computeStatusDashboardRows(result)} />
      <MonthlyDashboard result={result} monthlyFinalized={computeMonthlyFinalized(result, 2026)} monthlyStock={computeMonthlyStock(result, 2026)} />
      <PhaseDashboard activeReports={result.reports} />
      <DownloadPanel generatedFiles={[]} download={() => {}} />
      <OperationalView result={result} processView="Ambos" />
    </>)
    expect(html).toContain('Processos por fase atual')
    expect(html).toContain('Acompanhe os processos')
    expect(html).not.toContain('13 dias'); expect(html).toContain('Base: ')
    expect(html).toContain('processos exibidos')
    // um fiscal real da base aparece nas tabelas
    expect(html).toContain('EBER OLIVEIRA SILVA')
  })
})

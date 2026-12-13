import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { MotiveDashboard } from '../../components/MotiveDashboard'
import { SummaryStrip } from '../../components/SummaryStrip'

describe('novos painéis (renderização)', () => {
  it('faixa de resumo', () => {
    const html = renderToStaticMarkup(<SummaryStrip active={275} finalized={1470} dueSoon={4} onPick={() => {}} />)
    for (const t of ['Total de processos', '1.745', 'Ativos', 'Finalizados', '1.470']) expect(html).toContain(t)
    expect(html).not.toContain('Vencidos'); expect(html).not.toContain('A vencer')
  })
  it('motivos: identifica o ano analisado', () => {
    const proc = (num: string, motive: string, personType: string) => ({ processNumber: num, motive, personType, latestDate: null })
    const result = { allProcesses: [proc('1/2026', 'Falta de Registro Profissional', 'PF'), proc('2/2025', 'INADIMPLÊNCIA', 'PJ')] } as never
    const html = renderToStaticMarkup(<MotiveDashboard result={result} onPick={() => {}} />)
    expect(html).toContain('ANO 2026'); expect(html).toContain('Falta de Registro Profissional'); expect(html).not.toContain('INADIMPLÊNCIA</strong>')
    expect(html).toContain('Todos os anos')
  })
})

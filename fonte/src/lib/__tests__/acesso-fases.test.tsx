import { afterEach, describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { PhaseDashboard } from '../../components/PhaseDashboard'
import { canAccessReports } from '../access'
import type { FiscalReport } from '../processData'

const g = globalThis as unknown as { window?: unknown }
afterEach(() => { delete g.window })
const user = (isOwner: boolean, canEdit: boolean) => ({ claude: { use: async (n: string) => (n === 'user' ? { isOwner: async () => isOwner, canEdit: async () => canEdit } : null) } })

describe('relatórios só com a autorização do dono', () => {
  it('dono e editores autorizados acessam', async () => {
    g.window = user(true, false); expect(await canAccessReports()).toBe(true)
    g.window = user(false, true); expect(await canAccessReports()).toBe(true)
  })
  it('quem só visualiza não acessa', async () => {
    g.window = user(false, false); expect(await canAccessReports()).toBe(false)
  })
  it('dentro do Claude, na dúvida (sem identificação ou erro), bloqueia', async () => {
    g.window = { claude: { use: async () => null } }; expect(await canAccessReports()).toBe(false)
    g.window = { claude: { use: async () => { throw new Error('x') } } }; expect(await canAccessReports()).toBe(false)
  })
  it('uso local, fora do Claude, não tem controle de acesso', async () => {
    g.window = {}; expect(await canAccessReports()).toBe(true)
  })
})

describe('processos por fase atual — totais', () => {
  const rep = (fiscal: string, counts: Record<string, number>) => ({ fiscal, phaseCounts: counts }) as unknown as FiscalReport
  it('total em cada coluna e em cada linha', () => {
    const html = renderToStaticMarkup(<PhaseDashboard activeReports={[
      rep('A', { 'Intimação': 3, '4a. AI — Falta de Registro PJ': 2, '4d. AI — Outros Tipos': 1, 'Folha de Informações': 4, 'Ofício Recurso ao CFA': 5, 'Parecer do Conselheiro Relator': 1, 'Enviado CI ao Financeiro': 2 }),
      rep('B', { 'Intimação': 7, '4b. AI — Falta de Responsável Técnico': 4, 'Folha de Informações': 1, 'Ofício Recurso ao CFA': 0, 'Parecer do Conselheiro Relator': 2, 'Enviado CI ao Financeiro': 0 })
    ]} />)
    expect(html).toContain('<th>Total</th>'); expect(html).toContain('Enviado CI ao Financeiro')
    // linha A: 3+3+4+5+1+2 = 18; linha B: 7+4+1+0+2+0 = 14; total geral 32
    for (const v of ['>18<', '>14<', '>32<']) expect(html).toContain(v)
    // totais por coluna: intimação 10, AI 7, folha 5, ofício 5, parecer 3, CI 2
    const totalRow = html.slice(html.lastIndexOf('<tr'))
    for (const v of ['>10<', '>7<', '>5<', '>3<', '>2<']) expect(totalRow).toContain(v)
  })
})

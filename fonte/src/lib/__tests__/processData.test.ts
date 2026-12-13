import { describe, expect, it } from 'vitest'
import { arLabelForStatus, classifyStage, isArStatus } from '../processData'

describe('classifyStage', () => {
  const cases: [string, string][] = [
    ['FISC - TERMO DE ABERTURA', 'Termo de Abertura'],
    ['FISC - INTIMAÇÃO', 'Intimação'],
    ['FISC - INTIMACAO', 'Intimação'],
    ['FISC - AI – FALTA DE REGISTRO PJ', '4a. AI — Falta de Registro PJ'],
    ['FISC - AI – FALTA DE RESPONSÁVEL TÉCNICO', '4b. AI — Falta de Responsável Técnico'],
    ['FISC - AI – INADIMPLÊNCIA PJ', '4c. AI — Inadimplência PJ'],
    ['FISC - AI – OUTRO MOTIVO QUALQUER', '4d. AI — Outros Tipos'],
    ['FISC - FOLHA DE INFORMAÇÕES', 'Folha de Informações'],
    ['FISC - PARECER DO CONSELHEIRO RELATOR', 'Parecer do Conselheiro Relator'],
    ['FISC - OFÍCIO RECURSO AO CFA', 'Ofício Recurso ao CFA'],
    ['FISC - EM GRAU DE RECURSO NO CFA', 'Em Grau de Recurso no CFA + Ofício Remessa'],
    ['FISC - OFÍCIO REMESSA AO CFA', 'Em Grau de Recurso no CFA + Ofício Remessa'],
    ['FISC - NOTIFICAÇÃO DÉBITO', 'Notificação de Débito'],
    ['FISC - ARQUIVADO', 'Arquivado'],
    ['FISC - ENVIADA CI AO FINANCEIRO', 'Enviado CI ao Financeiro'],
    ['FISC - QUALQUER OUTRA COISA', 'Outras']
  ]
  it.each(cases)('%s → %s', (status, phase) => {
    expect(classifyStage(status)).toBe(phase)
  })
})

describe('AR', () => {
  const cases: [string, string | null][] = [
    ['FISC - AR ONLINE ENTREGUE', 'AR Online Entregue'],
    ['FISC - AR LIDO', 'AR Lido'],
    ['FISC - CORRESPONDÊNCIA ENVIADA', 'Correspondência Enviada'],
    ['FISC - DEVOLUÇÃO DE CORRESPONDÊNCIA', 'Correspondência Enviada'],
    ['FISC - AR ONLINE COM ERRO', 'AR Online com Erro'],
    ['FISC - JUNTADA DE AR', 'Juntada de AR'],
    ['FISC - AR RECEBIDO', 'Juntada de AR'],
    ['FISC - INTIMAÇÃO', null]
  ]
  it.each(cases)('%s → %s', (status, label) => {
    expect(arLabelForStatus(status)).toBe(label)
    expect(isArStatus(status)).toBe(label !== null)
  })
})

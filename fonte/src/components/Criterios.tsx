import { IA_NAME, META_REFERENCE_DATE, META_RULES, META_YEAR, OFICIO_PROJECTION_DATE, TARGET_PERCENT } from '../lib/config'
import { computeChecks, computeQualidade } from '../lib/checks'
import type { ProcessingResult } from '../lib/processData'

const fmt = (d: Date) => d.toLocaleDateString('pt-BR')

/** Banner vermelho: aparece em qualquer aba só quando alguma verificação falha. */
export function ChecksBanner({ result }: { result: ProcessingResult }) {
  const failed = computeChecks(result).filter((c) => (META_RULES || c.id === 'ativos' || c.id === 'fases') && !c.ok)
  const qual = computeQualidade(result)
  const aviso = qual.length ? <div role="status" style={{ background: '#fff7e6', border: '1px solid #e6a700', color: '#7a4b00', borderRadius: 10, padding: '10px 14px', margin: '10px 0', fontSize: 13 }}><strong>Qualidade da base:</strong> {qual.join(' • ')}.</div> : null
  if (!failed.length) return aviso
  return <><div role="alert" style={{ background: '#fdecea', border: '1px solid #d92d20', color: '#912018', borderRadius: 10, padding: '10px 14px', margin: '10px 0', fontSize: 13 }}>
    <strong>Atenção: {failed.length} verificação(ões) de cálculo não fecham.</strong> {failed.map((c) => c.label).join(' · ')}. Veja “Critérios e conferência”.</div>{aviso}</>
}

export function Criterios({ result }: { result: ProcessingResult }) {
  // Outros regionais: só as verificações da planilha (ativos e fases); as de meta e estoque são regras do CRA-BA.
  const checks = computeChecks(result).filter((c) => META_RULES || c.id === 'ativos' || c.id === 'fases')
  const okAll = checks.every((c) => c.ok)
  const allRules: [string, string][] = [
    ['Meta 4 do setor', `70% dos processos abertos em ${META_YEAR} até ${fmt(META_REFERENCE_DATE)} (1º andamento até essa data), por fiscal, sem Projeto IA; abertos em janeiro ficam na linha do Projeto IA. Feitos = fase final desde 01/01 até a data-base.`],
    ['Estoque (fluxo do estoque em Finalizados por mês)', `Processo aberto até ${fmt(META_REFERENCE_DATE)} (de qualquer ano) e que não estava em fase final nessa data. Fase final: Arquivado, Notificação de Débito ou Em Grau de Recurso no CFA + Ofício Remessa.`],
    ['Meta dos fiscais', `${Math.round(TARGET_PERCENT * 100)}% dos processos abertos em ${META_YEAR} (número do processo do ano) de cada fiscal, arredondado para cima. Abertos em janeiro ficam só no total geral, na linha do Projeto IA. ${IA_NAME === 'Projeto IA' ? 'O Projeto IA' : `${IA_NAME} (Projeto IA)`} não tem meta.`],
    ['Finalizado', `Processo aberto em ${META_YEAR} que passou a fase final até a data-base (no máximo 31/12/${META_YEAR}).` + ' A data é a do andamento que o finalizou; “Enviada CI ao Financeiro” não conta como nova finalização.'],
    ['Ofício Recurso ao CFA', `Se o andamento seguinte é a Notificação de Débito, vale a data real dela. Se não há andamento seguinte e o prazo do AR após o ofício venceu, o processo conta como Notificação de Débito na data do vencimento (data estimada).`],
    ['Tendência', `Processos abertos no ano hoje em Ofício Recurso ao CFA que tendem a virar Notificação de Débito até ${fmt(OFICIO_PROJECTION_DATE)}. Projeção = finalizados + esses processos, comparada com a meta.`],
    ['Fluxo do estoque', 'Só o estoque de 30/09: estoque final = estoque inicial − saídas do mês. Não há entradas.'],
    ['Finalizados por mês (gráfico e tabela por fiscal)', 'Toda finalização do mês, de qualquer processo (inclusive abertos depois de 30/09) e de todos os fiscais, com a data do andamento que finalizou.']
  ]
  const rules = META_RULES ? allRules : [['Ativo e finalizado', 'Finalizado: processo em Arquivado, Notificação de Débito ou Em Grau de Recurso (segunda instância). Os demais são ativos.'] as [string, string]]
  return <div className="fiscal-dashboard">
    <div className="section-heading compact"><div><p className="eyebrow">CONFERÊNCIA</p><h3>Verificações automáticas</h3><p>{okAll ? 'Todas as verificações fecham com a base carregada.' : 'Há verificações que não fecham: o cálculo precisa de revisão.'}</p></div></div>
    <div className="fiscal-dashboard-table-wrap"><table className="fiscal-dashboard-table mf-table"><thead><tr><th>Verificação</th><th>Resultado</th><th>Valores</th></tr></thead><tbody>
      {checks.map((c) => <tr key={c.id}><td style={{ textAlign: 'left', whiteSpace: 'normal' }}>{c.label}</td><td style={{ color: c.ok ? '#0b6b3a' : '#b42318', fontWeight: 800 }}>{c.ok ? '✔ confere' : '✖ erro'}</td><td style={{ textAlign: 'left', whiteSpace: 'normal', fontSize: 12 }}>{c.detail}</td></tr>)}
    </tbody></table></div>
    <div className="section-heading compact" style={{ marginTop: 28 }}><div><p className="eyebrow">CRITÉRIOS</p><h3>Como cada número é calculado</h3></div></div>
    <div className="fiscal-dashboard-table-wrap"><table className="fiscal-dashboard-table mf-table"><tbody>
      {rules.map(([k, v]) => <tr key={k}><td style={{ textAlign: 'left', whiteSpace: 'normal', fontWeight: 700, width: 220 }}>{k}</td><td style={{ textAlign: 'left', whiteSpace: 'normal' }}>{v}</td></tr>)}
    </tbody></table></div>
  </div>
}

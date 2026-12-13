import markUrl from '../assets/fiscflux-mark.svg'
import { CUSTOM_GOALS, META_RULES, REGIONAL } from '../lib/config'
export type TabId = 'bases' | 'geral' | 'fiscais' | 'setor' | 'mensal' | 'motivos' | 'processos' | 'panorama' | 'pagas' | 'cobranca' | 'inad' | 'registro' | 'outras' | 'diario' | 'relatorios' | 'criterios'
export const TABS: { id: TabId; label: string; hint: string }[] = [
  { id: 'bases', label: 'Bases', hint: 'Planilhas em uso: incluir, trocar e remover' },
  { id: 'geral', label: 'Visão geral', hint: 'Resumo, ativos e finalizados' },
  { id: 'fiscais', label: 'Metas dos Fiscais', hint: 'Meta de 70% por fiscal' },
  { id: 'setor', label: 'Metas do setor', hint: 'Aberturas, estoque e multas' },
  { id: 'mensal', label: 'Finalizados por mês', hint: 'Finalizados e estoque' },
  { id: 'motivos', label: 'Motivos e fases', hint: 'Motivos, fases por fiscal' },
  { id: 'panorama', label: 'Panorama dos processos', hint: 'Ativos, origem em 01/01 e aberturas por mês' },
  { id: 'processos', label: 'Acompanhamento dos Processos', hint: 'Tabela com filtros' },
  { id: 'cobranca', label: 'Cobrança', hint: 'Multas encaminhadas para cobrança e multas pagas' },
  { id: 'inad', label: 'Fiscalização Inadimplência PJ (resultados)', hint: 'Quem pagou e quanto' },
  { id: 'registro', label: 'Fiscalização Registro PJ (resultados)', hint: 'PJ registradas vindas por processos de Fiscalização' },
  { id: 'outras', label: 'Outras informações', hint: 'Processos no Jurídico e no CFA' },
  { id: 'diario', label: 'Diário de bordo', hint: 'Problemas operacionais que afetam as metas (só o dono)' },
  { id: 'relatorios', label: 'Relatórios', hint: 'Downloads, PPTX e celular' },
  { id: 'criterios', label: 'Critérios e conferência', hint: 'Regras e verificações' }
]

type Props = { hasRows: boolean; hasResult: boolean; tab: TabId; onTab: (tab: TabId) => void; allowReports: boolean; tabAllowed?: (tab: TabId) => boolean; onRegional?: () => void }

export function Sidebar({ hasRows, hasResult, tab, onTab, allowReports, tabAllowed, onRegional }: Props) {
  return (
<aside className="sidebar">
  <div className="brand"><img className="brand-mark" src={markUrl} alt="" /><div><strong>Painel da Fiscalização CRA</strong><span>Gestão de processos de fiscalização</span></div></div>
  {onRegional && <button type="button" className="regional-button" onClick={onRegional} title="Nome do regional e metas"><small>Meu regional</small><strong>{REGIONAL.sigla}</strong></button>}
  <div className="sidebar-rule" />
  {hasResult ? <>
    <div className="side-label">SEÇÕES</div>
    <nav className="side-tabs" aria-label="Seções do painel">
      {TABS.filter((item) => (tabAllowed ? tabAllowed(item.id) : allowReports || item.id !== 'relatorios')).filter((item) => META_RULES || (item.id !== 'mensal' && item.id !== 'fiscais' && (item.id !== 'setor' || Boolean(CUSTOM_GOALS?.length)))).map((item) => <button key={item.id} type="button" className={`side-tab ${tab === item.id ? 'active' : ''}`} aria-current={tab === item.id ? 'page' : undefined} onClick={() => onTab(item.id)} title={item.hint}>{item.label}</button>)}
    </nav>
  </> : <>
    <div className="side-label">FLUXO</div>
    <div className="side-step active"><span className="side-number">01</span><span>Carregar bases</span></div>
    <div className={`side-step ${hasRows ? 'complete' : ''}`}><span className="side-number">02</span><span>Conferir prévia</span></div>
    <div className="side-step"><span className="side-number">03</span><span>Gerar relatórios</span></div>
    {tabAllowed?.('diario') && <a className="side-step" href="#diario" title="Registrar problemas operacionais que afetam as metas (só o dono)"><span className="side-number">✎</span><span>Diário de bordo</span></a>}
  </>}
  <div className="sidebar-foot"><div className="status-dot" />Processamento local<br /><span>Os arquivos não saem desta sessão.</span></div>
</aside>
  )
}

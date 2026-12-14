// Regras de negócio centralizadas. Altere aqui, e não espalhado pelo código.
import type { CustomGoal } from './customGoals'

/**
 * Regional: nome e metas informados por cada CRA na aba "Meu regional" (guardados neste navegador).
 * Sem nada salvo, valem os valores do CRA-BA. Ao salvar, a página recarrega e as bases voltam sozinhas.
 */
export type Regional = {
  /** UF do regional (BA, SP...). */
  uf: string
  sigla: string; nome: string
  /** Diretoria a que a Coordenação de Fiscalização pertence (rodapé das apresentações); vazio = sem diretoria. */
  diretoria?: string
  /** Equipe do setor de fiscalização (lâmina antes da última das apresentações; pedido de 11/12/2026). Nome vazio = só o cargo. */
  equipe?: { nome: string; cargo: string }[]
  /** Nº de fiscais com meta no setor (divide as metas 1, 2 e 3 por fiscal; pedido de 11/12/2026). Não vem da base: uma base com
   *  só um fiscal continua dividindo pelos fiscais do setor. Vazio = fiscais presentes na base. */
  fiscaisMeta?: number
  /** Trecho do nome do fiscal do Projeto IA (sem meta); vazio = o regional não tem Projeto IA. */
  iaFiscal: string
  /** Meta do estoque de 30/09 (%). */
  metaPercent: number
  openPJ: number; openRT: number; openPF: number; plenaryReferrals: number
  oldStockUntil2024: number; oldStockUntil2024Done: number | null; stock2025: number; stock2025Done: number | null
  oldStockPercent: number; oldStockDeadline: string; finePercent: number; includeIAInFines: boolean
  /** Metas de outros regionais, carregadas do arquivo de metas (o CRA-BA usa as metas fixas acima). */
  customGoals: CustomGoal[]
}
export const REGIONAL_KEY = 'fiscflux:regional'
/** As 27 UF, com a preposição do nome do estado ("da Bahia", "de São Paulo"). */
export const UFS: { uf: string; estado: string; prep: 'do' | 'da' | 'de' }[] = [
  ['AC', 'Acre', 'do'], ['AL', 'Alagoas', 'de'], ['AP', 'Amapá', 'do'], ['AM', 'Amazonas', 'do'], ['BA', 'Bahia', 'da'], ['CE', 'Ceará', 'do'],
  ['DF', 'Distrito Federal', 'do'], ['ES', 'Espírito Santo', 'do'], ['GO', 'Goiás', 'de'], ['MA', 'Maranhão', 'do'], ['MT', 'Mato Grosso', 'de'],
  ['MS', 'Mato Grosso do Sul', 'de'], ['MG', 'Minas Gerais', 'de'], ['PA', 'Pará', 'do'], ['PB', 'Paraíba', 'da'], ['PR', 'Paraná', 'do'],
  ['PE', 'Pernambuco', 'de'], ['PI', 'Piauí', 'do'], ['RJ', 'Rio de Janeiro', 'do'], ['RN', 'Rio Grande do Norte', 'do'], ['RS', 'Rio Grande do Sul', 'do'],
  ['RO', 'Rondônia', 'de'], ['RR', 'Roraima', 'de'], ['SC', 'Santa Catarina', 'de'], ['SP', 'São Paulo', 'de'], ['SE', 'Sergipe', 'de'], ['TO', 'Tocantins', 'do']
].map(([uf, estado, prep]) => ({ uf, estado, prep: prep as 'do' | 'da' | 'de' }))
/** Sigla e nome do CRA de uma UF. */
export const craOf = (uf: string) => { const u = UFS.find((x) => x.uf === uf); return u ? { sigla: `CRA-${u.uf}`, nome: `Conselho Regional de Administração ${u.prep} ${u.estado}` } : null }
export const REGIONAL_DEFAULT: Regional = {
  uf: 'BA', sigla: 'CRA-BA', nome: 'Conselho Regional de Administração da Bahia', diretoria: 'Diretoria de Fiscalização e Registro', iaFiscal: 'alexandre', metaPercent: 70,
  openPJ: 552, openRT: 150, openPF: 120, plenaryReferrals: 700,
  oldStockUntil2024: 136, oldStockUntil2024Done: 126, stock2025: 227, stock2025Done: 196,
  oldStockPercent: 80, oldStockDeadline: '2026-07-31', finePercent: 80, includeIAInFines: true, customGoals: [], fiscaisMeta: 3,
  equipe: [
    { nome: 'Adm. Jair Nascimento Santos', cargo: 'Diretor de Fiscalização e Registro' },
    { nome: 'Adm. Alexandre Seabra de Oliveira Batista', cargo: 'Coordenador de Fiscalização' },
    { nome: 'Adm. Carolina Maria dos Santos Nunes', cargo: 'Administradora' },
    { nome: 'Adm. Vanessa Vilar Oliveira de Carvalho', cargo: 'Administradora Fiscal' },
    { nome: 'Adm. Eber Oliveira Silva', cargo: 'Administrador Fiscal' },
    { nome: 'Adm. Luís Alberto Alves Oliveira', cargo: 'Administrador Fiscal' },
    { nome: 'Vanessa Oliveira Garrido', cargo: 'Assistente Administrativo I' }
  ]
}
export function loadRegional(): Regional {
  try {
    const saved = typeof localStorage === 'undefined' ? null : localStorage.getItem(REGIONAL_KEY)
    if (!saved) return REGIONAL_DEFAULT
    const r: Regional = { ...REGIONAL_DEFAULT, ...JSON.parse(saved) }
    // Meta 1 do CRA-BA: 552, só os fiscais (pedido de 10/12/2026; o 644 com o Projeto IA saiu).
    if (r.uf === 'BA' && r.openPJ === 644) r.openPJ = 552
    // Meta 2 do CRA-BA: 150 (pedido de 10/12/2026); o 200 antigo salvo vira 150.
    if (r.uf === 'BA' && r.openRT === 200) r.openRT = 150
    // O Projeto IA é do CRA-BA: nos outros regionais não há fiscal sem meta.
    return r.uf === 'BA' ? r : { ...r, iaFiscal: '', diretoria: JSON.parse(saved).diretoria || '', equipe: JSON.parse(saved).equipe || [] }
  } catch { return REGIONAL_DEFAULT }
}
export const REGIONAL: Regional = loadRegional()
/** O regional é o CRA-BA com os valores originais (nada salvo em "Meu regional")? */
/** Rodapé das apresentações: "CRA-BA - Diretoria de Fiscalização e Registro - Coordenação de Fiscalização - posição em 09/12/2026". */
export const deckFooter = (asOf: Date = new Date()) => [REGIONAL.sigla, REGIONAL.diretoria, 'Coordenação de Fiscalização', `posição em ${asOf.toLocaleDateString('pt-BR')}`].filter(Boolean).join(' - ')
/** Fonte na última lâmina de cada apresentação. */
export const sourceNote = (when: Date | string = new Date()) => `Fonte: relatórios do Siscaf/Sisdoc - consultados em ${typeof when === 'string' ? when : when.toLocaleDateString('pt-BR')}`
/** Nomenclatura dos outros regionais: segue as colunas do relatório do Prospecta (Processo SEI, Razão Social, Enquadramento, Fiscal Gerador, Fase do Processo, Multa). O CRA-BA mantém os nomes do Implanta. */
const TERMOS_PROSPECTA: Record<string, string> = { Processo: 'Processo SEI', Fiscal: 'Fiscal Gerador', Fiscalizado: 'Razão Social', Motivo: 'Enquadramento', 'Fase atual': 'Fase do Processo', 'Valor da multa': 'Multa' }
export const L = (termo: string) => (REGIONAL.uf === 'BA' ? termo : TERMOS_PROSPECTA[termo] || termo)
export const IS_DEFAULT_REGIONAL = REGIONAL === REGIONAL_DEFAULT
/** Regras de meta do CRA-BA (70% do estoque de 30/09, metas por fiscal, fluxo do estoque). Outros regionais: só o que a planilha tem e as metas carregadas. */
export const META_RULES = REGIONAL.uf === 'BA'
/** Metas carregadas do arquivo (só outros regionais); null = metas do CRA-BA. */
export const CUSTOM_GOALS: CustomGoal[] | null = REGIONAL.uf === 'BA' ? null : (Array.isArray(REGIONAL.customGoals) ? REGIONAL.customGoals : [])
const dateFromIso = (iso: string, fallback: Date) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : fallback }

/** Meta mínima de conclusão por fiscal (70%). */
export const TARGET_PERCENT = REGIONAL.metaPercent / 100

/** Prazo (regra de 13/12/2026): 10 dias corridos a contar do 1º dia útil depois do AR recebido (ver prazo.ts); sem AR recebido, o andamento + 13 dias. */
/** Processo em "Ofício Recurso ao CFA" com o prazo vencido (prazo após o AR) passa a Notificação de Débito, na data do vencimento. */
export const AUTO_DEBT_AFTER_DEADLINE = true

/** Fiscais cujo acompanhamento mensal (finalizados e estoque) é exibido; comparação por trecho do nome. */
/** Vazio = todos os fiscais, exceto o do Projeto IA (outros regionais). */
export const MONTHLY_GROUP_NAMES: readonly string[] = IS_DEFAULT_REGIONAL ? ['eber', 'vanessa', 'luis'] : []

/** Meses (1-12) exibidos nos dashboards mensais, no ano corrente. */
export const MONTHLY_DASHBOARD_MONTHS = [10, 11, 12] as const

/** Fiscal tratado como recorte à parte nos dashboards de status (trecho do nome). */
export const HIGHLIGHT_FISCAL_NAME = REGIONAL.iaFiscal.trim().toLocaleLowerCase('pt-BR') || '\u0000sem-projeto-ia'
/** Nome curto do fiscal do Projeto IA, para rótulos ("Com Alexandre"). */
export const IA_NAME = REGIONAL.iaFiscal.trim() ? REGIONAL.iaFiscal.trim().split(/\s+/)[0].replace(/^./, (c) => c.toLocaleUpperCase('pt-BR')).replace(/(?<=^.).*/, (t) => t.toLocaleLowerCase('pt-BR')) : 'Projeto IA'

/** Processos que vencem em até N dias entram no alerta "A vencer". */
export const DUE_SOON_DAYS = 3

/** Motivo atribuído a todo processo de Pessoa Física (CPF com 11 dígitos). */
export const PF_MOTIVE = 'Falta de Registro Profissional'

/**
 * A meta de 70% vale para os processos abertos sem IA. Com `false`, o fiscal do Projeto IA (Alexandre) fica fora da meta
 * nos slides de metas: ele aparece só com a evolução, e o "geral" considera os demais fiscais.
 */
export const GOAL_APPLIES_TO_IA = false

/**
 * Meta de 2026: finalizar 70% dos processos ATIVOS em 30/09/2026 (estoque nessa data, por fiscal).
 * Para anos anteriores a meta não se aplica.
 */
export const META_YEAR = 2026
export const META_REFERENCE_DATE = new Date(2026, 8, 30)

/** Data de projeção: processos em Ofício Recurso ao CFA com prazo até esta data tendem a virar Notificação de Débito. */
export const OFICIO_PROJECTION_DATE = new Date(2026, 11, 30)

/** Metas do setor 2026 (planilha de metas). Altere aqui. */
export const SECTOR_GOALS = {
  year: 2026,
  /** Incluir o fiscal do Projeto IA nas metas 7 e 8 (multa de autuação)? Com false, os processos dele ficam fora dessas duas metas. */
  includeIAInFines: REGIONAL.includeIAInFines,
  openPJ: REGIONAL.openPJ,
  openRT: REGIONAL.openRT,
  openPF: REGIONAL.openPF,
  /** Meta 9: tratar e encaminhar processos para julgamento em Plenária até 31/12 do ano. */
  plenaryReferrals: REGIONAL.plenaryReferrals,
  /** Estoque informado (processos abertos até 2024 / em 2025) e percentual a arquivar até a data limite. */
  oldStockUntil2024: REGIONAL.oldStockUntil2024,
  /** Realizado informado manualmente para a meta 5 (conferência do coordenador); null = calcular pela base. */
  oldStockUntil2024Done: REGIONAL.oldStockUntil2024Done,
  stock2025: REGIONAL.stock2025,
  /** Realizado informado manualmente para a meta 6 (conferência do coordenador); null = calcular pela base. */
  stock2025Done: REGIONAL.stock2025Done,
  oldStockPercent: REGIONAL.oldStockPercent / 100,
  oldStockDeadline: dateFromIso(REGIONAL.oldStockDeadline, new Date(2026, 6, 31)),
  /** Multa de autuação: percentual das multas aplicadas que deve estar paga. */
  finePercent: REGIONAL.finePercent / 100
}

/**
 * Endereço público da página do Painel da Fiscalização CRA no claude.ai (usado no painel "Compartilhar").
 * Dentro do claude.ai a página roda num quadro isolado e não conhece o próprio endereço, por isso ele fica aqui.
 * O acesso de cada convidado é liberado pelo dono no botão "Compartilhar" da página no claude.ai.
 */
export const SHARE_URL = 'https://claude.ai/artifact/BA3sDNhDsZnQefs8bc1WgH'

/** Processos criados pelo Projeto IA: os do fiscal em destaque (HIGHLIGHT_FISCAL_NAME) com número a partir deste ano (/2025 em diante). */
export const IA_START_YEAR = 2025

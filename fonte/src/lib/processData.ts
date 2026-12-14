import * as XLSX from 'xlsx'
import { cityLabeler } from './city'
import { AUTO_DEBT_AFTER_DEADLINE, PF_MOTIVE, REGIONAL, TARGET_PERCENT } from './config'
import { PRAZO_ANTIGO_DIAS, USAR_PRAZO_AR, isArRecebido, prazoFim } from './prazo'

export const PHASES = [
  'Termo de Abertura',
  'Intimação',
  'Defesa Prévia',
  '4a. AI — Falta de Registro PJ',
  '4b. AI — Falta de Responsável Técnico',
  '4c. AI — Inadimplência PJ',
  '4d. AI — Outros Tipos',
  'Folha de Informações',
  'Parecer do Conselheiro Relator',
  'Ofício Recurso ao CFA',
  'Em Grau de Recurso no CFA + Ofício Remessa',
  'Notificação de Débito',
  'Arquivado',
  'Enviado CI ao Financeiro',
  'Outras'
] as const

export const FINAL_PHASES: readonly Phase[] = ['Notificação de Débito', 'Em Grau de Recurso no CFA + Ofício Remessa', 'Arquivado']

export type Phase = typeof PHASES[number]
export const AR_LABELS = ['AR Online Entregue', 'AR Lido', 'Correspondência Enviada', 'AR Online com Erro', 'Juntada de AR'] as const
export type ArLabel = typeof AR_LABELS[number]

export type RawRow = {
  numeroProcesso: string
  nomeFiscal: string
  nomeFiscalizado: string
  numeroCNPJ: string
  andamento: string
  dataAndamento: Date | null
  motivoExtra?: string
  /** Colunas opcionais usadas só pelo relatório executivo. */
  cidade?: string
  motivoFiscalizacao?: string
  sourceFile: string
  sourceSheet: string
  sourceRow: number
}

export type ParsePreview = {
  fileName: string
  size: number
  sheets: string[]
  recognizedSheets: string[]
  rowCount: number
  preview: Record<string, unknown>[]
  warnings: string[]
}

export type ParseResult = {
  rows: RawRow[]
  extraMotives: Record<string, string[]>
  preview: ParsePreview
}

export type ArCounts = Record<ArLabel, number>

export type PersonType = 'PF' | 'PJ' | 'Indefinido'

/** CPF (11 dígitos) = Pessoa Física; CNPJ (14 dígitos) = Pessoa Jurídica. */
export function personTypeFromDocument(document: string): PersonType {
  const digits = (document || '').replace(/\D/g, '')
  return digits.length === 11 ? 'PF' : digits.length === 14 ? 'PJ' : 'Indefinido'
}

export type ProcessRow = {
  /** Município (Bahia) do processo; vazio quando não informado. */
  city: string
  personType: PersonType
  fiscal: string
  processNumber: string
  inspectedName: string
  document: string
  motive: string
  currentPhase: Phase
  currentStatus: string
  stageDate: Date | null
  dueDate: Date | null
  latestStatus: string
  latestDate: Date | null
  overdue: boolean
  arCounts: ArCounts
}

export type PhaseDetailRow = {
  processNumber: string
  inspectedName: string
  document: string
  motive: string
  phase: Phase
  firstDate: Date | null
  lastDate: Date | null
  currentPhase: Phase
  lastPhaseStatus: string
  detailedOtherStages: string
  phaseStatuses: string
  arCounts: ArCounts
}

export type AttributedEvent = RawRow & { phase: Phase; isAr: boolean }

export type FiscalReport = {
  fiscal: string
  processes: ProcessRow[]
  phaseDetails: Record<Phase, PhaseDetailRow[]>
  events: AttributedEvent[]
  metrics: {
    total: number
    archived: number
    debtNotice: number
    appeal: number
    calculationBase: number
    completedPercent: number
    missingPercent: number
    targetPercent: number
  }
  phaseCounts: Record<Phase, number>
}

/** Um registro por processo (inclui arquivados): base dos dashboards e relatórios de evolução das metas. */
/** Mudanças de situação (fase final ou não) ao longo do histórico do processo, em ordem de data. */
export type FinalTransition = { date: Date; final: boolean; phase?: string; realDate?: Date }
export type ProcessRecord = { number: string; year: number; fiscal: string; closed: boolean; firstDate: Date | null; finalDate: Date | null; finalHistory?: FinalTransition[]; oficioDue?: Date | null }

/** Data em que o processo (fora de fase final em `cutoff`) passou a fase final depois dele; null se ainda não passou. */
export function finalizedAfter(record: Pick<ProcessRecord, 'closed' | 'finalDate' | 'finalHistory'>, cutoff: Date): Date | null {
  if (!record.closed) return null
  if (!record.finalHistory) return record.finalDate && record.finalDate >= cutoff ? record.finalDate : null
  const step = record.finalHistory.find((s) => s.final && s.date >= cutoff)
  return step ? (step.realDate || step.date) : null
}

/** Fase final em que o processo entrou na primeira finalização a partir de `cutoff`. */
export function finalPhaseAfter(record: Pick<ProcessRecord, 'closed' | 'finalHistory'>, cutoff: Date): string | null {
  if (!record.closed || !record.finalHistory) return null
  return record.finalHistory.find((step) => step.final && step.date >= cutoff)?.phase || null
}

/**
 * O processo já estava em fase final (Notificação de Débito, Recurso ao CFA ou Arquivado) antes de `cutoff`?
 * Usa o histórico: um processo notificado em junho e arquivado em dezembro já estava finalizado em 30/09.
 * Sem histórico, cai na regra simples pela data de finalização.
 */
export function finalBefore(record: Pick<ProcessRecord, 'finalDate' | 'finalHistory'>, cutoff: Date): boolean {
  if (!record.finalHistory) return Boolean(record.finalDate && record.finalDate < cutoff)
  let state = false
  for (const step of record.finalHistory) { if (step.date < cutoff) state = step.final; else break }
  return state
}

/** Processos finalizados por fiscal e mês, sem limite inferior de data (base do dashboard de evolução da meta). */
export type MonthlyFinalizedAllMetric = { fiscal: string; month: string; finalized: number }

export type MonthlyFinalizedMetric = {
  fiscal: string
  month: string
  debtNotice: number
  appeal: number
  archived: number
  total: number
}

export type MonthlyStockMetric = {
  fiscal: string
  month: string
  initial: number
  entries: number
  finalized: number
  ending: number
}

export type ProcessingResult = {
  reports: FiscalReport[]
  allProcesses: ProcessRow[]
  /** Processos arquivados (fora de allProcesses e dos quadros por fase); entram só na aba Processos. */
  archivedProcesses?: ProcessRow[]
  monthlyFinalized: MonthlyFinalizedMetric[]
  monthlyFinalizedAll: MonthlyFinalizedAllMetric[]
  processRecords: ProcessRecord[]
  monthlyStock: MonthlyStockMetric[]
  generatedAt: Date
  sourceRows: number
  /** Processos com "PROJETO IA" na coluna Assunto; null quando nenhuma base trouxe a coluna Assunto. */
  iaSubjectNumbers?: string[] | null
}

/**
 * Coluna "Assunto": processos abertos pela IA trazem a referência "PROJETO IA".
 * Os números desses processos ficam em `extras[IA_SUBJECT_KEY]`; `extras[SUBJECT_READ_KEY]` marca que alguma base trouxe a coluna.
 * As chaves começam com "#" e nunca coincidem com um número de processo.
 */
export const IA_SUBJECT_KEY = '#assunto-projeto-ia'
/** Número do Auto de Infração lido da planilha (Relação, Informações ou planilha única), guardado em `extras` por processo: chave AI_NUMBER_PREFIX + nº do processo. */
export const AI_NUMBER_PREFIX = '#ai-numero:'
/** Valor da multa lido da planilha (coluna "Multa" do Prospecta), por processo: chave MULTA_PREFIX + nº do processo. */
export const MULTA_PREFIX = '#multa:'
const MULTA_ALIASES = ['multa', 'valordamulta', 'valormulta', 'valordamultaaplicada']
const AI_NUMBER_ALIASES = ['numeroultimoautoinfracao', 'numerodoautodeinfracao', 'ndoautodeinfracao', 'numeroautoinfracao', 'numeroautodeinfracao', 'nautoinfracao', 'numeroai', 'nai']
export const SUBJECT_READ_KEY = '#assunto-lido'
export const isProjetoIASubject = (value: unknown) => /\bPROJETO\s*[-–]?\s*I\.?A\b/i.test(String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, ''))

const aliasMap = {
  process: ['numeroprocesso', 'processo', 'nprocesso', 'numerodoprocesso', 'numero'],
  fiscal: ['nomefiscal', 'fiscal', 'nomedofiscal', 'responsavelfiscal', 'fiscalgerador', 'fiscalresponsavel'],
  inspected: ['nomefiscalizado', 'fiscalizado', 'nomedaempresa', 'razaosocial', 'nome'],
  document: ['numerocnpj', 'cnpj', 'cpfcnpj', 'cnpjcpf', 'documento'],
  stage: ['andamento', 'etapa', 'status', 'movimentacao', 'movimento'],
  date: ['dataandamento', 'data', 'dataetapa', 'datadandamento', 'datamovimentacao'],
  subject: ['assunto', 'assuntos', 'assuntodoprocesso', 'assuntoprocesso', 'assuntodafiscalizacao'],
  /** Base resumida (uma linha por processo, como a do CRA-PE): fase atual, data de criação e do último andamento. */
  phase: ['fasedoprocesso', 'faseatual', 'fase', 'situacaodoprocesso', 'situacaoatual'],
  created: ['criadoem', 'datadecriacao', 'datacriacao', 'dataabertura', 'datadeabertura'],
  lastDate: ['datadoultimoandamento', 'dataultimoandamento', 'dataultimaetapa', 'atualizadoem'],
  motive: ['motivo', 'motivos', 'motivodafiscalizacao', 'motivosdafiscalizacao', 'motivofiscalizacao', 'motivosfiscalizacao', 'motivodoprocesso', 'motivosdoprocesso', 'motivodainfracao', 'infracao', 'infracoes', 'tipodeinfracao', 'tipoinfracao', 'enquadramento', 'descricao', 'observacao']
} as const

const normalizeText = (value: unknown) => String(value ?? '').trim()
const normalizeKey = (value: unknown) => normalizeText(value)
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]/g, '')

const cleanUpper = (value: string) => value.toUpperCase().replace(/–/g, '-').replace(/\s+/g, ' ').trim()

function findColumn(headers: string[], aliases: readonly string[], contains?: RegExp) {
  const normalized = headers.map(normalizeKey)
  for (const alias of aliases) {
    const index = normalized.indexOf(alias)
    if (index >= 0) return headers[index]
  }
  // Nome parecido (ex.: "Nº do Processo SEI", "Assunto do processo"): a primeira coluna cujo nome contém o trecho.
  if (contains) { const index = normalized.findIndex((key) => contains.test(key)); if (index >= 0) return headers[index] }
  return undefined
}

function parseDate(value: unknown): Date | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value
  if (typeof value === 'number' && Number.isFinite(value)) {
    try {
      const parsed = XLSX.SSF.parse_date_code(value)
      if (parsed) return new Date(parsed.y, parsed.m - 1, parsed.d, parsed.H || 0, parsed.M || 0, parsed.S || 0)
    } catch { /* fallback below */ }
  }
  const text = normalizeText(value)
  if (!text) return null
  const br = text.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/)
  if (br) {
    const year = Number(br[3].length === 2 ? `20${br[3]}` : br[3])
    return new Date(year, Number(br[2]) - 1, Number(br[1]), Number(br[4] || 0), Number(br[5] || 0), Number(br[6] || 0))
  }
  const parsed = new Date(text)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

export const dateOnly = (date: Date | null) => {
  if (!date || Number.isNaN(date.getTime())) return null
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

export const formatDate = (date: Date | null) => {
  if (!date) return '—'
  return new Intl.DateTimeFormat('pt-BR').format(dateOnly(date) as Date)
}

function addDays(date: Date | null, days: number) {
  if (!date) return null
  const result = dateOnly(date) as Date
  result.setDate(result.getDate() + days)
  return result
}

function dateValue(date: Date | null) {
  return date ? date.getTime() : Number.POSITIVE_INFINITY
}

export function isArStatus(status: string) {
  const upper = cleanUpper(status)
  return [
    'AR ONLINE ENTREGUE',
    'AR LIDO',
    'CORRESPONDÊNCIA ENVIADA',
    'AR ONLINE COM ERRO',
    'JUNTADA DE AR',
    'AR RECEBIDO',
    'RECEBIMENTO DO AR',
    'A.R. LIDO',
    'DEVOLUÇÃO DE CORRESPONDÊNCIA',
    'REENVIO DE CORRESPONDÊNCIA'
  ].some((needle) => upper.includes(needle))
}

export function arLabelForStatus(status: string): ArLabel | null {
  const upper = cleanUpper(status)
  if (upper.includes('AR ONLINE ENTREGUE')) return 'AR Online Entregue'
  if (upper.includes('AR LIDO') || upper.includes('A.R. LIDO')) return 'AR Lido'
  if (upper.includes('CORRESPONDÊNCIA ENVIADA') || upper.includes('CORRESPONDENCIA ENVIADA') || upper.includes('DEVOLUÇÃO DE CORRESPONDÊNCIA') || upper.includes('DEVOLUCAO DE CORRESPONDENCIA') || upper.includes('REENVIO DE CORRESPONDÊNCIA') || upper.includes('REENVIO DE CORRESPONDENCIA')) return 'Correspondência Enviada'
  if (upper.includes('AR ONLINE COM ERRO')) return 'AR Online com Erro'
  if (upper.includes('JUNTADA DE AR') || upper.includes('AR RECEBIDO') || upper.includes('RECEBIMENTO DO AR')) return 'Juntada de AR'
  return null
}

export function classifyStage(status: string): Phase {
  const upper = cleanUpper(status)
  if (upper.includes('TERMO DE ABERTURA')) return 'Termo de Abertura'
  if (upper.includes('INTIMAÇÃO') || upper.includes('INTIMACAO')) return 'Intimação'
  if (upper.includes('DEFESA PRÉVIA') || upper.includes('DEFESA PREVIA') || upper.includes('DEFESA AO AUTO DE INFRAÇÃO') || upper.includes('DEFESA AO AUTO DE INFRACAO') || upper.includes('DEFESA DE AUTO DE INFRAÇÃO') || upper.includes('DEFESA DE AUTO DE INFRACAO')) return 'Defesa Prévia'
  if (upper.includes('AI') && upper.includes('FALTA DE REGISTRO') && upper.includes('PJ')) return '4a. AI — Falta de Registro PJ'
  if (upper.includes('AI') && upper.includes('FALTA DE RESPONSÁVEL TÉCNICO') || upper.includes('AI') && upper.includes('FALTA DE RESPONSAVEL TECNICO')) return '4b. AI — Falta de Responsável Técnico'
  if (upper.includes('AI') && upper.includes('INADIMPLÊNCIA PJ') || upper.includes('AI') && upper.includes('INADIMPLENCIA PJ')) return '4c. AI — Inadimplência PJ'
  if (/\bAI\b/.test(upper)) return '4d. AI — Outros Tipos'
  if (upper.includes('FOLHA DE INFORMAÇÕES') || upper.includes('FOLHA DE INFORMACOES')) return 'Folha de Informações'
  if (upper.includes('PARECER DO CONSELHEIRO RELATOR')) return 'Parecer do Conselheiro Relator'
  if (upper.includes('OFÍCIO RECURSO AO CFA') || upper.includes('OFICIO RECURSO AO CFA')) return 'Ofício Recurso ao CFA'
  if (upper.includes('EM GRAU DE RECURSO NO CFA') || upper.includes('APRESENTOU RECURSO AO CFA') || upper.includes('OFÍCIO REMESSA AO CFA') || upper.includes('OFICIO REMESSA AO CFA')) return 'Em Grau de Recurso no CFA + Ofício Remessa'
  if (upper.includes('NOTIFICAÇÃO DÉBITO') || upper.includes('NOTIFICACAO DEBITO')) return 'Notificação de Débito'
  if (upper.includes('ARQUIVADO')) return 'Arquivado'
  if (upper.includes('CI AO FINANCEIRO')) return 'Enviado CI ao Financeiro'
  return 'Outras'
}

function extractMotive(status: string) {
  return status.replace(/^FISC\s*-\s*AI\s*[-–]?\s*/i, '').trim()
}

function uniqueText(values: string[]) {
  return [...new Set(values.map(normalizeText).filter(Boolean))]
}

/** Formatos de planilha aceitos (o leitor abre todos). */
export const SHEET_EXTENSIONS = ['xlsx', 'xlsm', 'xlsb', 'xls', 'csv', 'ods'] as const
export const SHEET_ACCEPT = SHEET_EXTENSIONS.map((ext) => `.${ext}`).join(',')
export const isSheetFile = (name: string) => SHEET_EXTENSIONS.includes((name.split('.').pop() || '').toLowerCase() as typeof SHEET_EXTENSIONS[number])

/** Ano do processo pelo número: "00001/2025" ou SEI "476905.003550/2026-84". */
export const processNumberYear = (number: string) => Number(number.match(/\/(\d{4})(?:-\d{1,2})?$/)?.[1] || 0)

/** Número do processo no formato da base de andamentos: "1/2025" vira "00001/2025"; espaços somem. */
export function canonicalProcess(value: unknown) {
  const text = normalizeText(value).replace(/\s+/g, '')
  const match = text.match(/^0*(\d{1,5})\/(\d{4})$/)
  return match ? `${match[1].padStart(5, '0')}/${match[2]}` : text
}

/** Linha do cabeçalho: a primeira, entre as 20 primeiras, que tem uma coluna de número do processo (há planilhas com título em cima). */
function headerRowIndex(sheet: XLSX.WorkSheet) {
  const top = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', blankrows: false, range: 0 }).slice(0, 20)
  const index = top.findIndex((cells) => Boolean(findColumn((cells as unknown[]).map(String), aliasMap.process, PROCESS_LIKE)))
  return index < 0 ? 0 : index
}
const PROCESS_LIKE = /^(n|no|num|numero)?(do|de)?processo(sei)?$/

/** CNPJ lido como número perde os zeros à esquerda: volta a ter 14 dígitos. */
const documentText = (value: unknown) => { const t = normalizeText(value); return /^\d{12,13}$/.test(t) ? t.padStart(14, '0') : t }

/** Fase da base resumida → andamento equivalente da base de andamentos (as fases finais seguem as mesmas regras). */
export function snapshotStage(phase: string, motive = '') {
  const p = phase.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase(), m = motive.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
  if (p.includes('ARQUIV')) return 'ARQUIVADO'
  if (p.includes('DEBITO')) return 'NOTIFICAÇÃO DÉBITO'
  if (p.includes('SEGUNDA INSTANCIA') || p.includes('CFA')) return 'EM GRAU DE RECURSO NO CFA'
  if (p.includes('PLENARIA') || p.includes('CONSELHEIRO')) return 'PARECER DO CONSELHEIRO RELATOR'
  if (p.includes('AUTO DE INFRA') || /\bAI\b/.test(p)) {
    if (m.includes('REGISTRO')) return 'FISC - AI - FALTA DE REGISTRO - PJ'
    if (m.includes('RESPONSAVEL TECNICO')) return 'FISC - AI - FALTA DE RESPONSÁVEL TÉCNICO'
    if (m.includes('ANUIDADE') || m.includes('INADIMPL')) return 'FISC - AI - INADIMPLÊNCIA PJ'
    return 'FISC - AI - OUTROS'
  }
  if (p.includes('OFICIO') || p.includes('NOTIFICACAO') || p.includes('INTIMACAO')) return 'INTIMAÇÃO'
  if (p.includes('ABERT') || !p) return 'FISC - TERMO DE ABERTURA'
  return phase
}

export async function parseFile(file: File): Promise<ParseResult> {
  if (!isSheetFile(file.name)) {
    throw new Error(`Formato não suportado: ${file.name}. Use XLSX, XLSM, XLSB, XLS, CSV ou ODS.`)
  }
  const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true, cellNF: false, cellText: false })
  const rows: RawRow[] = []
  const extraMotives: Record<string, string[]> = {}
  const recognizedSheets: string[] = []
  const skipped: string[] = []
  const warnings: string[] = []
  const preview: Record<string, unknown>[] = []

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName]
    if (!sheet['!ref']) continue
    const headerAt = headerRowIndex(sheet)
    const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '', raw: true, range: headerAt })
    if (!rawRows.length) continue
    const headers = Object.keys(rawRows[0])
    const columns = {
      process: findColumn(headers, aliasMap.process, PROCESS_LIKE),
      fiscal: findColumn(headers, aliasMap.fiscal),
      inspected: findColumn(headers, aliasMap.inspected),
      document: findColumn(headers, aliasMap.document),
      stage: findColumn(headers, aliasMap.stage),
      date: findColumn(headers, aliasMap.date),
      motive: findColumn(headers, aliasMap.motive),
      city: findColumn(headers, ['cidade', 'municipio']),
      subject: findColumn(headers, aliasMap.subject, /assunto/),
      motiveField: findColumn(headers, aliasMap.motive),
      phase: findColumn(headers, aliasMap.phase),
      created: findColumn(headers, aliasMap.created),
      lastDate: findColumn(headers, aliasMap.lastDate),
      aiNumber: findColumn(headers, AI_NUMBER_ALIASES),
      multa: findColumn(headers, MULTA_ALIASES)
    }
    // Base resumida: número do processo e fase atual, sem a coluna de andamento. Vira dois andamentos por processo (abertura e fase atual).
    // Só para outros regionais: o CRA-BA usa a base de andamentos do Implanta.
    const snapshot = REGIONAL.uf !== 'BA' && Boolean(columns.process && !columns.stage && columns.phase)
    if (snapshot) warnings.push(`Base resumida (${sheetName}): uma linha por processo, sem o histórico de andamentos. A fase é a atual; o estoque de 30/09 e as finalizações usam a data do último andamento.`)
    const hasEventShape = Boolean(columns.process && (columns.stage || snapshot))
    // Base complementar: tem o número do processo e não tem andamentos. Lê Assunto e Motivo; as outras colunas ficam guardadas na planilha.
    const hasAuxShape = Boolean(columns.process && !columns.stage && !snapshot)
    if (hasAuxShape) {
      const used = [columns.process, columns.subject, columns.motive].filter(Boolean)
      if (!columns.subject && !columns.motive) skipped.push(`${sheetName}: base complementar sem coluna de Assunto ou Motivo (colunas: ${headers.slice(0, 12).join(', ')}).`)
      else warnings.push(`Base complementar (${sheetName}): ${rawRows.length.toLocaleString('pt-BR')} linhas; colunas usadas: ${used.join(', ')}.`)
    }
    if (columns.subject && (hasEventShape || hasAuxShape)) extraMotives[SUBJECT_READ_KEY] = ['1']
    // Base complementar só conta se trouxer Assunto ou Motivo (abas de filtros/geração do relatório ficam de fora).
    if (hasAuxShape && !columns.subject && !columns.motive) continue
    if (!hasEventShape && !hasAuxShape) { skipped.push(`${sheetName}: sem coluna de número do processo (colunas: ${headers.slice(0, 12).join(', ') || 'nenhuma'}).`); continue }
    recognizedSheets.push(sheetName)
    if (preview.length < 8) preview.push(...rawRows.slice(0, 8 - preview.length).map((row) => ({ ...row, __sheet: sheetName, __file: file.name })))

    rawRows.forEach((row, index) => {
      const processNumber = canonicalProcess(columns.process ? row[columns.process] : '')
      if (!processNumber) return
      const motive = normalizeText(columns.motive ? row[columns.motive] : '')
      if (motive) extraMotives[processNumber] = uniqueText([...(extraMotives[processNumber] || []), motive])
      const aiNumber = columns.aiNumber ? normalizeText(row[columns.aiNumber]) : ''
      if (aiNumber) { // mais de uma planilha pode trazer o AI: vale a que lista mais Autos de Infração (a Relação traz só o último e às vezes vem em branco)
        const cnt = (t: string) => (t.match(/\d+\/\d{4}/g) || []).length, k = AI_NUMBER_PREFIX + processNumber
        if (!extraMotives[k] || cnt(aiNumber) >= cnt(extraMotives[k][0])) extraMotives[k] = [aiNumber]
      }
      const multaTxt = columns.multa ? normalizeText(row[columns.multa]) : ''
      if (multaTxt) extraMotives[MULTA_PREFIX + processNumber] = [multaTxt]
      if (columns.subject && isProjetoIASubject(row[columns.subject])) extraMotives[IA_SUBJECT_KEY] = uniqueText([...(extraMotives[IA_SUBJECT_KEY] || []), processNumber])
      if (!hasEventShape) return
      if (snapshot) {
        const base = { numeroProcesso: processNumber, nomeFiscal: normalizeText(columns.fiscal ? row[columns.fiscal] : '') || 'Não informado', nomeFiscalizado: normalizeText(columns.inspected ? row[columns.inspected] : ''),
          numeroCNPJ: documentText(columns.document ? row[columns.document] : ''), cidade: normalizeText(columns.city ? row[columns.city] : '') || undefined,
          motivoFiscalizacao: motive || undefined, motivoExtra: motive, sourceFile: file.name, sourceSheet: sheetName, sourceRow: index + 2 }
        const created = parseDate(columns.created ? row[columns.created] : null), last = parseDate(columns.lastDate ? row[columns.lastDate] : null) || created
        const phase = snapshotStage(normalizeText(row[columns.phase as string]), motive)
        rows.push({ ...base, andamento: 'FISC - TERMO DE ABERTURA', dataAndamento: created || last })
        if (phase !== 'FISC - TERMO DE ABERTURA') rows.push({ ...base, andamento: phase, dataAndamento: last })
        return
      }
      const status = normalizeText(columns.stage ? row[columns.stage] : '')
      if (!status) return
      rows.push({
        numeroProcesso: processNumber,
        nomeFiscal: normalizeText(columns.fiscal ? row[columns.fiscal] : '') || 'Não informado',
        nomeFiscalizado: normalizeText(columns.inspected ? row[columns.inspected] : ''),
        numeroCNPJ: normalizeText(columns.document ? row[columns.document] : ''),
        andamento: status,
        cidade: normalizeText(columns.city ? row[columns.city] : '') || undefined,
        motivoFiscalizacao: normalizeText(columns.motiveField ? row[columns.motiveField] : '') || undefined,
        dataAndamento: parseDate(columns.date ? row[columns.date] : null),
        motivoExtra: motive,
        sourceFile: file.name,
        sourceSheet: sheetName,
        sourceRow: index + 2
      })
    })
  }

  const auxiliaryOnly = !rows.length && recognizedSheets.length > 0 && Object.keys(extraMotives).length > 0
  if (!rows.length && !auxiliaryOnly) {
    throw new Error(`${file.name}: não encontrei uma aba que o sistema saiba ler. ${skipped.join(' ')} É preciso uma coluna com o número do processo e, para a base de andamentos, Andamento e Data; para a base complementar, Assunto ou Motivo.`)
  }
  if (rows.some((row) => !row.dataAndamento)) warnings.push('Alguns registros não têm uma data reconhecida; neles a data limite ficará vazia.')
  return { rows, extraMotives, preview: { fileName: file.name, size: file.size, sheets: workbook.SheetNames, recognizedSheets, rowCount: rows.length, preview, warnings } }
}

const emptyArCounts = (): ArCounts => ({ 'AR Online Entregue': 0, 'AR Lido': 0, 'Correspondência Enviada': 0, 'AR Online com Erro': 0, 'Juntada de AR': 0 })

function countAr(rows: RawRow[]) {
  const counts = emptyArCounts()
  for (const row of rows) {
    const label = arLabelForStatus(row.andamento)
    if (label) counts[label]++
  }
  return counts
}

function sumAr(a: ArCounts, b: ArCounts) {
  return AR_LABELS.reduce((acc, label) => ({ ...acc, [label]: a[label] + b[label] }), emptyArCounts())
}

/** Ofício de falta de registro no histórico do processo. */
export const OFFICE_NO_REGISTRATION = /OF[IÍ]CIO FALTA DE REGISTRO/i

/** Motivo preenchido de verdade na coluna da planilha (vazio e "Não informado" não contam). */
export const informativeMotive = (value: string | undefined) => (value && !/^n[aã]o informado$/i.test(value.trim()) ? value.trim() : '')

/** "Falta de Administrador Responsável Técnico" e "Falta de Responsável Técnico" são o mesmo motivo: somam em qualquer lugar. */
export const RT_MERGED = 'FALTA DE RESPONSÁVEL TÉCNICO (inclui Administrador Responsável Técnico)'
/** "Falta de Registro - PJ" é o mesmo motivo que "Falta de Registro de Pessoa Jurídica": somam em qualquer lugar. */
export const PJ_MERGED = 'FALTA DE REGISTRO DE PESSOA JURÍDICA'
export const mergeMotive = (motive: string) => {
  const value = motive.trim()
  if (/^FALTA DE (ADMINISTRADOR )?RESPONS[ÁA]VEL T[ÉE]CNICO$/i.test(value)) return RT_MERGED
  if (/^FALTA DE REGISTRO\s*(-|DE|DA)?\s*(PJ|PESSOA JUR[ÍI]DICA)$/i.test(value)) return PJ_MERGED
  return motive
}
const mergeJoined = (value: string) => uniqueText(value.split(' | ').map(mergeMotive)).join(' | ')

export function motiveFor(rows: RawRow[], extras: Record<string, string[]>, processNumber: string, document = '') {
  // 1) Motivo informado na planilha (coluna de motivo ou base auxiliar).
  // A base de andamentos manda: o motivo de uma base complementar só vale quando os andamentos não trazem motivo.
  const own = uniqueText(rows.map((row) => informativeMotive(row.motivoFiscalizacao)).filter(Boolean))
  const informed = own.length ? own : uniqueText((extras[processNumber] || []).map(informativeMotive).filter(Boolean))
  if (informed.length) return mergeJoined(informed.join(' | '))
  // 2) Sem motivo informado: Pessoa Física (CPF) = Falta de Registro Profissional.
  if (personTypeFromDocument(document) === 'PF') return PF_MOTIVE
  // 3) Último recurso: motivo do Auto de Infração no histórico.
  const ai = uniqueText(rows.filter((row) => /\bAI\b/i.test(row.andamento)).map((row) => extractMotive(row.andamento)))
  if (ai.length) return mergeJoined(ai.join(' | '))
  // 4) Ofício de "falta de registro" a pessoa jurídica (nos casos com motivo informado, 99,6% eram Falta de Registro PJ).
  if (rows.some((row) => OFFICE_NO_REGISTRATION.test(row.andamento))) return 'FALTA DE REGISTRO DE PESSOA JURÍDICA'
  return 'Não identificado até o momento'
}

export function buildDataset(rows: RawRow[], extras: Record<string, string[]> = {}, today = new Date()): ProcessingResult {
  const grouped = new Map<string, RawRow[]>()
  for (const row of rows) {
    const list = grouped.get(row.numeroProcesso) || []
    list.push(row)
    grouped.set(row.numeroProcesso, list)
  }
  const byFiscal = new Map<string, FiscalReport>()
  const archivedProcesses: ProcessRow[] = []
  const monthlyFinalized = new Map<string, MonthlyFinalizedMetric>()
  const stockRecords: { fiscal: string; firstDate: Date | null; finalDate: Date | null; finalHistory: FinalTransition[] }[] = []
  const processRecords: ProcessRecord[] = []
  const cities = cityLabeler(rows.map((row) => row.cidade))
  const monthlyStart = new Date(today.getFullYear(), 9, 1)

  for (const groupRows of grouped.values()) {
    const sorted = [...groupRows].sort((a, b) => dateValue(a.dataAndamento) - dateValue(b.dataAndamento) || a.sourceRow - b.sourceRow)
    const first = sorted.find((row) => row.nomeFiscal && row.nomeFiscal !== 'Não informado') || sorted[0]
    let previousPhase: Phase = 'Outras'
    const events: AttributedEvent[] = sorted.map((row) => {
      const ar = isArStatus(row.andamento)
      const phase = ar ? previousPhase : classifyStage(row.andamento)
      if (!ar) previousPhase = phase
      return { ...row, phase, isAr: ar }
    })
    const nonAr = events.filter((event) => !event.isAr)
    const current = nonAr[nonAr.length - 1] || events[events.length - 1]
    const latest = events[events.length - 1]
    const rawPhase = current?.phase || 'Outras'
    const currentPhaseEvents = events.filter((event) => !event.isAr && event.phase === rawPhase)
    const lastPhaseEvent = currentPhaseEvents[currentPhaseEvents.length - 1] || current
    const stageDate = lastPhaseEvent?.dataAndamento || null
    /** Prazo a partir do 1º AR recebido depois do andamento (até o próximo andamento não-AR); sem AR recebido, o cálculo antigo (andamento + 13 dias). */
    const dueAfter = (ev: AttributedEvent | undefined, until?: AttributedEvent): Date | null => {
      if (!ev?.dataAndamento) return null
      if (!USAR_PRAZO_AR) return addDays(ev.dataAndamento, PRAZO_ANTIGO_DIAS)
      const from = events.indexOf(ev), to = until ? events.indexOf(until) : events.length
      for (let k = from + 1; k < to; k += 1) { const a = events[k]; if (a.isAr && a.dataAndamento && isArRecebido(a.andamento)) return prazoFim(a.dataAndamento) }
      return addDays(ev.dataAndamento, PRAZO_ANTIGO_DIAS)
    }
    const dueDate = lastPhaseEvent ? dueAfter(lastPhaseEvent) : addDays(stageDate, PRAZO_ANTIGO_DIAS) // data limite EXIBIDA / vencido (regra do AR)
    // Fase, Ofício → Notificação de Débito e finalização seguem SEMPRE andamento + 13 dias: a regra do AR muda só o vencimento mostrado (pedido de 13/12/2026).
    const classDue = addDays(stageDate, PRAZO_ANTIGO_DIAS)
    const todayOnly = dateOnly(today) as Date
    // Regra: processo em "Ofício Recurso ao CFA" cujo prazo (após o AR) venceu vira Notificação de Débito, na data do vencimento.
    const autoDebt = AUTO_DEBT_AFTER_DEADLINE && rawPhase === 'Ofício Recurso ao CFA' && Boolean(classDue && classDue < todayOnly)
    const currentPhase: Phase = autoDebt ? 'Notificação de Débito' : rawPhase
    const fiscal = sorted.find((row) => row.nomeFiscal && row.nomeFiscal !== 'Não informado')?.nomeFiscal || first.nomeFiscal || 'Não informado'
    const closed = currentPhase === 'Arquivado' || currentPhase === 'Notificação de Débito' || currentPhase === 'Em Grau de Recurso no CFA + Ofício Remessa'
    // Histórico de situação final: finalHistory (para o estoque; "Enviada CI ao Financeiro" conta como etapa ativa)
    // e histT (para a data da finalização; a CI ao Financeiro é transparente: arquivar depois dela não é uma nova finalização).
    const finalHistory: FinalTransition[] = [], histT: FinalTransition[] = []
    const push = (list: FinalTransition[], date: Date | null, final: boolean, phase?: string, realDate?: Date | null) => { if (date && (list.length ? list[list.length - 1].final !== final : final)) list.push({ date, final, phase, realDate: realDate || undefined }) }
    nonAr.forEach((event, i) => {
      const isFinal = FINAL_PHASES.includes(event.phase)
      push(finalHistory, event.dataAndamento, isFinal, event.phase)
      if (event.phase !== 'Enviado CI ao Financeiro') push(histT, event.dataAndamento, isFinal, event.phase)
      // "Ofício Recurso ao CFA" sem nova etapa dentro do prazo: vira Notificação de Débito na data do vencimento.
      if (AUTO_DEBT_AFTER_DEADLINE && event.phase === 'Ofício Recurso ao CFA') {
        const nextEvent = nonAr[i + 1], due = addDays(event.dataAndamento, PRAZO_ANTIGO_DIAS), next = nextEvent?.dataAndamento || null
        // Se o andamento seguinte já é a Notificação de Débito, vale a data real dela. Senão, o Ofício vira Notificação na data do vencimento.
        if (due && nextEvent?.phase !== 'Notificação de Débito' && (next ? due < next : due < todayOnly)) {
          push(finalHistory, due, true, 'Notificação de Débito'); push(histT, due, true, 'Notificação de Débito')
        }
      }
    })
    const lastT = histT[histT.length - 1]
    const finalDate: Date | null = closed ? (lastT?.final ? lastT.date : stageDate) : null
    const oficioDue = rawPhase === 'Ofício Recurso ao CFA' && !autoDebt ? classDue : null
    // Processo hoje fora de fase final, aberto até 30/09, que já teve fase final e voltou: os andamentos posteriores valem e ele conta para a meta,
    // EXCETO se já teve Notificação de Débito: esse é considerado finalizado (regra do coordenador, 07/12/2026). Em Ofício Recurso ao CFA sempre conta (regra anterior).
    if (oficioDue || (!closed && !finalHistory.some((t) => t.final && t.phase === 'Notificação de Débito'))) { for (let i = finalHistory.length - 1; i >= 0; i -= 1) if (finalHistory[i].final) finalHistory.splice(i, 1) }
    stockRecords.push({ fiscal, firstDate: sorted[0]?.dataAndamento || null, finalDate, finalHistory })
    processRecords.push({ oficioDue, number: first.numeroProcesso, year: processNumberYear(first.numeroProcesso), fiscal, closed, firstDate: sorted[0]?.dataAndamento || null, finalDate, finalHistory })
    if (closed && finalDate && dateOnly(finalDate)! >= monthlyStart) {
      const month = `${finalDate.getFullYear()}-${String(finalDate.getMonth() + 1).padStart(2, '0')}`
      const key = `${fiscal}::${month}`
      const entry = monthlyFinalized.get(key) || { fiscal, month, debtNotice: 0, appeal: 0, archived: 0, total: 0 }
      if (currentPhase === 'Notificação de Débito') entry.debtNotice += 1
      if (currentPhase === 'Em Grau de Recurso no CFA + Ofício Remessa') entry.appeal += 1
      if (currentPhase === 'Arquivado') entry.archived += 1
      entry.total += 1
      monthlyFinalized.set(key, entry)
    }
    const overdue = Boolean(!closed && dueDate && dueDate < todayOnly)
    const inspectedName = sorted.find((row) => row.nomeFiscalizado)?.nomeFiscalizado || first.nomeFiscalizado
    const document = sorted.find((row) => row.numeroCNPJ)?.numeroCNPJ || first.numeroCNPJ
    let report = byFiscal.get(fiscal)
    if (!report) {
      const emptyPhaseDetails = {} as Record<Phase, PhaseDetailRow[]>
      const emptyPhaseCounts = {} as Record<Phase, number>
      for (const phase of PHASES) {
        emptyPhaseDetails[phase] = []
        emptyPhaseCounts[phase] = 0
      }
      report = { fiscal, processes: [], phaseDetails: emptyPhaseDetails, events: [], metrics: { total: 0, archived: 0, debtNotice: 0, appeal: 0, calculationBase: 0, completedPercent: 0, missingPercent: 0, targetPercent: TARGET_PERCENT }, phaseCounts: emptyPhaseCounts }
      byFiscal.set(fiscal, report)
    }
    const arCounts = countAr(sorted)
    const processRow: ProcessRow = { city: cities.label(cities.key(sorted.map((row) => row.cidade).find((c) => cities.key(c))) || ''), personType: personTypeFromDocument(document), fiscal, processNumber: first.numeroProcesso, inspectedName, document, motive: motiveFor(sorted, extras, first.numeroProcesso, document), currentPhase, currentStatus: current?.andamento || '', stageDate, dueDate, latestStatus: latest?.andamento || '', latestDate: latest?.dataAndamento || null, overdue, arCounts }
    if (currentPhase === 'Arquivado') {
      report.metrics.archived += 1
      // arquivados: fora dos quadros por fase, mas aparecem na aba Processos (Situação: Finalizados/Ambos)
      archivedProcesses.push({ ...processRow, dueDate: null, overdue: false })
      continue
    }
    report.processes.push(processRow)
    report.events.push(...currentPhaseEvents)

    for (const phase of PHASES) {
      if (phase !== currentPhase) continue
      const phaseEvents = currentPhaseEvents
      if (!phaseEvents.length) continue
      const phaseAr = countAr(phaseEvents)
      const uniqueStatuses = uniqueText(phaseEvents.map((event) => event.andamento))
      const otherDetail = phase === 'Outras' ? uniqueStatuses.join(' | ') : ''
      report.phaseDetails[phase].push({ processNumber: first.numeroProcesso, inspectedName, document, motive: motiveFor(sorted, extras, first.numeroProcesso, document), phase, firstDate: phaseEvents.map((event) => event.dataAndamento).filter(Boolean).sort((a, b) => dateValue(a) - dateValue(b))[0] || null, lastDate: phaseEvents.map((event) => event.dataAndamento).filter(Boolean).sort((a, b) => dateValue(b) - dateValue(a))[0] || null, currentPhase, lastPhaseStatus: phaseEvents[phaseEvents.length - 1].andamento, detailedOtherStages: otherDetail, phaseStatuses: uniqueStatuses.join(' | '), arCounts: phaseAr })
    }
  }

  const reports = [...byFiscal.values()].sort((a, b) => a.fiscal.localeCompare(b.fiscal, 'pt-BR'))
  for (const report of reports) {
    report.processes.sort((a, b) => {
      const aFinal = FINAL_PHASES.includes(a.currentPhase) ? 1 : 0
      const bFinal = FINAL_PHASES.includes(b.currentPhase) ? 1 : 0
      return aFinal - bFinal || a.processNumber.localeCompare(b.processNumber, 'pt-BR')
    })
    report.events.sort((a, b) => dateValue(a.dataAndamento) - dateValue(b.dataAndamento))
    report.phaseCounts = Object.fromEntries(PHASES.map((phase) => [phase, report.processes.filter((process) => process.currentPhase === phase).length])) as Record<Phase, number>
    report.phaseCounts['Arquivado'] = report.metrics.archived
    const total = report.processes.length + report.metrics.archived
    const archived = report.metrics.archived
    const debtNotice = report.phaseCounts['Notificação de Débito']
    const appeal = report.phaseCounts['Em Grau de Recurso no CFA + Ofício Remessa']
    const calculationBase = total - archived - debtNotice - appeal
    const completedPercent = total ? (archived + debtNotice + appeal) / total : 0
    report.metrics = { total, archived, debtNotice, appeal, calculationBase, completedPercent, missingPercent: Math.max(0, TARGET_PERCENT - completedPercent), targetPercent: TARGET_PERCENT }
  }

  const monthlyStock: MonthlyStockMetric[] = []
  for (let monthIndex = 9; monthIndex <= 11; monthIndex += 1) {
    const start = new Date(today.getFullYear(), monthIndex, 1)
    const end = new Date(today.getFullYear(), monthIndex + 1, 1)
    const month = `${today.getFullYear()}-${String(monthIndex + 1).padStart(2, '0')}`
    const fiscalNames = [...new Set(stockRecords.map((record) => record.fiscal))]
    for (const fiscal of fiscalNames) {
      const records = stockRecords.filter((record) => record.fiscal === fiscal)
      const initial = records.filter((record) => record.firstDate && record.firstDate < start && !finalBefore(record, start)).length
      const ending = records.filter((record) => record.firstDate && record.firstDate < end && !finalBefore(record, end)).length
      // Saídas = estavam no estoque (início do mês ou abertos no mês) e passaram a fase final até o fim do mês.
      const finalized = records.filter((record) => record.firstDate && record.firstDate < end && !(record.firstDate < start && finalBefore(record, start)) && finalBefore(record, end)).length
      // Entradas = abertos no mês + processos que voltaram de fase final (ex.: julgados pelo CFA e devolvidos). Fecha a conta: inicial + entradas - saídas = final.
      const entries = ending - initial + finalized
      monthlyStock.push({ fiscal, month, initial, entries, finalized, ending })
    }
  }
  const finalizedAll = new Map<string, MonthlyFinalizedAllMetric>()
  for (const record of stockRecords) {
    if (!record.finalDate) continue
    const month = `${record.finalDate.getFullYear()}-${String(record.finalDate.getMonth() + 1).padStart(2, '0')}`
    const entry = finalizedAll.get(`${record.fiscal}::${month}`) || { fiscal: record.fiscal, month, finalized: 0 }
    entry.finalized += 1
    finalizedAll.set(`${record.fiscal}::${month}`, entry)
  }
  return { reports, allProcesses: reports.flatMap((report) => report.processes), archivedProcesses, processRecords, monthlyFinalizedAll: [...finalizedAll.values()].sort((a, b) => a.month.localeCompare(b.month)), monthlyFinalized: [...monthlyFinalized.values()].sort((a, b) => a.month.localeCompare(b.month)), monthlyStock, generatedAt: new Date(), sourceRows: rows.length, iaSubjectNumbers: extras[SUBJECT_READ_KEY] ? (extras[IA_SUBJECT_KEY] || []) : null }
}

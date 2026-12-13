import * as XLSX from 'xlsx'
import { DUE_SOON_DAYS } from './config'
import { arLabelForStatus, dateOnly, FINAL_PHASES, formatDate, ProcessRow } from './processData'
import { processYear } from './format'
import { saveFile } from './saveFile'
import { localDoAndamento } from './ondeEsta'

export const ALL_FISCALS = 'Todos os fiscais'
export const ALL_PHASES = 'Todas as fases'
/** Filtro que reúne as fases 4a a 4d (Auto de Infração, todos os tipos). */
export const ALL_AI = 'Auto de Infração (todos os tipos)'
export const ALL_MOTIVES = 'Todos os motivos'
export const ALL_AR_TYPES = 'Todos os tipos de AR'
export const NO_AR = 'Sem AR'
export const ALL_YEARS = 'Todos os anos'
export const ALL_PERSONS = 'PF e PJ'
export const ALL_CITIES = 'Todos os municípios'
export const NO_CITY = 'Sem município informado'
export const ALL_DUES = 'Todos os prazos'
export const DUE_OVERDUE = 'Vencidos'
export const DUE_SOON = 'A vencer'
/** Em andamento e ainda dentro do prazo (inclui o Ofício Recurso ao CFA, que nunca fica "vencido": vencido o prazo, vira Notificação de Débito). */
export const DUE_IN_TERM = 'No prazo'

/** Onde está (pedido de 11/12/2026): pelo último andamento que não é de AR (mesma regra da aba Outras informações). */
export const ALL_PLACES = 'Todos os locais'
export const PLACE_JUR = 'No Jurídico'
export const PLACE_CFA = 'No CFA'
export const PLACE_BOTH = 'No Jurídico ou no CFA'
export const placeOf = (row: ProcessRow) => localDoAndamento(row.currentStatus)
/** Dias desde o andamento que levou ao Jurídico/CFA (data da fase atual). */
export const daysInPlace = (row: ProcessRow, today: Date = dateOnly(new Date()) as Date) => (row.stageDate ? Math.max(0, Math.round((today.getTime() - (dateOnly(row.stageDate) as Date).getTime()) / 86400000)) : null)

export type ProcessView = 'Ativos' | 'Finalizados' | 'Ambos'

export type ProcessFilters = {
  view: ProcessView
  fiscal: string
  phase: string
  motive: string
  arType: string
  year: string
  due: string
  person: string
  city: string
  search: string
  /** Onde está: Jurídico, CFA ou ambos (opcional). */
  place?: string
  /** Lista de processos vinda de outra aba (ex.: link das Metas do setor); vazio = sem lista. */
  numbers?: string[]
  /** Descrição da lista (aparece acima da tabela). */
  listLabel?: string
}

export const defaultFilters: ProcessFilters = {
  view: 'Ambos', fiscal: ALL_FISCALS, phase: ALL_PHASES, motive: ALL_MOTIVES, arType: ALL_AR_TYPES, year: ALL_YEARS, due: ALL_DUES, person: ALL_PERSONS, city: ALL_CITIES, search: ''
}

const isFinal = (row: ProcessRow) => FINAL_PHASES.includes(row.currentPhase)

/** Processo em andamento, ainda não vencido, com data limite em até `days` dias. */
export function isDueSoon(row: ProcessRow, today: Date = dateOnly(new Date()) as Date, days: number = DUE_SOON_DAYS) {
  if (isFinal(row) || row.overdue || !row.dueDate) return false
  return Math.round((row.dueDate.getTime() - today.getTime()) / 86400000) <= days
}

export type SortKey = 'processNumber' | 'fiscal' | 'inspectedName' | 'currentPhase' | 'motive' | 'personType' | 'city' | 'dueDate'
export type SortDir = 'asc' | 'desc'

export function sortProcesses(rows: ProcessRow[], key: SortKey | null, dir: SortDir): ProcessRow[] {
  if (!key) return rows
  const factor = dir === 'asc' ? 1 : -1
  const value = (row: ProcessRow) => (key === 'dueDate' ? row.dueDate?.getTime() ?? Infinity : String(row[key] || ''))
  return [...rows].sort((a, b) => {
    const x = value(a), y = value(b)
    return (typeof x === 'number' && typeof y === 'number' ? (x === y ? 0 : x < y ? -1 : 1) : String(x).localeCompare(String(y), 'pt-BR')) * factor
  })
}

export function paginate<T>(rows: T[], page: number, pageSize: number) {
  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  const current = Math.min(Math.max(0, page), pages - 1)
  return { rows: rows.slice(current * pageSize, (current + 1) * pageSize), page: current, pages }
}

/** Aplica os filtros da Visão Operacional. Finalizados ficam por último, depois por número do processo. */
export function filterProcesses(rows: ProcessRow[], f: ProcessFilters, today: Date = dateOnly(new Date()) as Date): ProcessRow[] {
  const query = f.search.trim().toLocaleLowerCase('pt-BR')
  const list = f.numbers ? new Set(f.numbers) : null
  return rows.filter((row) => {
    if (list && !list.has(row.processNumber)) return false
    const finalized = isFinal(row)
    const statusMatch = f.view === 'Ambos' || (f.view === 'Finalizados' ? finalized : !finalized)
    const fiscalMatch = f.fiscal === ALL_FISCALS || row.fiscal === f.fiscal
    const phaseMatch = f.phase === ALL_PHASES || (f.phase === ALL_AI ? /^4[a-d]\./.test(row.currentPhase) : row.currentPhase === f.phase)
    const motiveMatch = f.motive === ALL_MOTIVES || row.motive === f.motive
    // O tipo de AR considera somente o último andamento do processo.
    // O tipo de AR considera somente o último andamento; "Sem AR" = o último andamento não é de AR.
    const lastAr = arLabelForStatus(row.latestStatus)
    const arMatch = f.arType === ALL_AR_TYPES || (f.arType === NO_AR ? lastAr === null : lastAr === f.arType)
    const yearMatch = f.year === ALL_YEARS || processYear(row) === f.year
    const dueMatch = f.due === ALL_DUES || (f.due === DUE_OVERDUE ? !finalized && row.overdue : f.due === DUE_IN_TERM ? !finalized && !row.overdue && Boolean(row.dueDate) && (row.dueDate as Date) >= today : isDueSoon(row, today))
    const personMatch = f.person === ALL_PERSONS || row.personType === f.person
    const cityMatch = f.city === ALL_CITIES || (f.city === NO_CITY ? !row.city : row.city === f.city)
    const place = f.place && f.place !== ALL_PLACES ? placeOf(row) : null
    const placeMatch = !f.place || f.place === ALL_PLACES || (f.place === PLACE_JUR ? place === 'juridico' : f.place === PLACE_CFA ? place === 'cfa' : place !== null)
    const textMatch = !query || [row.processNumber, row.inspectedName, row.fiscal, row.motive, row.currentPhase].join(' ').toLocaleLowerCase('pt-BR').includes(query)
    return statusMatch && fiscalMatch && phaseMatch && motiveMatch && arMatch && yearMatch && dueMatch && personMatch && cityMatch && placeMatch && textMatch
  }).sort((a, b) => (isFinal(a) ? 1 : 0) - (isFinal(b) ? 1 : 0) || a.processNumber.localeCompare(b.processNumber, 'pt-BR'))
}

export function exportFilteredProcesses(rows: ProcessRow[]) {
  if (!rows.length) return
  const data = rows.map((row) => ({
    Processo: row.processNumber,
    Fiscal: row.fiscal,
    Município: row.city || '—',
    Tipo: row.personType,
    Fiscalizado: row.inspectedName || '—',
    'Fase atual': row.currentPhase,
    Motivo: row.motive,
    'Último AR': arLabelForStatus(row.latestStatus) || '—',
    'Data limite': formatDate(row.dueDate),
    Situação: isFinal(row) ? 'Finalizado' : row.overdue ? 'Vencido' : 'Em andamento',
    'Onde está': placeOf(row) === 'juridico' ? 'Jurídico' : placeOf(row) === 'cfa' ? 'CFA' : '—',
    'Desde': placeOf(row) ? formatDate(row.stageDate) : '—',
    'Dias lá': placeOf(row) ? daysInPlace(row) ?? '—' : '—'
  }))
  const sheet = XLSX.utils.json_to_sheet(data)
  sheet['!cols'] = [{ wch: 18 }, { wch: 28 }, { wch: 24 }, { wch: 8 }, { wch: 34 }, { wch: 42 }, { wch: 48 }, { wch: 25 }, { wch: 16 }, { wch: 16 }, { wch: 12 }, { wch: 12 }, { wch: 9 }]
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, sheet, 'Processos filtrados')
  void saveFile(`Processos_Filtrados_${new Date().toISOString().slice(0, 10)}.xlsx`, XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer)
}

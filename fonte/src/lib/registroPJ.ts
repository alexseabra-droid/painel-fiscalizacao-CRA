import * as XLSX from 'xlsx'
import { demoFinance, isDemo } from './demo'
import { askPersistence } from './savedBases'
import { normText } from './city'
import { IA_SUBJECT_KEY, SUBJECT_READ_KEY, informativeMotive, processNumberYear, type RawRow } from './processData'
import { IA_START_YEAR } from './config'
import { isHighlightedFiscal } from './meta'
import { digits } from './recebimentos'

/**
 * Registro PJ (pedido do Alexandre, 09/12/2026): PJ registradas no CRA (planilha "relação de profissionais e empresas" do
 * SISCAF, uma linha por inscrição) cruzadas pelo CNPJ com os processos de fiscalização de Falta de Registro
 * de PJ (grupo PJ). Conta como "veio da fiscalização" a PJ cujo processo foi aberto até a data do requerimento de registro
 * (sem ela, a data de inscrição). CNPJ exato; sem processo no CNPJ exato, vale a raiz (8 dígitos, matriz/filial).
 * A planilha fica guardada só neste navegador (IndexedDB), como as demais bases.
 */
export type Registro = { cnpj: string; name: string; number: string; inscricao: string; requerimento: string; tipo: string; situacao: string; cidade: string
  /** Datas (AAAA-MM-DD) das responsabilidades técnicas da PJ (coluna ResponsabilidadesTecnicas: "... dd/mm/aaaa - nome"); só nas relações carregadas depois de 14/12/2026. */
  rts?: string[] }
export type SavedRegistros = { fileName: string; loadedAt: string; registros: Registro[] }

const DB_NAME = 'fiscflux', STORE = 'bases', KEY = 'registros-pj'
function open(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null)
      const req = indexedDB.open(DB_NAME, 1)
      req.onupgradeneeded = () => req.result.createObjectStore(STORE)
      req.onsuccess = () => resolve(req.result); req.onerror = () => resolve(null); req.onblocked = () => resolve(null)
    } catch { resolve(null) }
  })
}
const run = <T,>(db: IDBDatabase, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => new Promise<T | undefined>((resolve) => {
  try { const tx = db.transaction(STORE, mode); const req = f(tx.objectStore(STORE)); tx.oncomplete = () => resolve(req.result); tx.onerror = () => resolve(undefined); tx.onabort = () => resolve(undefined) } catch { resolve(undefined) }
})
export async function saveRegistros(data: SavedRegistros): Promise<boolean> { if (isDemo()) return false; void askPersistence(); const db = await open(); if (!db) return false; const ok = await run(db, 'readwrite', (s) => s.put(data, KEY)); db.close(); return ok !== undefined }
export async function loadRegistros(): Promise<SavedRegistros | null> {
  if (isDemo()) { return { fileName: 'Demonstração (dados fictícios).xlsx', loadedAt: new Date().toISOString(), registros: demoFinance().registros } } // demonstração: só dados fictícios
  const db = await open(); if (!db) return null
  const v = (await run(db, 'readonly', (s) => s.get(KEY))) as SavedRegistros | undefined; db.close()
  return v && Array.isArray(v.registros) ? v : null
}
export async function clearRegistros(): Promise<void> { const db = await open(); if (!db) return; await run(db, 'readwrite', (s) => s.delete(KEY)); db.close() }

const iso = (v: unknown): string => {
  if (v instanceof Date) return isNaN(v.getTime()) ? '' : `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`
  const s = String(v ?? '').trim()
  const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/); if (br) return `${br[3]}-${br[2]}-${br[1]}`
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[1]}-${m[2]}-${m[3]}` : ''
}
const pick = (r: Record<string, unknown>, ...names: string[]) => { for (const n of names) { const k = Object.keys(r).find((x) => normText(x) === normText(n)); if (k && r[k] !== '' && r[k] != null) return r[k] } return '' }

/** Lê a relação de profissionais e empresas (só pessoas jurídicas, CNPJ de 14 dígitos). */
export function parseRegistros(buffer: ArrayBuffer, fileName: string): SavedRegistros {
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true })
  const sheet = wb.Sheets[wb.SheetNames.find((n) => normText(n) === 'dados') || wb.SheetNames[0]]
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' })
  const head = rows[0] ? Object.keys(rows[0]).map(normText) : []
  if (!head.includes(normText('CPFCNPJ')) || !head.includes(normText('DataInscricao'))) throw new Error('Esta planilha não parece ser a relação de profissionais e empresas (faltam as colunas CPFCNPJ e DataInscricao).')
  const registros: Registro[] = []
  for (const r of rows) {
    const cnpj = digits(pick(r, 'CPFCNPJ')), inscricao = iso(pick(r, 'DataInscricao'))
    const cat = normText(String(pick(r, 'Categoria')))
    if (cnpj.length !== 14 || !inscricao || (cat && !cat.includes('jurid'))) continue
    registros.push({ cnpj, inscricao, requerimento: iso(pick(r, 'DataRequerimentoRegistro')) || inscricao, name: String(pick(r, 'NomeProfissionalEmpresa', 'NomeSocialFantasia')), number: String(pick(r, 'NumeroRegistro', 'NumeroInscricao')), tipo: String(pick(r, 'TipoInscricao')), situacao: String(pick(r, 'SituacaoAtual')), cidade: String(pick(r, 'Cidade')), rts: [...String(pick(r, 'ResponsabilidadesTecnicas')).matchAll(/(\d{2})\/(\d{2})\/(\d{4})/g)].map((m) => `${m[3]}-${m[2]}-${m[1]}`) })
  }
  if (!registros.length) throw new Error('Nenhuma pessoa jurídica com CNPJ e data de inscrição na planilha.')
  return { fileName, loadedAt: new Date().toISOString(), registros }
}

export type PJProcess = { number: string; cnpj: string; fiscal: string; opened: string }
export type RegistroMatch = Registro & { year: number; via: 'cnpj' | 'raiz' | null; process: PJProcess | null; days: number | null; laterOnly: boolean }
/** Ano de abertura do processo (só os anos da base de processos carregada) e quantas PJ registradas vieram dos processos desse ano. */
/** Parte do ano: processos criados pela IA ou pelos fiscais (só de IA_START_YEAR em diante). */
export type RegistroSplit = { opened: number; fromFisc: number }
export type RegistroYear = { ia?: RegistroSplit; fiscais?: RegistroSplit; year: number; /** Processos abertos no ano com motivo Falta de Registro de PJ. */ opened: number; /** Processos distintos que levaram aos registros do ano. */ converted: number; /** PJ registradas no ano (data da inscrição) vindas de processo de Falta de Registro de PJ. */ fromFisc: number; /** Total de PJ registradas no regional no ano (data da inscrição; toda a relação do SISCAF). */ registered: number }
export type RegistroData = { records: RegistroMatch[]; byYear: RegistroYear[]; byFiscal: { fiscal: string; total: number }[]; totals: { total: number; registered: number; opened: number; converted: number; fromFisc: number; laterOnly: number; principal: number; secundario: number; medianDays: number | null }; pjProcesses: number }

const isoOf = (d: Date | null) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '')
const dayDiff = (a: string, b: string) => Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 86400000)

/** Só o motivo Falta de Registro de Pessoa Jurídica (pedido do Alexandre, 10/12/2026). */
export const isFaltaRegistroPJ = (motive: string | undefined) => { const m = normText(motive || ''); return m.includes('falta de registro') && m.includes('pessoa jur') }

/** Motivo INFORMADO no processo (coluna de motivo da base de andamentos ou, sem ela, da base complementar); sem dedução pelo histórico. */
const informedMotive = (rows: RawRow[], extras: Record<string, string[]>, number: string) => {
  const own = rows.map((r) => informativeMotive(r.motivoFiscalizacao)).filter(Boolean)
  return (own.length ? own : (extras[number] || []).map(informativeMotive).filter(Boolean)).join(' | ')
}

/** Processos de fiscalização do grupo PJ (Falta de Registro de PJ) com CNPJ de 14 dígitos. */
export function pjProcesses(rows: RawRow[], extras: Record<string, string[]>): PJProcess[] {
  const byProcess = new Map<string, RawRow[]>()
  for (const row of rows) { const l = byProcess.get(row.numeroProcesso) || []; l.push(row); byProcess.set(row.numeroProcesso, l) }
  const out: PJProcess[] = []
  for (const [number, list] of byProcess) {
    const sorted = [...list].sort((a, b) => (a.dataAndamento?.getTime() ?? 0) - (b.dataAndamento?.getTime() ?? 0))
    const cnpj = digits(sorted[0].numeroCNPJ)
    if (cnpj.length !== 14) continue
    if (!isFaltaRegistroPJ(informedMotive(sorted, extras, number))) continue
    const opened = isoOf(sorted.find((r) => r.dataAndamento)?.dataAndamento || null)
    if (!opened) continue
    out.push({ number, cnpj, fiscal: sorted.find((r) => r.nomeFiscal && r.nomeFiscal !== 'Não informado')?.nomeFiscal || sorted[0].nomeFiscal || 'Não informado', opened })
  }
  return out
}

/** Processos abertos por ano (ano do número) com motivo Falta de Registro de PJ, com ou sem CNPJ. */
export function pjOpenedByYear(rows: RawRow[], extras: Record<string, string[]>): Map<number, number> {
  return new Map([...pjOpenedList(rows, extras).reduce((m, p) => m.set(p.year, (m.get(p.year) || 0) + 1), new Map<number, number>())])
}
/** Processos de Falta de Registro de PJ (motivo informado): número, ano e se foi criado pela IA. */
export function pjOpenedList(rows: RawRow[], extras: Record<string, string[]>): { number: string; year: number; ia: boolean }[] {
  const ia = iaChecker(extras)
  const byProcess = new Map<string, RawRow[]>()
  for (const row of rows) { const l = byProcess.get(row.numeroProcesso) || []; l.push(row); byProcess.set(row.numeroProcesso, l) }
  const out: { number: string; year: number; ia: boolean }[] = []
  for (const [number, list] of byProcess) {
    const year = processNumberYear(number); if (year < 1990) continue
    const sorted = [...list].sort((a, b) => (a.dataAndamento?.getTime() ?? 0) - (b.dataAndamento?.getTime() ?? 0))
    if (!isFaltaRegistroPJ(informedMotive(sorted, extras, number))) continue
    const fiscal = sorted.find((r) => r.nomeFiscal && r.nomeFiscal !== 'Não informado')?.nomeFiscal || sorted[0].nomeFiscal || ''
    out.push({ number, year, ia: ia(number, fiscal, year) })
  }
  return out
}
/** Criado pela IA: "PROJETO IA" no assunto; sem a coluna Assunto, os do fiscal do Projeto IA de IA_START_YEAR em diante (mesma regra da Visão geral). */
export function iaChecker(extras: Record<string, string[]>) {
  const subject = extras[SUBJECT_READ_KEY] ? new Set(extras[IA_SUBJECT_KEY] || []) : null
  return (number: string, fiscal: string, year: number) => (subject ? subject.has(number) : isHighlightedFiscal(fiscal) && year >= IA_START_YEAR)
}

/** Ano do processo: o do número (ou o da abertura, sem ano no número). */
export const procYear = (p: PJProcess) => processNumberYear(p.number) || +p.opened.slice(0, 4)
/** Anos da relação de processos carregada (ano do número do processo). */
const processNumberYears = (rows: RawRow[]) => new Set([...new Set(rows.map((r) => r.numeroProcesso))].map(processNumberYear).filter((y) => y > 1990))

export function computeRegistroPJ(rows: RawRow[], extras: Record<string, string[]>, registros: Registro[]): RegistroData {
  const procs = pjProcesses(rows, extras)
  const byCnpj = new Map<string, PJProcess[]>(), byRoot = new Map<string, PJProcess[]>()
  for (const p of procs) { (byCnpj.get(p.cnpj) || byCnpj.set(p.cnpj, []).get(p.cnpj)!).push(p); const k = p.cnpj.slice(0, 8); (byRoot.get(k) || byRoot.set(k, []).get(k)!).push(p) }
  const first = (l: PJProcess[]) => l.reduce((a, b) => (b.opened < a.opened ? b : a))
  const records: RegistroMatch[] = registros.map((r): RegistroMatch => {
    const exact = byCnpj.get(r.cnpj) || [], root = byRoot.get(r.cnpj.slice(0, 8)) || []
    const before = (l: PJProcess[]) => l.filter((p) => p.opened <= r.requerimento)
    const e = before(exact), o = before(root)
    const process = e.length ? first(e) : o.length ? first(o) : null
    return { ...r, year: +r.inscricao.slice(0, 4), via: e.length ? 'cnpj' : o.length ? 'raiz' : null, process, days: process ? dayDiff(process.opened, r.inscricao) : null, laterOnly: !process && (exact.length > 0 || root.length > 0) }
  }).sort((a, b) => b.inscricao.localeCompare(a.inscricao) || a.name.localeCompare(b.name, 'pt-BR'))
  const fisc = records.filter((r) => r.process)
  // Por ano (pedido do Alexandre): só os anos da base de processos carregada; processos abertos no ano (Falta de Registro de PJ)
  // e PJ registradas no ano (data da inscrição) que vieram de processo de fiscalização aberto antes do pedido de registro.
  const openedList = pjOpenedList(rows, extras), isIA = iaChecker(extras)
  const openedBy = new Map<number, number>(); for (const p of openedList) openedBy.set(p.year, (openedBy.get(p.year) || 0) + 1)
  const procIA = (p: PJProcess) => isIA(p.number, p.fiscal, procYear(p))
  const split = (year: number, l: RegistroMatch[], ia: boolean): RegistroSplit => ({ opened: openedList.filter((p) => p.year === year && p.ia === ia).length, fromFisc: l.filter((r) => procIA(r.process!) === ia).length })
  const years = [...processNumberYears(rows)].filter((y) => openedBy.has(y)).sort((a, b) => a - b)
  const byYear = years.map((year) => { const l = fisc.filter((r) => r.year === year); return { year, registered: records.filter((r) => r.year === year).length, opened: openedBy.get(year) || 0, converted: new Set(l.map((r) => r.process!.number)).size, fromFisc: l.length, ...(year >= IA_START_YEAR ? { ia: split(year, l, true), fiscais: split(year, l, false) } : {}) } })
  const fiscals = new Map<string, number>(); for (const r of fisc) fiscals.set(r.process!.fiscal, (fiscals.get(r.process!.fiscal) || 0) + 1)
  const days = fisc.map((r) => r.days!).sort((a, b) => a - b)
  const median = days.length ? (days.length % 2 ? days[(days.length - 1) / 2] : (days[days.length / 2 - 1] + days[days.length / 2]) / 2) : null
  const sec = fisc.filter((r) => normText(r.tipo).startsWith('secund')).length
  return { records, byYear, pjProcesses: procs.length,
    byFiscal: [...fiscals.entries()].map(([fiscal, total]) => ({ fiscal, total })).sort((a, b) => b.total - a.total || a.fiscal.localeCompare(b.fiscal, 'pt-BR')),
    totals: { total: records.length, registered: byYear.reduce((a, y) => a + y.registered, 0), opened: byYear.reduce((s, y) => s + y.opened, 0), converted: new Set(fisc.map((r) => r.process!.number)).size, fromFisc: fisc.length, laterOnly: records.filter((r) => r.laterOnly).length, principal: fisc.length - sec, secundario: sec, medianDays: median } }
}
export const pctTxt = (a: number, b: number) => (b ? (a / b * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '0,0') + '%'
export const brDate = (s: string) => (s ? s.split('-').reverse().join('/') : '')
export const fmtCnpj = (c: string) => c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')

/** Comparativo com o total de registros do regional (pedido de 11/12/2026): por ano, total de PJ registradas na relação do SISCAF
 *  (data da inscrição, principais e filiais) × as vindas da fiscalização. Só os anos que a relação carregada cobre. */
export type RegistroComparativo = { rows: { year: number; registered: number; fromFisc: number; others: number; pct: string }[]; total: { registered: number; fromFisc: number; others: number; pct: string }; from: number; to: number }
export function registroComparativo(d: RegistroData): RegistroComparativo | null {
  const ys = d.records.map((r) => r.year).filter((y) => y > 1900)
  if (!ys.length) return null
  const from = Math.min(...ys), to = Math.max(...ys)
  const rows = d.byYear.filter((y) => y.year >= from && y.year <= to).map((y) => ({ year: y.year, registered: y.registered, fromFisc: y.fromFisc, others: y.registered - y.fromFisc, pct: pctTxt(y.fromFisc, y.registered) }))
  if (!rows.length) return null
  const registered = rows.reduce((a, r) => a + r.registered, 0), fromFisc = rows.reduce((a, r) => a + r.fromFisc, 0)
  return { rows, total: { registered, fromFisc, others: registered - fromFisc, pct: pctTxt(fromFisc, registered) }, from, to }
}

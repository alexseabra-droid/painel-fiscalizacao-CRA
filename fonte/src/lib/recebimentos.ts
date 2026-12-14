import * as XLSX from 'xlsx'
import { demoFinance, isDemo } from './demo'
import { askPersistence } from './savedBases'
import { normText } from './city'
import { motiveGroup } from './executiveReport'
import { classifyStage, isArStatus, mergeMotive, motiveFor, type RawRow } from './processData'

/**
 * Recebimentos (relatório sintético do SISCAF): guardados no navegador (IndexedDB). Podem ser vários relatórios
 * (ex.: um por período); os pagamentos são somados e o que aparece em mais de um relatório conta uma vez.
 * Carregar de novo um arquivo com o mesmo nome substitui o anterior.
 */
export type Payment = { cnpj: string; name: string; date: string; valor: number; tipo: string; exercicio: string; parcela: string; forma: string }
export type ReceiptSource = { fileName: string; loadedAt: string; generatedAt: string; payments: Payment[] }
export type SavedReceipts = ReceiptSource & { sources?: ReceiptSource[] }

const DB_NAME = 'fiscflux', STORE = 'bases', KEY = 'recebimentos'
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
export async function saveReceipts(data: SavedReceipts): Promise<boolean> { if (isDemo()) return false; void askPersistence(); const db = await open(); if (!db) return false; const ok = await run(db, 'readwrite', (s) => s.put(data, KEY)); db.close(); return ok !== undefined }
export async function loadReceipts(): Promise<SavedReceipts | null> {
  if (isDemo()) { const iso = new Date().toISOString(); return { fileName: 'Demonstração (dados fictícios).xlsx', loadedAt: iso, generatedAt: new Date().toLocaleDateString('pt-BR'), payments: demoFinance().payments } } // demonstração: só dados fictícios
  const db = await open(); if (!db) return null
  const v = (await run(db, 'readonly', (s) => s.get(KEY))) as SavedReceipts | undefined; db.close()
  return v && Array.isArray(v.payments) ? v : null
}
const payKey = (p: Payment) => [p.cnpj, p.date, p.valor.toFixed(2), p.tipo, p.exercicio, p.parcela, p.forma].join('|')
/** Junta vários relatórios: um pagamento repetido entre relatórios (períodos sobrepostos) conta uma vez; dentro do mesmo relatório, repetições são mantidas. */
export function combineReceipts(sources: ReceiptSource[]): SavedReceipts | null {
  if (!sources.length) return null
  const best = new Map<string, Payment[]>()
  for (const src of sources) {
    const mine = new Map<string, Payment[]>()
    for (const p of src.payments) { const k = payKey(p); const l = mine.get(k); if (l) l.push(p); else mine.set(k, [p]) }
    for (const [k, l] of mine) if (l.length > (best.get(k)?.length || 0)) best.set(k, l)
  }
  const payments = [...best.values()].flat().sort((a, b) => a.date.localeCompare(b.date))
  const last = [...sources].sort((a, b) => a.loadedAt.localeCompare(b.loadedAt)).at(-1)!
  return { fileName: sources.length === 1 ? sources[0].fileName : `${sources.length} relatórios (${sources.map((x) => x.fileName).join('; ')})`, loadedAt: last.loadedAt, generatedAt: sources.length === 1 ? sources[0].generatedAt : '', payments, sources }
}
/** Data da consulta ao SISCAF (data de geração do relatório mais recente; sem ela, a data em que foi carregado). */
export function receiptsConsulted(v: SavedReceipts | null): string {
  const ds = receiptSources(v).map((s) => (/\d{2}\/\d{2}\/\d{4}/.exec(s.generatedAt)?.[0]) || (s.loadedAt ? new Date(s.loadedAt).toLocaleDateString('pt-BR') : '')).filter(Boolean)
  const key = (d: string) => d.split('/').reverse().join('')
  return ds.sort((a, b) => key(b).localeCompare(key(a)))[0] || new Date().toLocaleDateString('pt-BR')
}
export const receiptSources = (v: SavedReceipts | null): ReceiptSource[] => !v ? [] : v.sources?.length ? v.sources : [{ fileName: v.fileName, loadedAt: v.loadedAt, generatedAt: v.generatedAt, payments: v.payments }]
/** Acrescenta relatórios aos já guardados (mesmo nome de arquivo substitui). Devolve o conjunto e se conseguiu guardar. */
export async function addReceipts(parsed: ReceiptSource[]): Promise<{ data: SavedReceipts; stored: boolean }> {
  const names = new Set(parsed.map((p) => p.fileName))
  const data = combineReceipts([...receiptSources(await loadReceipts()).filter((x) => !names.has(x.fileName)), ...parsed])!
  return { data, stored: await saveReceipts(data) }
}
/** Retira um relatório do conjunto guardado. */
export async function removeReceiptSource(fileName: string): Promise<SavedReceipts | null> {
  const data = combineReceipts(receiptSources(await loadReceipts()).filter((x) => x.fileName !== fileName))
  if (data) await saveReceipts(data); else await clearReceipts()
  return data
}
/** Lê e acrescenta vários arquivos de uma vez; erros por arquivo voltam em `errors`. */
export async function addReceiptFiles(files: File[]): Promise<{ data: SavedReceipts | null; stored: boolean; added: number; errors: string[] }> {
  const ok: ReceiptSource[] = [], errors: string[] = []
  for (const f of files) { try { const { sources: _s, ...one } = parseReceipts(await f.arrayBuffer(), f.name); void _s; ok.push(one) } catch (e) { errors.push(`${f.name}: ${e instanceof Error ? e.message : 'não consegui ler'}`) } }
  if (!ok.length) return { data: await loadReceipts(), stored: false, added: 0, errors }
  const r = await addReceipts(ok); return { ...r, added: ok.length, errors }
}
export async function clearReceipts(): Promise<void> { if (isDemo()) return; const db = await open(); if (!db) return; await run(db, 'readwrite', (s) => s.delete(KEY)); db.close() }

export const digits = (s: unknown) => String(s ?? '').replace(/\D/g, '')
const num = (v: unknown) => (typeof v === 'number' ? v : Number(String(v ?? '').replace(/\./g, '').replace(',', '.')) || 0)
const iso = (v: unknown): string => {
  if (v instanceof Date) return v.toISOString().slice(0, 10)
  const m = String(v ?? '').match(/^(\d{2})\/(\d{2})\/(\d{4})/); if (m) return `${m[3]}-${m[2]}-${m[1]}`
  const d = new Date(String(v)); return isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10)
}

/** Lê o "Relatório de Recebimentos Analítico". A data de geração vem da aba "Geracao" (se existir). */
export function parseReceipts(buffer: ArrayBuffer, fileName: string): SavedReceipts {
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true })
  const sheetName = wb.SheetNames.find((n) => normText(n) === 'dados') || wb.SheetNames[0]
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName], { defval: '' })
  if (!rows.length || !('CpfCnpj' in rows[0]) || !('ValorTotal' in rows[0]) || !('DataPagamento' in rows[0])) throw new Error('Esta planilha não parece ser o Relatório de Recebimentos (faltam as colunas CpfCnpj, ValorTotal e DataPagamento).')
  const payments: Payment[] = []
  for (const r of rows) {
    if (normText(String(r.Estorno ?? '')) === 'sim') continue
    const date = iso(r.DataPagamento), cnpj = digits(r.CpfCnpj)
    if (!date || !cnpj) continue
    payments.push({ cnpj, name: String(r.NomeRazaoSocial || ''), date, valor: num(r.ValorTotal), tipo: String(r.TipoDebito || ''), exercicio: String(r.AnoReferencia || r.Exercicio || ''), parcela: String(r.Parcela || ''), forma: String(r.FormaPagamento || '') })
  }
  let generatedAt = ''
  const g = wb.SheetNames.find((n) => normText(n).startsWith('geracao'))
  if (g) for (const row of XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[g], { header: 1 })) if (normText(String(row[0] ?? '')).includes('data e hora')) generatedAt = String(row[1] instanceof Date ? (row[1] as Date).toLocaleString('pt-BR') : row[1] ?? '')
  return { fileName, loadedAt: new Date().toISOString(), generatedAt, payments }
}

export type InadRecord = {
  cnpj: string; inspected: string; processes: string[]; opened: Date | null; phase: string
  /** Data do 1º Auto de Infração (andamento FISC - AI) entre os processos do CNPJ. */
  aiDate: Date | null
  paidCount: number; paidValue: number; lastPayment: string; before: number; beforeValue: number
  payments: Payment[]
  /** Parcelamentos: "Cartão 10x (considerado pago)", "Boleto 3 de 12 parcelas pagas" ou "À vista" (pedido do Alexandre, 10/12/2026). */
  parcelamento: string
  /** Parcelas do cartão de crédito ainda não creditadas: contam como pagas (estimadas pela média das parcelas do mesmo parcelamento). */
  cardToReceive: number
}
export type InadData = {
  records: InadRecord[]
  totals: { inspected: number; paid: number; value: number; payments: number; beforeOnly: number; beforeValue: number }
}

/** Débitos que contam na Inadimplência PJ (pedido do Alexandre, 11/12/2026): só Anuidade, Anuidade Proporcional e Anuidade
 *  Complementar de Pessoa Jurídica (multas e demais débitos ficam fora). Aceita o nome com ou sem "Pessoa Jurídica"/"PJ" e o ano;
 *  recusa anuidade de pessoa física, profissional ou outra variação. */
export function isInadType(tipo: string) {
  const t = normText(tipo)
  if (!t.includes('anuidade') || /pessoa fisica|\bpf\b|profissional|multa/.test(t)) return false
  const rest = t.replace(/anuidades?|proporcional|complementar|pessoa juridica|\bpj\b|\bde\b|\bda\b|\bdo\b|\d+/g, '').replace(/[^a-z]/g, '')
  return rest === ''
}

/** Fiscalizados de Inadimplência PJ (CNPJ de 14 dígitos) cruzados com os recebimentos. Conta só os pagamentos do CNPJ feitos na data de abertura do processo ou depois; os anteriores ficam identificados à parte e não entram no total. */
export function computeInad(rows: RawRow[], extras: Record<string, string[]>, receipts: Payment[]): InadData {
  const byProcess = new Map<string, RawRow[]>()
  for (const row of rows) { const l = byProcess.get(row.numeroProcesso) || []; l.push(row); byProcess.set(row.numeroProcesso, l) }
  const byCnpj = new Map<string, InadRecord>()
  const payByCnpj = new Map<string, Payment[]>()
  for (const p of receipts) { if (!isInadType(p.tipo)) continue; const l = payByCnpj.get(p.cnpj) || []; l.push(p); payByCnpj.set(p.cnpj, l) }
  for (const [number, list] of byProcess) {
    const sorted = [...list].sort((a, b) => (a.dataAndamento?.getTime() ?? 0) - (b.dataAndamento?.getTime() ?? 0))
    const first = sorted[0], cnpj = digits(first.numeroCNPJ)
    if (cnpj.length !== 14) continue
    // O motivo da fiscalização precisa estar informado como Inadimplência (não vale motivo deduzido do histórico) e o fiscalizado ser PJ.
    const informed = [...sorted.map((r) => r.motivoFiscalizacao || ''), ...(extras[number] || [])].some((m) => normText(m).includes('inadimpl'))
    if (!informed || motiveGroup(mergeMotive(motiveFor(sorted, extras, number, first.numeroCNPJ || ''))) !== 'INAD') continue
    const nonAr = sorted.filter((r) => !isArStatus(r.andamento)); const last = nonAr[nonAr.length - 1] || sorted[sorted.length - 1]
    const opened = sorted.find((r) => r.dataAndamento)?.dataAndamento || null
    const aiDate = sorted.find((r) => r.dataAndamento && /\bfisc\s*-\s*ai\b/.test(normText(r.andamento)))?.dataAndamento || null
    const cur = byCnpj.get(cnpj)
    if (!cur) byCnpj.set(cnpj, { cnpj, inspected: first.nomeFiscalizado || '', processes: [number], opened, aiDate, phase: classifyStage(last.andamento), paidCount: 0, paidValue: 0, lastPayment: '', before: 0, beforeValue: 0, payments: [], parcelamento: '', cardToReceive: 0 })
    else { cur.processes.push(number); if (opened && (!cur.opened || opened < cur.opened)) cur.opened = opened; if (aiDate && (!cur.aiDate || aiDate < cur.aiDate)) cur.aiDate = aiDate }
  }
  const records = [...byCnpj.values()]
  for (const r of records) {
    const startIso = r.opened ? `${r.opened.getFullYear()}-${String(r.opened.getMonth() + 1).padStart(2, '0')}-${String(r.opened.getDate()).padStart(2, '0')}` : ''
    for (const p of payByCnpj.get(r.cnpj) || []) {
      // Só conta pagamento na data de abertura do processo ou depois; o anterior fica só identificado (before), fora do total.
      if (startIso && p.date < startIso) { r.before++; r.beforeValue += p.valor; continue }
      r.paidCount++; r.paidValue += p.valor; r.payments.push(p); if (p.date > r.lastPayment) r.lastPayment = p.date
    }
    const pl = installmentPlans(r.payments)
    r.parcelamento = pl.map((x) => x.text).join('; ')
    r.cardToReceive = Math.round(pl.reduce((s, x) => s + x.cardToReceive, 0) * 100) / 100
    r.paidValue += r.cardToReceive
    r.paidValue = Math.round(r.paidValue * 100) / 100; r.beforeValue = Math.round(r.beforeValue * 100) / 100
    r.payments.sort((a, b) => a.date.localeCompare(b.date))
  }
  records.sort((a, b) => a.inspected.localeCompare(b.inspected, 'pt-BR'))
  return summarizeInad(records)
}
/** Cartão de crédito (no débito é pagamento único). */
export const isCreditCard = (forma: string) => { const f = normText(forma); return (f.includes('credito') || f.includes('cartao')) && !f.includes('debito') }
/**
 * Parcelamentos de um CNPJ pelo relatório de recebimentos (só traz o que foi recebido): agrupa por débito, ano de referência e nº total de parcelas ("k/N").
 * Boleto: conta só as parcelas recebidas ("k de N pagas"). Cartão de crédito: o parcelamento conta como pago; parcelas que ainda não aparecem
 * no relatório entram como "a creditar" pela média das parcelas do mesmo parcelamento.
 */
export function installmentPlans(payments: Payment[]) {
  const plans = new Map<string, { key: string; tipo: string; total: number; parcels: Set<number>; count: number; value: number; card: boolean }>()
  for (const p of payments) {
    const m = p.parcela.match(/(\d+)\s*\/\s*(\d+)/), k = m ? +m[1] : 1, n = m ? +m[2] : 1
    const card = isCreditCard(p.forma), key = [p.tipo, p.exercicio, n, card].join('|')
    const pl = plans.get(key) || { key, tipo: p.tipo, total: n, parcels: new Set<number>(), count: 0, value: 0, card }
    pl.parcels.add(k); pl.count++; pl.value += p.valor; plans.set(key, pl)
  }
  return [...plans.values()].map((pl) => {
    const paid = Math.min(pl.parcels.size, pl.total)
    const cardToReceive = pl.card && paid < pl.total ? (pl.value / paid) * (pl.total - paid) : 0
    const text = pl.total <= 1 ? (pl.card ? 'Cartão à vista' : 'À vista') : pl.card ? `Cartão ${pl.total}x (considerado pago)` : `Boleto: ${paid} de ${pl.total} parcelas pagas`
    return { ...pl, paid, cardToReceive, text }
  })
}
export function summarizeInad(records: InadRecord[]): InadData {
  const paid = records.filter((r) => r.paidCount > 0)
  return { records,
    totals: { inspected: records.length, paid: paid.length, value: Math.round(paid.reduce((s, r) => s + r.paidValue, 0) * 100) / 100, payments: paid.reduce((s, r) => s + r.paidCount, 0), beforeOnly: records.filter((r) => r.before > 0).length, beforeValue: Math.round(records.reduce((s, r) => s + r.beforeValue, 0) * 100) / 100 } }
}

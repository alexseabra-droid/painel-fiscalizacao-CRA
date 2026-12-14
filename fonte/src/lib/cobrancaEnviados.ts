/**
 * Controle dos processos já encaminhados ao Financeiro para cobrança (pedido de 14/12/2026): a chave é o número do processo, para a lista nunca repetir
 * um processo já enviado. Fica neste navegador (localStorage) e, para o dono, também no documento `cadastro/enviados` (por sigla), como a cobrança.
 */
import { REGIONAL } from './config'
import { isDemo } from './demo'

export type Enviado = { number: string; em: string; lote: string; por?: string; ref?: string }
export const ENVIADOS_DOC = 'cadastro/enviados'
export const ENVIADOS_EVENT = 'fiscflux:enviados'
const key = () => `fiscflux:cobrancaEnviados:${REGIONAL.sigla}`
const valid = (v: unknown): v is Enviado[] => Array.isArray(v) && v.every((m) => m && typeof m.number === 'string' && typeof m.em === 'string' && typeof m.lote === 'string')
let demoMem: Enviado[] = []
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function loadEnviados(): Enviado[] {
  if (isDemo()) return demoMem
  try { const v = JSON.parse(localStorage.getItem(key()) || '[]'); return valid(v) ? v : [] } catch { return [] }
}
function emit() { if (typeof window !== 'undefined') window.dispatchEvent(new Event(ENVIADOS_EVENT)) }
function save(list: Enviado[]) {
  if (isDemo()) { demoMem = list; emit(); return }
  try { if (list.length) localStorage.setItem(key(), JSON.stringify(list)); else localStorage.removeItem(key()) } catch { /* sem espaço */ }
  void (async () => { try { const { readOwnerDoc, writeOwnerDoc } = await import('./acesso'); const cur = (await readOwnerDoc(ENVIADOS_DOC)) || {}; await writeOwnerDoc(ENVIADOS_DOC, { ...cur, [REGIONAL.sigla]: list }) } catch { /* sem banco */ } })()
  emit()
}
/** Registra um lote: processos novos entram com a data e o operador; um número já registrado não é duplicado. Devolve quantos entraram. */
export function marcarEnviados(numbers: string[], por = '', today = new Date(), ref = ''): number {
  const have = new Set(loadEnviados().map((e) => e.number)), lote = `${iso(today)}T${String(today.getHours()).padStart(2, '0')}:${String(today.getMinutes()).padStart(2, '0')}`
  const novos = [...new Set(numbers)].filter((n) => !have.has(n)).map((number) => ({ number, em: iso(today), lote, ...(por.trim() ? { por: por.trim() } : {}), ...(ref.trim() ? { ref: ref.trim() } : {}) }))
  if (novos.length) save([...loadEnviados(), ...novos])
  return novos.length
}
/** Desfaz o último lote registrado (engano ao marcar). Devolve quantos saíram. */
export function desfazerUltimoLote(): number {
  const list = loadEnviados(); if (!list.length) return 0
  const last = list.map((e) => e.lote).sort().pop()!
  save(list.filter((e) => e.lote !== last)); return list.filter((e) => e.lote === last).length
}
export const desfazerEnviado = (number: string) => save(loadEnviados().filter((e) => e.number !== number))

/** Separa o que já foi encaminhado (fica de fora da lista nova) do que é novo. */
export function semDuplicar<T extends { number: string }>(rows: T[], enviados: Enviado[] = loadEnviados()): { novos: T[]; repetidos: (T & { enviadoEm: string; enviadoPor: string; enviadoRef: string })[] } {
  const by = new Map(enviados.map((e) => [e.number, e]))
  const novos: T[] = [], repetidos: (T & { enviadoEm: string; enviadoPor: string; enviadoRef: string })[] = []
  for (const r of rows) { const e = by.get(r.number); if (e) repetidos.push({ ...r, enviadoEm: e.em.split('-').reverse().join('/'), enviadoPor: e.por || '', enviadoRef: e.ref || '' }); else novos.push(r) }
  return { novos, repetidos }
}

/** Ao abrir: o banco do dono vale quando tem lista; senão sobe a do navegador. */
export async function syncEnviados(): Promise<boolean> {
  if (isDemo()) return false
  try {
    const { readOwnerDoc } = await import('./acesso')
    const doc = await readOwnerDoc(ENVIADOS_DOC), remote = doc?.[REGIONAL.sigla], local = loadEnviados()
    if (valid(remote) && JSON.stringify(remote) !== JSON.stringify(local)) { localStorage.setItem(key(), JSON.stringify(remote)); emit(); return true }
    if (!valid(remote) && local.length) save(local)
  } catch { /* sem banco */ }
  return false
}

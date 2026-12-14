/**
 * Processos regularizados no prazo do AI em que o operador DECIDIU MANTER o Auto de Infração (pedido de 14/12/2026): por exemplo, a empresa ainda deve
 * uma anuidade em aberto no SISCAF, informação que só o operador vê. Ficam fora da sinalização "fazer a folha de arquivamento", com o motivo anotado.
 * Guardado no navegador (localStorage) e, para o dono, também no documento `cadastro/regularizados` (por sigla), como a cobrança.
 */
import { REGIONAL } from './config'
import { isDemo } from './demo'

export type Mantido = { number: string; motivo: string; em: string; por?: string }
export const MANTIDOS_DOC = 'cadastro/regularizados'
export const MANTIDOS_EVENT = 'fiscflux:mantidos'
const key = () => `fiscflux:regularizadosMantidos:${REGIONAL.sigla}`
const valid = (v: unknown): v is Mantido[] => Array.isArray(v) && v.every((m) => m && typeof m.number === 'string' && typeof m.motivo === 'string')
let demoMem: Mantido[] = []

export function loadMantidos(): Mantido[] {
  if (isDemo()) return demoMem
  try { const v = JSON.parse(localStorage.getItem(key()) || '[]'); return valid(v) ? v : [] } catch { return [] }
}
function emit() { if (typeof window !== 'undefined') window.dispatchEvent(new Event(MANTIDOS_EVENT)) }
function save(list: Mantido[]) {
  if (isDemo()) { demoMem = list; emit(); return }
  try { if (list.length) localStorage.setItem(key(), JSON.stringify(list)); else localStorage.removeItem(key()) } catch { /* sem espaço */ }
  void (async () => { try { const { readOwnerDoc, writeOwnerDoc } = await import('./acesso'); const cur = (await readOwnerDoc(MANTIDOS_DOC)) || {}; await writeOwnerDoc(MANTIDOS_DOC, { ...cur, [REGIONAL.sigla]: list }) } catch { /* sem banco */ } })()
  emit()
}
export const OPERADOR_KEY = 'fiscflux:operador'
export const loadOperador = () => { try { return localStorage.getItem(OPERADOR_KEY) || '' } catch { return '' } }
export const saveOperador = (nome: string) => { try { localStorage.setItem(OPERADOR_KEY, nome.trim()) } catch { /* ok */ } }
export const manter = (number: string, motivo: string, por = '', today = new Date()) => save([...loadMantidos().filter((m) => m.number !== number), { number, motivo: motivo.trim(), ...(por.trim() ? { por: por.trim() } : {}), em: `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}` }])
export const desfazerManter = (number: string) => save(loadMantidos().filter((m) => m.number !== number))

/** Ao abrir: o banco do dono vale quando tem lista; senão sobe a do navegador. Devolve true se a lista local mudou. */
export async function syncMantidos(): Promise<boolean> {
  if (isDemo()) return false
  try {
    const { readOwnerDoc } = await import('./acesso')
    const doc = await readOwnerDoc(MANTIDOS_DOC), remote = doc?.[REGIONAL.sigla], local = loadMantidos()
    if (valid(remote) && JSON.stringify(remote) !== JSON.stringify(local)) { localStorage.setItem(key(), JSON.stringify(remote)); emit(); return true }
    if (!valid(remote) && local.length) save(local)
  } catch { /* sem banco */ }
  return false
}

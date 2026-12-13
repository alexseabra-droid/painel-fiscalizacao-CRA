import { isDemo } from './demo'
/** Guarda as planilhas carregadas neste navegador (IndexedDB) para não precisar carregá-las de novo ao atualizar a página. */
const DB_NAME = 'fiscflux', STORE = 'bases', KEY = 'files'
export type SavedBases = { savedAt: string; files: File[] }

function open(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null)
      const req = indexedDB.open(DB_NAME, 1)
      req.onupgradeneeded = () => req.result.createObjectStore(STORE)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
      req.onblocked = () => resolve(null)
    } catch { resolve(null) }
  })
}
const run = <T,>(db: IDBDatabase, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => new Promise<T | undefined>((resolve) => {
  try { const tx = db.transaction(STORE, mode); const req = f(tx.objectStore(STORE)); tx.oncomplete = () => resolve(req.result); tx.onerror = () => resolve(undefined); tx.onabort = () => resolve(undefined) } catch { resolve(undefined) }
})

type StoredFile = { name: string; type: string; lastModified: number; data: ArrayBuffer }
/** Pede ao navegador para não apagar estes dados quando faltar espaço (sem isso o armazenamento é "provisório"). */
export async function askPersistence(): Promise<boolean> {
  try { return !!(navigator.storage?.persisted && ((await navigator.storage.persisted()) || (await navigator.storage.persist?.()))) } catch { return false }
}
/** Guarda o conteúdo das planilhas (bytes, não o objeto File: alguns navegadores, como o Safari, perdem File guardado). */
export async function saveBases(files: File[]): Promise<boolean> {
  if (isDemo()) return false
  void askPersistence()
  let stored: StoredFile[]
  try { stored = await Promise.all(files.map(async (f) => ({ name: f.name, type: f.type, lastModified: f.lastModified, data: await f.arrayBuffer() }))) } catch { return false }
  const db = await open(); if (!db) return false
  const ok = await run(db, 'readwrite', (s) => s.put({ savedAt: new Date().toISOString(), stored }, KEY))
  db.close(); return ok !== undefined
}
export async function loadBases(): Promise<SavedBases> {
  const db = await open(); if (!db) return { savedAt: '', files: [] }
  const value = (await run(db, 'readonly', (s) => s.get(KEY))) as (Partial<SavedBases> & { savedAt?: string; stored?: StoredFile[] }) | undefined
  db.close()
  if (!value) return { savedAt: '', files: [] }
  if (Array.isArray(value.stored)) return { savedAt: value.savedAt || '', files: value.stored.map((x) => new File([x.data], x.name, { type: x.type, lastModified: x.lastModified })) }
  return Array.isArray(value.files) ? { savedAt: value.savedAt || '', files: value.files } : { savedAt: '', files: [] } // formato antigo
}
export async function clearBases(): Promise<void> {
  if (isDemo()) return // demonstração não apaga as bases reais guardadas
  const db = await open(); if (!db) return
  await run(db, 'readwrite', (s) => { s.delete(PARSED_KEY); return s.delete(KEY) }); db.close()
}

/** Guarda também as linhas JÁ LIDAS das planilhas: ao reabrir a página não é preciso ler o Excel de novo (era o que demorava).
 *  Aumente PARSE_CACHE_VERSION sempre que mudar a leitura das planilhas (processData.parseFile / loadFiles). */
const PARSED_KEY = 'parsed', PARSE_CACHE_VERSION = 1
type ParsedCache = { sig: string; names: string[]; parsed: unknown; errors: string[] }
const sigOf = (files: File[]) => PARSE_CACHE_VERSION + '|' + files.map((f) => `${f.name}:${f.size}:${f.lastModified}`).sort().join('|')
export async function saveParsedCache(files: File[], outcome: { files: File[]; parsed: unknown; errors: string[] }): Promise<void> {
  if (isDemo()) return
  try {
    const db = await open(); if (!db) return
    const value: ParsedCache = { sig: sigOf(files), names: outcome.files.map((f) => f.name), parsed: outcome.parsed, errors: outcome.errors }
    await run(db, 'readwrite', (st) => st.put(value, PARSED_KEY)); db.close()
  } catch { /* sem cache: a próxima abertura lê as planilhas */ }
}
export async function loadParsedCache<T>(files: File[]): Promise<{ files: File[]; parsed: T; errors: string[] } | null> {
  try {
    const db = await open(); if (!db) return null
    const v = (await run(db, 'readonly', (st) => st.get(PARSED_KEY))) as ParsedCache | undefined; db.close()
    if (!v || v.sig !== sigOf(files)) return null
    return { files: files.filter((f) => v.names.includes(f.name)), parsed: v.parsed as T, errors: v.errors || [] }
  } catch { return null }
}

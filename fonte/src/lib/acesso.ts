/**
 * Lista de autorizados: o dono da página (criador) cadastra quem pode usar o painel e o nível de cada pessoa.
 * - completo: tudo, inclusive baixar relatórios e apresentações (aba Relatórios);
 * - consulta: só as abas de CONSULTA_TABS (Processos com exportação Excel).
 * Quem não está na lista vê "acesso não autorizado". O dono sempre tem acesso completo.
 *
 * Dois documentos no db da página:
 * - `cadastro/pessoas` (só o dono lê e grava): nome, CPF, e-mail, CRA, nível, conta Claude vinculada e código de acesso.
 * - `acesso/lista` (todos leem, só o dono grava): só o que a tela precisa para liberar, sem dado pessoal:
 *   { users: { <id da conta Claude>: nível }, codes: { <hash do código>: nível } }.
 * Vínculo: pela conta Claude (busca do Claude) ou, quando a busca não acha a pessoa (convidado de outro CRA),
 * pelo código de acesso que o dono envia e a pessoa digita uma vez (fica guardado no navegador dela).
 * Nenhum dado das bases vai para o db. É controle de tela: a proteção real é compartilhar a página só com quem deve abrir.
 */
import { META_RULES, REGIONAL } from './config'

/** 'regional': tudo do regional (abas, Meu regional), mas sem baixar arquivos (CRAs de fora do regional do dono). */
export type AccessLevel = 'completo' | 'consulta' | 'regional'
export type AccessList = Record<string, AccessLevel>
/** `bloqueado`: o dono suspendeu o acesso de todos (ninguém além dele entra, mesmo com conta ou código). */
export type PublicList = { users: AccessList; codes: AccessList; bloqueado?: boolean }
export type Person = { nome: string; cpf: string; email: string; cra: string; nivel: AccessLevel; conta?: string; codigo?: string; criadoEm: string }
export type Registry = Record<string, Person>
export type AccessState =
  | { status: 'loading' }
  | { status: 'owner' }
  | { status: 'granted'; level: AccessLevel; via?: 'conta' | 'codigo' }
  | { status: 'denied'; reason: 'not_listed' | 'signed_out' | 'unavailable' | 'blocked' }
  /** Fora do Claude (uso local do projeto): sem controle. */
  | { status: 'local' }

export type Profile = { id: string; name: string; email?: string | null; guest?: boolean }
type UserApi = {
  isOwner: () => Promise<boolean>
  id: () => Promise<string | null>
  me?: () => Promise<{ id: string | null; name: string; email: string | null }>
  profiles: (ids: string[]) => Promise<Record<string, { name?: string; email?: string | null; guest?: boolean }>>
  search: (q: string) => Promise<{ id: string; name?: string; email?: string | null; guest?: boolean }[]>
}
type Snap = { exists: boolean; data: () => Record<string, unknown> | undefined }
type DocRef = { set: (data: Record<string, unknown>) => Promise<void>; get: () => Promise<Snap> }
type Db = { doc: (path: string) => DocRef }

export const ACCESS_DOC = 'acesso/lista'
export const REGISTRY_DOC = 'cadastro/pessoas'
export const CONFIG_DOC = 'cadastro/config'
const CODE_KEY = 'fiscflux:codigo-acesso'
const TIMEOUT = 10000

export const CRAS = ['AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO'].map((uf) => `CRA-${uf}`)

function runtime(): { use: (name: string) => Promise<unknown> } | undefined {
  if (typeof window === 'undefined') return undefined
  const c = (window as unknown as { claude?: { use?: (name: string) => Promise<unknown> } }).claude
  return c?.use ? (c as { use: (name: string) => Promise<unknown> }) : undefined
}
const withTimeout = <T,>(p: Promise<T>): Promise<T | 'timeout'> =>
  Promise.race([p, new Promise<'timeout'>((r) => setTimeout(() => r('timeout'), TIMEOUT))])

async function useUser(): Promise<UserApi | null> {
  const rt = runtime(); if (!rt) return null
  try { return ((await rt.use('user')) as UserApi | null) ?? null } catch { return null }
}
async function useDb(): Promise<Db | null> {
  const rt = runtime(); if (!rt) return null
  try { return ((await rt.use('db')) as Db | null) ?? null } catch { return null }
}

/** Documento só do dono (regra `cadastro`: só o dono lê e grava). Para os demais (ou fora do Claude) devolve null / false. */
export async function readOwnerDoc(path: string): Promise<Record<string, unknown> | null> {
  const db = await useDb(); if (!db) return null
  try { const r = await withTimeout(db.doc(path).get()); return r !== 'timeout' && r.exists ? r.data() ?? null : null } catch { return null }
}
export async function writeOwnerDoc(path: string, data: Record<string, unknown>): Promise<boolean> {
  const db = await useDb(); if (!db) return false
  try { return (await withTimeout(db.doc(path).set(data))) !== 'timeout' } catch { return false }
}

/* ---- Validação do cadastro ---- */
export const onlyDigits = (s: string) => s.replace(/\D/g, '')
export function validCpf(value: string): boolean {
  const d = onlyDigits(value)
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false
  const check = (n: number) => { let sum = 0; for (let i = 0; i < n; i++) sum += Number(d[i]) * (n + 1 - i); const r = (sum * 10) % 11; return r === 10 ? 0 : r }
  return check(9) === Number(d[9]) && check(10) === Number(d[10])
}
export const formatCpf = (value: string) => { const d = onlyDigits(value).slice(0, 11); return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : d }
export const validEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim())
export function personErrors(p: Pick<Person, 'nome' | 'cpf' | 'email' | 'cra'>, registry: Registry = {}, editingKey?: string): string[] {
  const errors: string[] = []
  if (p.nome.trim().length < 3) errors.push('Informe o nome completo.')
  if (!validCpf(p.cpf)) errors.push('CPF inválido.')
  else if (Object.entries(registry).some(([k, o]) => k !== editingKey && onlyDigits(o.cpf) === onlyDigits(p.cpf))) errors.push('Já existe uma pessoa com este CPF.')
  if (!validEmail(p.email)) errors.push('E-mail inválido.')
  if (!CRAS.includes(p.cra)) errors.push('Escolha o CRA.')
  return errors
}

/* ---- Código de acesso ---- */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function newCode(): string {
  const bytes = new Uint8Array(10); crypto.getRandomValues(bytes)
  const s = [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join('')
  return `${s.slice(0, 5)}-${s.slice(5)}`
}
export const normalizeCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')
/** Hash lento (PBKDF2) para a lista pública não revelar o código. */
export async function hashCode(code: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(normalizeCode(code)), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('painel-fiscalizacao-cra'), iterations: 60000 }, key, 256)
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
const storedCode = () => { try { return window.localStorage.getItem(CODE_KEY) || '' } catch { return '' } }
const storeCode = (code: string) => { try { if (code) window.localStorage.setItem(CODE_KEY, code); else window.localStorage.removeItem(CODE_KEY) } catch { /* sem armazenamento */ } }

/** Código vindo no link pessoal (#codigo=XXXX ou ?codigo=XXXX). Apaga do endereço para não ficar à vista. */
export function codeFromUrl(): string {
  if (typeof window === 'undefined') return ''
  try {
    const m = /(?:^#|[?&#])codigo=([A-Za-z0-9-]{8,20})/.exec(`${window.location.hash}${window.location.search}`)
    if (!m) return ''
    try { window.history.replaceState(null, '', `${window.location.pathname}${window.location.search.replace(/[?&]codigo=[^&]*/, '')}#completo`) } catch { /* endereço fica como está */ }
    return normalizeCode(m[1])
  } catch { return '' }
}

/* ---- Leitura ---- */
function levelMap(v: unknown): AccessList {
  const out: AccessList = {}
  if (v && typeof v === 'object') for (const [k, level] of Object.entries(v as Record<string, unknown>)) {
    if (k && (level === 'completo' || level === 'consulta' || level === 'regional')) out[k] = level
  }
  return out
}
export function parseList(data: unknown): AccessList { return levelMap((data as { users?: unknown } | undefined)?.users) }
export function parsePublic(data: unknown): PublicList {
  const d = data as { users?: unknown; codes?: unknown; bloqueado?: unknown } | undefined
  return { users: levelMap(d?.users), codes: levelMap(d?.codes), bloqueado: d?.bloqueado === true }
}
export function parseRegistry(data: unknown): Registry {
  const raw = (data as { pessoas?: unknown } | undefined)?.pessoas
  const out: Registry = {}
  if (raw && typeof raw === 'object') for (const [k, v] of Object.entries(raw as Record<string, Partial<Person>>)) {
    if (!v || typeof v !== 'object' || typeof v.nome !== 'string') continue
    out[k] = { nome: v.nome, cpf: String(v.cpf || ''), email: String(v.email || ''), cra: String(v.cra || ''), nivel: v.nivel === 'completo' ? 'completo' : 'consulta', conta: typeof v.conta === 'string' && v.conta ? v.conta : undefined, codigo: typeof v.codigo === 'string' && v.codigo ? v.codigo : undefined, criadoEm: String(v.criadoEm || '') }
  }
  return out
}

/** Estado inicial: fora do Claude já é 'local'; dentro, 'loading' até `resolveAccess`. */
export const initialAccess = (): AccessState => (runtime() || isHostedOutside() ? { status: 'loading' } : { status: 'local' })

/* ---- Versão GitHub (fora do Claude) ----
 * Hospedado num site (GitHub Pages etc.), o sistema lê a lista `acesso.json` da mesma pasta, gerada pelo dono no painel
 * "Acessos" (botão "Baixar acesso.json"): só hashes dos códigos e níveis, sem dado pessoal. Sem a lista, ninguém entra.
 * No computador (localhost ou arquivo aberto direto) continua livre, como sempre foi. */
export const STATIC_LIST_FILE = 'acesso.json'
export function isHostedOutside(): boolean {
  if (typeof window === 'undefined' || runtime()) return false
  const { protocol = '', hostname = '' } = window.location || {}
  return /^https?:$/.test(protocol) && !['localhost', '127.0.0.1', '', '[::1]'].includes(hostname)
}
export function staticListJson(pub: PublicList): string {
  // Bloqueado: a lista sai vazia, assim nem um código antigo guardado no navegador entra.
  return JSON.stringify({ sistema: 'Painel da Fiscalização CRA', geradoEm: new Date().toISOString(), ...(pub.bloqueado ? { bloqueado: true, codes: {} } : { codes: pub.codes }) }, null, 1)
}
async function readStatic(): Promise<PublicList | null> {
  try {
    const res = await fetch(`${STATIC_LIST_FILE}?t=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return null
    const pub = parsePublic(await res.json())
    return { users: {}, codes: pub.codes, bloqueado: pub.bloqueado }
  } catch { return null }
}
async function byCode(list: PublicList): Promise<AccessState | null> {
  const fromUrl = codeFromUrl()
  for (const code of [fromUrl, storedCode()]) {
    if (!code) continue
    const level = list.codes[await hashCode(code)]
    if (level) { if (code === fromUrl) storeCode(code); return { status: 'granted', level, via: 'codigo' } }
  }
  return null
}

async function readPublic(): Promise<PublicList | null> {
  const db = await useDb(); if (!db) return null
  const snap = await db.doc(ACCESS_DOC).get()
  return parsePublic(snap.exists ? snap.data() : undefined)
}

/** Decide o acesso de quem abre a página. Na dúvida (sem resposta, erro), bloqueia. */
export async function resolveAccess(): Promise<AccessState> {
  if (!runtime()) {
    if (!isHostedOutside()) return { status: 'local' }
    const list = await readStatic()
    if (!list) return { status: 'denied', reason: 'unavailable' }
    if (list.bloqueado) return { status: 'denied', reason: 'blocked' }
    return (await byCode(list)) ?? { status: 'denied', reason: 'not_listed' }
  }
  const result = await withTimeout((async (): Promise<AccessState> => {
    const user = await useUser()
    if (user && await user.isOwner().catch(() => false)) return { status: 'owner' }
    const id = user ? await user.id().catch(() => null) : null
    const list = await readPublic()
    if (!list) return { status: 'denied', reason: user ? 'unavailable' : 'signed_out' }
    if (list.bloqueado) return { status: 'denied', reason: 'blocked' }
    if (id && list.users[id]) return { status: 'granted', level: list.users[id], via: 'conta' }
    const viaCode = await byCode(list)
    if (viaCode) return viaCode
    return { status: 'denied', reason: user && id ? 'not_listed' : user ? 'not_listed' : 'signed_out' }
  })().catch((): AccessState => ({ status: 'denied', reason: 'unavailable' })))
  return result === 'timeout' ? { status: 'denied', reason: 'unavailable' } : result
}

/** Tela "acesso não autorizado": a pessoa digita o código recebido. Guarda no navegador se valer. */
export async function tryCode(code: string): Promise<AccessState | null> {
  if (normalizeCode(code).length < 8) return null
  const list = runtime() ? await readPublic().catch(() => null) : await readStatic()
  if (!list || list.bloqueado) return null
  const level = list.codes[await hashCode(code)]
  if (!level) return null
  storeCode(normalizeCode(code))
  return { status: 'granted', level, via: 'codigo' }
}
export const forgetCode = () => storeCode('')

/** Vê todas as abas (relatórios, Meu regional). */
export const canDownload = (s: AccessState) => s.status === 'owner' || s.status === 'local' || (s.status === 'granted' && (s.level === 'completo' || s.level === 'regional'))
/** Pode baixar arquivos (Excel, apresentações, relatórios). O nível 'regional' (outros CRAs) não pode. */
export const canExport = (s: AccessState) => s.status === 'owner' || s.status === 'local' || (s.status === 'granted' && s.level === 'completo')
/** Abas do nível "Só consulta" (pedido do Alexandre): Bases, Metas dos Fiscais, Finalizados por mês,
 * Motivos e fases (com link para Processos), Processos (com exportação Excel da tabela filtrada) e Multas pagas (sem downloads).
 * Visão geral e Metas do setor saíram em 11/12/2026 (pedido do Alexandre); Multas pagas também saiu em 11/12/2026. */
export const CONSULTA_TABS = ['bases', 'fiscais', 'mensal', 'motivos', 'processos', 'panorama'] as const
/** Abas só do dono (Diário de bordo, 12/12/2026): nem o acesso completo de outras pessoas as abre. */
export const OWNER_TABS = ['diario'] as const
export const tabAllowed = (s: AccessState, tab: string) => ((OWNER_TABS as readonly string[]).includes(tab) ? s.status === 'owner' || s.status === 'local' : canDownload(s) || (CONSULTA_TABS as readonly string[]).includes(tab))
export const canView = (s: AccessState) => s.status === 'owner' || s.status === 'local' || s.status === 'granted'

/* ---- Administração (só o dono) ---- */
export async function loadAdmin(): Promise<{ registry: Registry; legacy: AccessList; blocked: boolean }> {
  const db = await useDb(); if (!db) throw new Error('unavailable')
  const [reg, pub] = await Promise.all([db.doc(REGISTRY_DOC).get(), db.doc(ACCESS_DOC).get()])
  const registry = parseRegistry(reg.exists ? reg.data() : undefined)
  const linked = new Set(Object.values(registry).map((p) => p.conta).filter(Boolean))
  // Autorizados pela versão anterior (só conta, sem cadastro): continuam valendo até serem cadastrados ou removidos.
  const parsed = parsePublic(pub.exists ? pub.data() : undefined)
  const legacy = Object.fromEntries(Object.entries(parsed.users).filter(([id]) => !linked.has(id)))
  return { registry, legacy, blocked: Boolean(parsed.bloqueado) }
}
/** Nível que vale para a pessoa (pedido de 11/12/2026): quem é de OUTRO CRA tem acesso completo, sem limite de abas — usa só as
 *  bases do próprio regional, no navegador dela. O nível escolhido (consulta/completo) vale para o pessoal do regional do dono. */
export const effectiveLevel = (p: Pick<Person, 'cra' | 'nivel'>): AccessLevel => (p.cra && p.cra !== REGIONAL.sigla ? 'regional' : p.nivel)
/** Lista pública derivada do cadastro: só ids e hashes, sem dado pessoal. */
export async function publicFrom(registry: Registry, legacy: AccessList, blocked = false): Promise<PublicList> {
  const users: AccessList = { ...legacy }; const codes: AccessList = {}
  for (const p of Object.values(registry)) {
    if (p.conta) users[p.conta] = effectiveLevel(p)
    if (p.codigo) codes[await hashCode(p.codigo)] = effectiveLevel(p)
  }
  return blocked ? { users, codes, bloqueado: true } : { users, codes }
}
export async function saveAdmin(registry: Registry, legacy: AccessList, blocked = false): Promise<void> {
  const db = await useDb(); if (!db) throw new Error('unavailable')
  await db.doc(REGISTRY_DOC).set({ pessoas: registry })
  await db.doc(ACCESS_DOC).set(await publicFrom(registry, legacy, blocked))
}
export async function searchPeople(q: string): Promise<Profile[]> {
  const user = await useUser(); if (!user?.search) return []
  try { return (await user.search(q)).map((h) => ({ id: h.id, name: h.name || '', email: h.email ?? null, guest: h.guest })) } catch { return [] }
}
export async function namesOf(ids: string[]): Promise<Record<string, Profile>> {
  const user = await useUser(); const out: Record<string, Profile> = {}
  if (!user?.profiles || !ids.length) return out
  try { const ps = await user.profiles(ids); for (const id of ids) out[id] = { id, name: ps[id]?.name || '', email: ps[id]?.email ?? null, guest: ps[id]?.guest } } catch { /* sem nomes */ }
  return out
}
export async function myId(): Promise<string | null> {
  const user = await useUser(); if (!user) return null
  try { return await user.id() } catch { return null }
}
/** Nome de quem está na tela "acesso não autorizado" (para a pessoa informar ao responsável). */
export async function myName(): Promise<string> {
  const user = await useUser(); if (!user?.me) return ''
  try { return (await user.me()).name || '' } catch { return '' }
}

/** Endereço do sistema no GitHub (opcional): quando preenchido, os convites usam esse endereço. Só o dono lê e grava. */
export async function loadGithubUrl(): Promise<string> {
  const db = await useDb(); if (!db) return ''
  try { const snap = await db.doc(CONFIG_DOC).get(); const v = snap.exists ? (snap.data() as { githubUrl?: unknown } | undefined)?.githubUrl : ''; return typeof v === 'string' && v.startsWith('https://') ? v : '' } catch { return '' }
}
export async function saveGithubUrl(url: string): Promise<void> {
  const db = await useDb(); if (!db) throw new Error('unavailable')
  await db.doc(CONFIG_DOC).set({ githubUrl: url })
}
/** Sincronização automática do acesso.json no GitHub: token só do dono, restrito a um repositório (doc cadastro/github, leitura e escrita só do dono). */
export const GITHUB_DOC = 'cadastro/github'
export type GithubSync = { repo: string; token: string }
export const normalizeRepo = (v: string) => v.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/\/+$/, '')
export async function loadGithubSync(): Promise<GithubSync> {
  const db = await useDb(); if (!db) return { repo: '', token: '' }
  try { const snap = await db.doc(GITHUB_DOC).get(); const d = (snap.exists ? snap.data() : {}) as { repo?: unknown; token?: unknown } | undefined; return { repo: typeof d?.repo === 'string' ? d.repo : '', token: typeof d?.token === 'string' ? d.token : '' } } catch { return { repo: '', token: '' } }
}
export async function saveGithubSync(g: GithubSync): Promise<void> {
  const db = await useDb(); if (!db) throw new Error('unavailable')
  await db.doc(GITHUB_DOC).set({ repo: normalizeRepo(g.repo), token: g.token.trim() })
}
const toBase64 = (text: string) => { const bytes = new TextEncoder().encode(text); let bin = ''; bytes.forEach((b) => { bin += String.fromCharCode(b) }); return btoa(bin) }
/** Grava o acesso.json no repositório (só se mudou). Devolve mensagem curta; nunca lança. */
export async function pushStaticList(pub: PublicList, g: GithubSync, doFetch: typeof fetch = (...a) => fetch(...a)): Promise<{ ok: boolean; changed: boolean; message: string }> {
  const repo = normalizeRepo(g.repo)
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !g.token.trim()) return { ok: false, changed: false, message: 'Informe o repositório (dono/nome) e o token.' }
  const url = `https://api.github.com/repos/${repo}/contents/${STATIC_LIST_FILE}`
  const headers = { Authorization: `Bearer ${g.token.trim()}`, Accept: 'application/vnd.github+json' }
  try {
    let sha: string | undefined
    const cur = await doFetch(url, { headers, cache: 'no-store' })
    if (cur.status === 401 || cur.status === 403) return { ok: false, changed: false, message: 'O GitHub recusou o token (sem permissão ou vencido).' }
    if (cur.ok) {
      const j = (await cur.json()) as { sha?: string; content?: string }
      sha = j.sha
      try {
        const old = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob((j.content || '').replace(/\s/g, '')), (c) => c.charCodeAt(0)))) as { codes?: AccessList; bloqueado?: boolean }
        if (JSON.stringify(old.codes || {}) === JSON.stringify(pub.bloqueado ? {} : pub.codes) && Boolean(old.bloqueado) === Boolean(pub.bloqueado)) return { ok: true, changed: false, message: 'O GitHub já estava atualizado.' }
      } catch { /* conteúdo ilegível: grava de novo */ }
    } else if (cur.status !== 404) return { ok: false, changed: false, message: `O GitHub respondeu ${cur.status}.` }
    const put = await doFetch(url, { method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'Atualiza acesso.json (painel)', content: toBase64(staticListJson(pub)), ...(sha ? { sha } : {}) }) })
    if (!put.ok) return { ok: false, changed: false, message: put.status === 401 || put.status === 403 || put.status === 404 ? 'O token não tem permissão de escrita neste repositório.' : `O GitHub respondeu ${put.status}.` }
    return { ok: true, changed: true, message: 'acesso.json atualizado no GitHub (o site leva cerca de 1 minuto para refletir).' }
  } catch { return { ok: false, changed: false, message: 'Não consegui falar com o GitHub a partir desta página. Use "Baixar acesso.json".' } }
}
export function normalizeSiteUrl(v: string): string {
  const t = v.trim()
  if (!t) return ''
  if (!/^https:\/\/[^\s]+$/i.test(t)) return ''
  return t.split('#')[0].replace(/index\.html$/i, '').replace(/\/?$/, '/')
}
/** Aba inicial depois de processar: Visão geral; no nível "Só consulta" (sem Visão geral), Metas dos Fiscais ou Processos. */
export const landingTab = (s: AccessState): 'geral' | 'fiscais' | 'processos' => (tabAllowed(s, 'geral') ? 'geral' : META_RULES ? 'fiscais' : 'processos')

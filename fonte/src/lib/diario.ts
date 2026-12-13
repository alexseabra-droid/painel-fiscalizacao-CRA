/**
 * Diário de bordo (pedido de 12/12/2026): registro, só para o dono, de problemas operacionais que impactam as metas.
 * Guardado no documento `cadastro/diario` (regra do banco: só o dono lê e grava) e, por segurança, no navegador (localStorage).
 * Nunca entra em relatórios, PPTX, apresentações, Consolidada nem no resumo do celular.
 */
import { REGIONAL, META_RULES } from './config'
import { demoDiario, isDemo } from './demo'

export type Gravidade = 'baixa' | 'media' | 'alta'
export type DiarioEntry = {
  id: string
  /** Data da ocorrência (AAAA-MM-DD). */
  date: string
  text: string
  categoria: string
  /** Metas afetadas (ex.: "Meta 1", "Meta de 70%", "Geral"). */
  metas: string[]
  gravidade: Gravidade
  status: 'aberto' | 'resolvido'
  resolvidoEm?: string
  solucao?: string
  via: 'digitado' | 'voz'
  criadoEm: string
  atualizadoEm: string
  /** Apagado (fica marcado para a exclusão valer também no outro aparelho). */
  removido?: boolean
}

export const DIARIO_DOC = 'cadastro/diario'
export const CATEGORIAS = ['Sistema (SISCAF / SisDoc)', 'Equipe / pessoal', 'Jurídico / CFA', 'Dados / base de processos', 'Prazos / correspondência (AR)', 'Outro']
export const GRAVIDADE_LABEL: Record<Gravidade, string> = { baixa: 'Baixa', media: 'Média', alta: 'Alta' }
export const metaOptions = (): string[] => (META_RULES ? [...Array.from({ length: 9 }, (_, i) => `Meta ${i + 1}`), 'Meta de 70%', 'Geral'] : ['Geral'])

const key = () => `fiscflux:diario:${REGIONAL.sigla}`
const valid = (v: unknown): v is DiarioEntry[] => Array.isArray(v) && v.every((e) => e && typeof e.id === 'string' && typeof e.text === 'string' && typeof e.date === 'string')

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
export const todayISO = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Junta duas listas pelo id; vale a versão mais recente (atualizadoEm). */
export function mergeEntries(a: DiarioEntry[], b: DiarioEntry[]): DiarioEntry[] {
  const m = new Map<string, DiarioEntry>()
  for (const e of [...a, ...b]) { const cur = m.get(e.id); if (!cur || e.atualizadoEm > cur.atualizadoEm) m.set(e.id, e) }
  return [...m.values()]
}

export function loadLocal(): DiarioEntry[] {
  if (isDemo()) return demoDiario()
  try { const v = JSON.parse(localStorage.getItem(key()) || '[]'); return valid(v) ? v : [] } catch { return [] }
}
function saveLocal(list: DiarioEntry[]) { try { localStorage.setItem(key(), JSON.stringify(list)) } catch { /* sem espaço */ } }

/** Grava (navegador + banco do dono) já juntando com o que está no banco, para não apagar o que foi lançado em outro aparelho. Devolve a lista final. */
export async function persistDiario(list: DiarioEntry[]): Promise<{ entries: DiarioEntry[]; remote: boolean }> {
  if (isDemo()) return { entries: list, remote: false }
  let merged = list, remote = false
  try {
    const { readOwnerDoc, writeOwnerDoc } = await import('./acesso')
    const doc = await readOwnerDoc(DIARIO_DOC), cur = doc?.[REGIONAL.sigla]
    if (valid(cur)) merged = mergeEntries(cur, list)
    remote = await writeOwnerDoc(DIARIO_DOC, { ...(doc || {}), [REGIONAL.sigla]: merged })
  } catch { /* sem banco: só navegador */ }
  saveLocal(merged)
  return { entries: merged, remote }
}

/** Ao abrir: traz o que está no banco e junta com o do navegador. */
export async function syncDiario(): Promise<{ entries: DiarioEntry[]; remote: boolean }> {
  return persistDiario(loadLocal())
}

export const visible = (list: DiarioEntry[]) => list.filter((e) => !e.removido).sort((a, b) => b.date.localeCompare(a.date) || b.criadoEm.localeCompare(a.criadoEm))

export type DiarioFilter = { status: 'todos' | 'aberto' | 'resolvido'; meta: string; categoria: string; q: string }
export function filterEntries(list: DiarioEntry[], f: DiarioFilter): DiarioEntry[] {
  const q = f.q.trim().toLocaleLowerCase('pt-BR')
  return visible(list).filter((e) => (f.status === 'todos' || e.status === f.status) && (!f.meta || e.metas.includes(f.meta)) && (!f.categoria || e.categoria === f.categoria)
    && (!q || `${e.text} ${e.solucao || ''} ${e.categoria} ${e.metas.join(' ')}`.toLocaleLowerCase('pt-BR').includes(q)))
}

/** Quantos registros abertos afetam cada meta (mais afetadas primeiro). */
export function openByMeta(list: DiarioEntry[]): { meta: string; total: number; altas: number }[] {
  const m = new Map<string, { meta: string; total: number; altas: number }>()
  for (const e of visible(list).filter((x) => x.status === 'aberto')) for (const meta of e.metas.length ? e.metas : ['Sem meta indicada']) {
    const r = m.get(meta) || { meta, total: 0, altas: 0 }; r.total++; if (e.gravidade === 'alta') r.altas++; m.set(meta, r) }
  return [...m.values()].sort((a, b) => b.altas - a.altas || b.total - a.total)
}

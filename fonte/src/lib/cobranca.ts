/**
 * Multas encaminhadas para cobrança (CI ao Financeiro), informadas pela coordenação (pedido de 10/12/2026).
 * Não vêm das bases: a lista é colada na aba Multas pagas e fica só neste navegador, separada por regional.
 */
import { REGIONAL } from './config'
import { demoFinance, isDemo } from './demo'

export type Cobranca = { text: string; date: string; value: number }
const key = () => `fiscflux:cobranca:${REGIONAL.sigla}`

const money = (t: string) => Number(t.replace(/\./g, '').replace(',', '.'))

/** Lê uma linha como "CI Nº. 4 - Janeiro 2026 - enviado em 29/01/2026 - R$ 209.842,77"; valor entre parênteses ou com "-" na frente = retirada (negativo). */
export function parseLine(line: string): Cobranca | null {
  const t = line.replace(/\s+/g, ' ').trim()
  if (!t) return null
  const dates = [...t.matchAll(/(\d{1,2})\/(\d{1,2})\/(\d{4})/g)]
  const vals = [...t.matchAll(/(\(\s*)?(-)?(?:R\$\s*)*(\d{1,3}(?:\.\d{3})*,\d{2})\s*\)?/g)]
  if (!dates.length || !vals.length) return null
  const d = dates[dates.length - 1], v = vals[vals.length - 1]
  const value = money(v[3]) * (v[1] || v[2] ? -1 : 1)
  const text = t.slice(0, v.index).replace(/[\s\-–]+$/, '').trim()
  return { text, date: `${d[3]}-${d[2].padStart(2, '0')}-${d[1].padStart(2, '0')}`, value }
}

export function parseList(text: string): { items: Cobranca[]; ignored: string[] } {
  const items: Cobranca[] = [], ignored: string[] = []
  for (const line of text.split(/\r?\n/)) { if (!line.trim()) continue; const c = parseLine(line); if (c) items.push(c); else ignored.push(line.trim()) }
  items.sort((a, b) => a.date.localeCompare(b.date))
  return { items, ignored }
}

export function loadCobranca(): Cobranca[] {
  if (isDemo()) return demoFinance().cobranca
  try { const v = JSON.parse(localStorage.getItem(key()) || '[]'); return Array.isArray(v) ? v : [] } catch { return [] }
}
export function saveCobranca(items: Cobranca[]): boolean {
  if (isDemo()) return false
  void pushCobranca(items)
  try { if (items.length) localStorage.setItem(key(), JSON.stringify(items)); else localStorage.removeItem(key()); return true } catch { return false }
}

/** Cópia no banco do painel, documento só do dono (`cadastro/cobranca`, por sigla; pedido de 11/12/2026): a lista não some ao
 *  trocar de navegador, de computador ou de versão. Outros regionais/fora do Claude: fica só no navegador. */
export const COBRANCA_DOC = 'cadastro/cobranca'
const valid = (v: unknown): v is Cobranca[] => Array.isArray(v) && v.every((c) => c && typeof c.date === 'string' && typeof c.value === 'number')
async function pushCobranca(items: Cobranca[]) {
  try { const { readOwnerDoc, writeOwnerDoc } = await import('./acesso'); const cur = (await readOwnerDoc(COBRANCA_DOC)) || {}; await writeOwnerDoc(COBRANCA_DOC, { ...cur, [REGIONAL.sigla]: items }) } catch { /* sem banco */ }
}
/** Ao abrir: a lista do banco vale (é a última salva); se só o navegador tem, envia ao banco. Devolve true se mudou a lista local. */
export async function syncCobranca(): Promise<boolean> {
  if (isDemo()) return false
  try {
    const { readOwnerDoc } = await import('./acesso')
    const doc = await readOwnerDoc(COBRANCA_DOC), remote = doc?.[REGIONAL.sigla]
    const local = loadCobranca()
    if (valid(remote) && remote.length && JSON.stringify(remote) !== JSON.stringify(local)) {
      localStorage.setItem(key(), JSON.stringify(remote)); return true // o banco tem a última lista salva (cada "Salvar lista" grava lá)
    }
    if (!valid(remote) && local.length) void pushCobranca(local)
  } catch { /* sem banco */ }
  return false
}

/** Linhas que somam no valor mas não são uma CI (ajuste/complemento informado pela coordenação): ficam fora da contagem de CIs. */
const NOT_CI = /^\s*(complemento|ajuste|retirada|total)/i

/** Itens e total de um ano (data do envio); year = 0: todos. */
export function cobrancaYear(items: Cobranca[], year: number) {
  const list = items.filter((c) => !year || c.date.startsWith(`${year}-`))
  const sent = list.filter((c) => c.value > 0).reduce((s, c) => s + c.value, 0)
  const removed = list.filter((c) => c.value < 0).reduce((s, c) => s + c.value, 0)
  return { list, sent: Math.round(sent * 100) / 100, removed: Math.round(removed * 100) / 100, total: Math.round((sent + removed) * 100) / 100, count: list.filter((c) => c.value > 0 && !NOT_CI.test(c.text)).length }
}
/** Últimos N anos até `upTo` (pedido de 12/12/2026, lâmina "últimos 3 anos"): total de cada ano; `informed` = há lançamento na lista. */
export function cobrancaLastYears(items: Cobranca[], upTo: number, nYears = 3) {
  return Array.from({ length: nYears }, (_, i) => upTo - nYears + 1 + i).map((year) => { const y = cobrancaYear(items, year); return { year, total: y.total, count: y.count, informed: y.list.length > 0 } })
}
export type CobrancaAno = ReturnType<typeof cobrancaLastYears>[number]
export const fmtDate = (iso: string) => iso.split('-').reverse().join('/')

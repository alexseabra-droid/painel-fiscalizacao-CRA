import { loadCobranca, type Cobranca } from './cobranca'
import { isDemo } from './demo'
import { computeOverview, portfolioPeriod, portfolioRows, type OverviewData, type PortfolioRow } from './overview'
import { loadReceipts, type Payment } from './recebimentos'
import { loadRegistros, type Registro } from './registroPJ'
import type { ProcessingResult, RawRow } from './processData'

/** Resumo do celular (pedido de 10/12/2026): só os resumos da Visão geral — "Principais resultados" e a Carteira por fiscal.
 *  Só totais e o primeiro nome dos fiscais; sem número de processo nem nome de fiscalizado. */
export type MobileSummary = {
  version: 2
  updatedAt: string
  files: string[]
  overview: OverviewData
  carteira: { period: string; asOf: string; rows: PortfolioRow[]; sum: Omit<PortfolioRow, 'fiscal'> }
}
export type SummaryBases = { rows: RawRow[]; extras: Record<string, string[]>; payments: Payment[]; registros: Registro[] | null; cobranca: Cobranca[] }

export function buildSummary(result: ProcessingResult, files: string[], bases: SummaryBases, now: Date = new Date()): MobileSummary {
  const { rows, sum } = portfolioRows(result)
  const period = portfolioPeriod(result)
  return {
    version: 2, updatedAt: now.toISOString(), files,
    overview: computeOverview(result, bases.rows, bases.extras, bases.payments, bases.registros, bases.cobranca, () => true),
    carteira: { period: period.label, asOf: period.asOf, rows: rows.map((r) => ({ ...r, fiscal: r.fiscal.split(' ')[0] })), sum }
  }
}

/** Monta o resumo com as bases guardadas neste navegador (recebimentos, PJ registradas e cobrança). */
export async function buildSummaryNow(result: ProcessingResult, files: string[], rows: RawRow[], extras: Record<string, string[]>): Promise<MobileSummary> {
  const [receipts, registros] = await Promise.all([loadReceipts(), loadRegistros()])
  return buildSummary(result, files, { rows, extras, payments: receipts?.payments || [], registros: registros?.registros || null, cobranca: loadCobranca() })
}

type Snap = { exists: boolean; data: () => Record<string, unknown> | undefined; metadata?: { fromCache?: boolean } }
type DocRef = { set: (data: Record<string, unknown>) => Promise<void>; get: () => Promise<Snap>; onSnapshot: (next: (snap: Snap) => void, error?: (e: unknown) => void) => () => void }
type Db = { doc: (path: string) => DocRef }
const SUMMARY_DOC = 'resumo/ultimo'

async function openDb(): Promise<Db | null> {
  const api = typeof window === 'undefined' ? undefined : (window as unknown as { claude?: { use?: (name: string) => Promise<unknown> } }).claude
  if (!api?.use) return null
  try { return ((await api.use('db')) as Db | null) ?? null } catch { return null }
}

/** Grava o resumo no armazenamento compartilhado da página. Devolve null se deu certo, ou a mensagem do problema. */
export async function publishSummary(summary: MobileSummary): Promise<string | null> {
  if (isDemo()) return 'Modo demonstração: o resumo do celular não é publicado.'
  const db = await openDb()
  if (!db) return 'O armazenamento compartilhado não está disponível nesta página (entre na sua conta Claude).'
  try { await db.doc(SUMMARY_DOC).set(summary as unknown as Record<string, unknown>); return null } catch (error) {
    const code = (error as { code?: string })?.code
    return code === 'not_granted' ? 'Sem permissão para gravar: só o dono ou editores da página podem publicar o resumo.' : `Não foi possível publicar o resumo (${code || 'erro'}).`
  }
}

export type SummaryState = { loading: boolean; summary: MobileSummary | null; unavailable: boolean; stale: boolean }

/**
 * Acompanha o resumo ao vivo: cada publicação feita no computador chega sozinha ao celular (sem tocar em nada).
 * Assina uma única vez e devolve a função que encerra a assinatura.
 */
export function subscribeSummary(onState: (state: SummaryState) => void): () => void {
  let closed = false
  let unsubscribe: () => void = () => {}
  let last: MobileSummary | null = null
  const emit = (state: Partial<SummaryState>) => { if (!closed) onState({ loading: false, summary: last, unavailable: false, stale: false, ...state }) }
  emit({ loading: true })
  // Sem resposta em 10 s: avisa que pode estar desatualizado, sem desistir da assinatura.
  const timer = setTimeout(() => emit({ unavailable: !last, stale: true }), 10000)
  void openDb().then((db) => {
    if (closed) return
    if (!db) { clearTimeout(timer); emit({ unavailable: true }); return }
    unsubscribe = db.doc(SUMMARY_DOC).onSnapshot(
      (snap) => {
        last = snap.exists ? (snap.data() as unknown as MobileSummary) : null
        const fromCache = Boolean(snap.metadata?.fromCache)
        if (!fromCache) clearTimeout(timer)
        emit({ stale: fromCache })
      },
      () => { clearTimeout(timer); emit({ unavailable: true, stale: true }) }
    )
  })
  return () => { closed = true; clearTimeout(timer); unsubscribe() }
}

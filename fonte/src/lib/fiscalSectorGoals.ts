import { REGIONAL } from './config'
import type { SectorGoal } from './sectorGoals'
import type { ProcessingResult } from './processData'

/** Metas individuais dos fiscais (aba Metas dos Fiscais). Regra pedida pelo Alexandre em 11/12/2026 — sem a meta geral do setor,
 *  cada fiscal com meta proporcional:
 *  - metas 1, 2 e 3: meta do setor ÷ número de fiscais com meta (552/3, 150/3, 120/3 no CRA-BA);
 *  - meta 4: mínimo de 70% do realizado do fiscal nas metas 1 + 2 + 3; feitos = desses processos, os que chegaram a fase final;
 *  - meta 7: 80% dos processos que o fiscal abriu na meta 1 (realizado = autuações de PJ do fiscal);
 *  - meta 8: 80% dos processos que o fiscal abriu na meta 2 (realizado = autuações de RT do fiscal).
 *  Arredonda para cima (é mínimo). Projeto IA fora (não está nas tabelas das metas 1, 2, 3, 7 e 8). */
export type FiscalGoalCell = { done: number; target: number | null; pct: string; numbers?: string[] }
export type FiscalGoalCol = { id: number; label: string; rule: string; totalDone: number }
export type FiscalGoalMatrix = { cols: FiscalGoalCol[]; rows: { fiscal: string; cells: Record<number, FiscalGoalCell | undefined> }[]; fiscais: number; /** Fiscais com meta presentes na base (menos que `fiscais` = base parcial). */ naBase: number }

const LABEL: Record<number, string> = { 1: 'Meta 1 • Abrir Prospecta PJ', 2: 'Meta 2 • Abrir Falta de RT', 3: 'Meta 3 • Abrir Prospecta PF', 4: 'Meta 4 • Arquivar (70% das metas 1 a 3)', 7: 'Meta 7 • Multa de autuação PJ', 8: 'Meta 8 • Multa de autuação RT' }
const ORDER = [1, 2, 3, 4, 7, 8]
const pct = (a: number, b: number) => (b ? (a / b * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '0,0') + '%'
const clean = (s: string) => s.replace(/\s*\(Projeto IA.*\)$/, '').trim()
const num = (v: unknown) => (typeof v === 'number' ? v : Number(String(v).replace(/\./g, '').replace(',', '.')))
/** Mínimo: arredonda para cima, sem o erro de ponto flutuante (0,7 × 100 = 70,00000000000001). */
export const minimo = (x: number) => Math.ceil(Math.round(x * 1e6) / 1e6)

export function fiscalGoalMatrix(goals: SectorGoal[], result: Pick<ProcessingResult, 'processRecords'>): FiscalGoalMatrix {
  const byId = new Map(goals.map((g) => [g.id, g]))
  const opened = (id: number) => {
    const g = byId.get(id), out = new Map<string, { done: number; numbers: string[] }>()
    for (const r of g?.byFiscal?.rows || []) {
      const raw = String(r[0]); if (raw.startsWith('Total')) continue
      out.set(clean(raw), { done: num(r[1]), numbers: g?.fiscalNumbers?.[raw] || [] })
    }
    return out
  }
  const m = Object.fromEntries([1, 2, 3, 7, 8].map((id) => [id, opened(id)])) as Record<number, Map<string, { done: number; numbers: string[] }>>
  const fiscais = [...new Set([...m[1].keys(), ...m[2].keys(), ...m[3].keys()])].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  // Divide pelos fiscais do setor (REGIONAL.fiscaisMeta), não pelos que aparecem na base: base de um fiscal só não vira meta do setor.
  const n = REGIONAL.fiscaisMeta || fiscais.length
  const closed = new Set(result.processRecords.filter((p) => p.closed).map((p) => p.number))
  const share = (id: number) => (n ? minimo((byId.get(id)?.fullPlanned ?? byId.get(id)?.planned ?? 0) / n) : 0)
  const rows = fiscais.map((fiscal) => {
    const cells: Record<number, FiscalGoalCell | undefined> = {}
    const put = (id: number, done: number, target: number, numbers?: string[]) => { cells[id] = { done, target, pct: pct(done, target), numbers: numbers?.length ? numbers : undefined } }
    for (const id of [1, 2, 3]) { const x = m[id].get(fiscal); if (byId.has(id)) put(id, x?.done || 0, share(id), x?.numbers) }
    // Meta 4: base = realizado nas metas 1, 2 e 3 (mesma contagem de cada meta; Falta de Registro PJ com AI de RT conta nas duas).
    const base = [1, 2, 3].map((id) => m[id].get(fiscal)?.numbers || [])
    const realized = [1, 2, 3].reduce((a, id) => a + (m[id].get(fiscal)?.done || 0), 0)
    const fechados = base.flat().filter((x) => closed.has(x))
    if (byId.has(1)) put(4, fechados.length, minimo(realized * 0.7), [...new Set(fechados)])
    if (byId.has(7)) { const x = m[7].get(fiscal); put(7, x?.done || 0, minimo((m[1].get(fiscal)?.done || 0) * 0.8), x?.numbers) }
    if (byId.has(8)) { const x = m[8].get(fiscal); put(8, x?.done || 0, minimo((m[2].get(fiscal)?.done || 0) * 0.8), x?.numbers) }
    return { fiscal, cells }
  })
  const RULE: Record<number, string> = {
    1: `meta do setor ÷ ${n} fiscais`, 2: `meta do setor ÷ ${n} fiscais`, 3: `meta do setor ÷ ${n} fiscais`,
    4: '70% do realizado nas metas 1 + 2 + 3', 7: '80% dos abertos na meta 1', 8: '80% dos abertos na meta 2'
  }
  const cols = ORDER.filter((id) => rows.some((r) => r.cells[id])).map((id) => ({ id, label: LABEL[id], rule: RULE[id], totalDone: rows.reduce((a, r) => a + (r.cells[id]?.done || 0), 0) }))
  return { cols, rows, fiscais: n, naBase: fiscais.length }
}

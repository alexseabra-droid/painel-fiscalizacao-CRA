/** Datas das bases e avisos de defasagem (uma base velha demais distorce análises e cruzamentos). */
export const STALE_DAYS = 15
export type BaseDates = { andamentos: { name: string; last: Date | null; loadedAt: string }[]; receipts: { name: string; ref: Date | null }[]; registro: { name: string; ref: Date | null } | null }
const DAY = 86400000
const days = (a: Date, b: Date) => Math.floor((a.getTime() - b.getTime()) / DAY)
const fmt = (d: Date) => d.toLocaleDateString('pt-BR')
/** "dd/mm/aaaa" dentro de um texto (ex.: "gerado em 10/12/2026 09:16") vira Date. */
export function parseBR(s: string): Date | null {
  const m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(s || ''); if (!m) return null
  const d = new Date(+m[3], +m[2] - 1, +m[1]); return isNaN(d.getTime()) ? null : d
}
export type FreshWarning = { level: 'alerta' | 'info'; text: string }
export function freshnessWarnings(b: BaseDates, today = new Date()): FreshWarning[] {
  const out: FreshWarning[] = []
  const lasts = b.andamentos.map((x) => x.last).filter((x): x is Date => !!x)
  const newestAnd = lasts.length ? new Date(Math.max(...lasts.map((d) => d.getTime()))) : null
  for (const a of b.andamentos) if (a.last) {
    const age = days(today, a.last)
    if (age > STALE_DAYS) out.push({ level: 'alerta', text: `${a.name}: último andamento em ${fmt(a.last)} (${age} dias). Processos e andamentos posteriores não aparecem nos painéis, metas e cruzamentos.` })
    else if (newestAnd && days(newestAnd, a.last) > STALE_DAYS) out.push({ level: 'alerta', text: `${a.name}: termina em ${fmt(a.last)}, ${days(newestAnd, a.last)} dias antes da base mais recente (${fmt(newestAnd)}). Os períodos não batem.` })
  }
  for (const r of b.receipts) if (r.ref) {
    const age = days(today, r.ref)
    if (age > STALE_DAYS) out.push({ level: 'alerta', text: `Recebimentos (${r.name}) de ${fmt(r.ref)} (${age} dias): pagamentos recentes não entram em Multas pagas, Inadimplência e cobrança.` })
    else if (newestAnd && days(newestAnd, r.ref) > STALE_DAYS) out.push({ level: 'info', text: `Recebimentos (${r.name}) de ${fmt(r.ref)} estão ${days(newestAnd, r.ref)} dias atrás dos andamentos (${fmt(newestAnd)}): o cruzamento pode ficar incompleto.` })
  }
  if (b.registro?.ref) {
    const age = days(today, b.registro.ref)
    if (age > 45) out.push({ level: 'alerta', text: `Relação de PJ registradas de ${fmt(b.registro.ref)} (${age} dias): PJ registradas depois não são reconhecidas no cruzamento do Registro PJ.` })
  }
  if (!b.andamentos.length) return out
  return out
}

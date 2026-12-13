import { isArStatus, type RawRow } from './processData'

/** "Outras informações" (pedido de 10/12/2026): onde o processo está fora do setor, pelo último andamento que não é de AR.
 *  Jurídico = último andamento "PAF TRAMITADO AO JURÍDICO"; CFA = "EM GRAU DE RECURSO NO CFA", "APRESENTOU RECURSO AO CFA" ou "OFÍCIO REMESSA AO CFA". */
export type Local = 'juridico' | 'cfa'
export type ProcessoFora = { number: string; fiscal: string; inspected: string; local: Local; andamento: string; since: Date | null; days: number | null }
export type LocalResumo = { local: Local; label: string; total: number; medianDays: number | null; over180: number; oldest: Date | null; byFiscal: { fiscal: string; total: number }[]; list: ProcessoFora[] }

const up = (s: string) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
export function localDoAndamento(andamento: string): Local | null {
  const u = up(andamento)
  if (u.includes('TRAMITADO AO JURIDICO')) return 'juridico'
  if (u.includes('EM GRAU DE RECURSO NO CFA') || u.includes('APRESENTOU RECURSO AO CFA') || u.includes('OFICIO REMESSA AO CFA')) return 'cfa'
  return null
}

const day = 86400000
const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
export function computeOndeEsta(rows: RawRow[], today: Date): LocalResumo[] {
  const groups = new Map<string, RawRow[]>()
  for (const r of rows) { const l = groups.get(r.numeroProcesso) || []; l.push(r); groups.set(r.numeroProcesso, l) }
  const all: ProcessoFora[] = []
  for (const [number, list] of groups) {
    const sorted = [...list].sort((a, b) => (a.dataAndamento?.getTime() ?? Infinity) - (b.dataAndamento?.getTime() ?? Infinity) || a.sourceRow - b.sourceRow)
    const nonAr = sorted.filter((r) => !isArStatus(r.andamento))
    const last = nonAr[nonAr.length - 1]
    const local = last ? localDoAndamento(last.andamento) : null
    if (!local) continue
    const fiscal = sorted.find((r) => r.nomeFiscal && r.nomeFiscal !== 'Não informado')?.nomeFiscal || 'Não informado'
    const since = last.dataAndamento
    all.push({ number, fiscal, inspected: sorted.find((r) => r.nomeFiscalizado)?.nomeFiscalizado || '', local, andamento: last.andamento, since, days: since ? Math.max(0, Math.round((midnight(today) - midnight(since)) / day)) : null })
  }
  return (['juridico', 'cfa'] as Local[]).map((local) => {
    const list = all.filter((p) => p.local === local).sort((a, b) => (a.since?.getTime() ?? 0) - (b.since?.getTime() ?? 0))
    const days = list.map((p) => p.days).filter((d): d is number => d !== null).sort((a, b) => a - b)
    const medianDays = days.length ? (days.length % 2 ? days[(days.length - 1) / 2] : Math.round((days[days.length / 2 - 1] + days[days.length / 2]) / 2)) : null
    const counts = new Map<string, number>()
    for (const p of list) counts.set(p.fiscal, (counts.get(p.fiscal) || 0) + 1)
    return { local, label: local === 'juridico' ? 'Processos no Jurídico' : 'Processos no CFA', total: list.length, medianDays, over180: days.filter((d) => d > 180).length, oldest: list[0]?.since || null,
      byFiscal: [...counts].map(([fiscal, total]) => ({ fiscal, total })).sort((a, b) => b.total - a.total || a.fiscal.localeCompare(b.fiscal, 'pt-BR')), list }
  })
}

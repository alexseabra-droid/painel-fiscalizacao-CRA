import { normText } from './city'
import { MOTIVE_GROUPS, motiveGroup, type MotiveGroup } from './executiveReport'
import { AI_NUMBER_PREFIX, MULTA_PREFIX, classifyStage, isArStatus, mergeMotive, motiveFor, type RawRow } from './processData'

/**
 * Multas: todo processo com Auto de Infração (andamento "FISC - AI - ...") tem multa. A base traz só andamentos, nunca o valor. O que dá para saber vem dos andamentos:
 * "MULTA PAGA" (pagamento), "MULTA CANCELADA", "...DOBRO" (AI em dobro e ofício de multa em dobro) e "REGULARIZADO" (regularização do registro).
 * Valor da multa e data de pagamento em valor não existem na base: precisam ser solicitados na inclusão do relatório.
 */
export const GROUP_LABEL: Record<MotiveGroup, string> = { PJ: 'Registro PJ', RT: 'Resp. Técnica', PF: 'Registro PF', INAD: 'Inadimplência PJ', OUT: 'Outros' }
export const REQUEST_NOTE = 'Sem informação na base'

export type MultaRecord = {
  number: string
  fiscal: string
  group: MotiveGroup
  motive: string
  inspected: string
  /** CNPJ/CPF do fiscalizado, só dígitos (cruza com o relatório de recebimentos). */
  cnpj: string
  /** Datas dos autos de infração (cada AI gera multa). */
  ai: { date: Date | null; what: string }[]
  /** Nº do Auto de Infração, quando a planilha traz (Relação/Informações/planilha única). */
  aiNumber?: string
  /** Texto do motivo como está na base (ex.: "FALTA DE ADMINISTRADOR RESPONSÁVEL TÉCNICO"), sem a junção de variações usada nos quadros. */
  motiveRaw?: string
  /** Valor da multa informado pela base (coluna Multa do Prospecta). */
  multaTxt?: string
  paid: Date | null
  canceled: Date | null
  /** Datas em que apareceu algo "em dobro" (AI em dobro ou ofício de multa em dobro). */
  doubled: { date: Date | null; what: string }[]
  regularized: Date | null
  /** Fase e andamento atuais calculados direto dos andamentos (vale também para processos arquivados, que ficam fora da lista de ativos). */
  phase: string
  lastStatus: string
  lastDate: Date | null
}

export type MultaData = {
  records: MultaRecord[]
  fiscals: string[]
  /** Contagens por fiscal e tipo de processo, só de processos com multa paga. */
  paidByFiscal: Record<string, Record<MotiveGroup, number>>
  doubledByFiscal: Record<string, Record<MotiveGroup, number>>
  totals: { processes: number; paid: number; canceled: number; doubled: number; paidAndDoubled: number; doubledNotPaid: number; regularized: number; paidWithoutRegistration: number }
}

/** Tipo da multa pelo próprio Auto de Infração (o AI diz o que foi autuado); sem AI reconhecível, vale o motivo do processo. */
export function aiGroup(what: string): MotiveGroup | null {
  const t = normText(what)
  if (/inadimpl/.test(t)) return 'INAD'
  if (/responsavel tecnico/.test(t)) return 'RT'
  if (/registro\s*-?\s*pf\b|pessoa fisica/.test(t)) return 'PF'
  if (/registro\s*-?\s*pj\b|pessoa juridica/.test(t)) return 'PJ'
  return t ? 'OUT' : null
}
const emptyGroups = (): Record<MotiveGroup, number> => ({ PJ: 0, RT: 0, PF: 0, INAD: 0, OUT: 0 })
const latest = (dates: (Date | null)[]) => dates.filter((d): d is Date => Boolean(d)).sort((a, b) => b.getTime() - a.getTime())[0] || null

export function computeMultas(rows: RawRow[], extras: Record<string, string[]> = {}): MultaData {
  const byProcess = new Map<string, RawRow[]>()
  for (const row of rows) { const list = byProcess.get(row.numeroProcesso) || []; list.push(row); byProcess.set(row.numeroProcesso, list) }
  const records: MultaRecord[] = []
  for (const [number, list] of byProcess) {
    const events = list.map((row) => ({ text: normText(row.andamento), date: row.dataAndamento }))
    const paid = latest(events.filter((e) => /\bmulta paga\b/.test(e.text)).map((e) => e.date))
    const canceled = latest(events.filter((e) => /\bmulta cancelada\b/.test(e.text)).map((e) => e.date))
    const doubled = list.filter((row) => /\bdobro\b/.test(normText(row.andamento))).map((row) => ({ date: row.dataAndamento, what: /ofic/i.test(normText(row.andamento)) ? 'ofício de multa em dobro' : 'AI em dobro' }))
    const hasPaid = events.some((e) => /\bmulta paga\b/.test(e.text)), hasCanceled = events.some((e) => /\bmulta cancelada\b/.test(e.text))
    const ai = [...list].sort((a, b) => (a.dataAndamento?.getTime() ?? 0) - (b.dataAndamento?.getTime() ?? 0)).filter((row) => /\bfisc\s*-\s*ai\b/.test(normText(row.andamento))).map((row) => ({ date: row.dataAndamento, what: row.andamento.replace(/^\s*FISC\s*-\s*AI\s*[-–]\s*/i, '').trim() }))
    if (!ai.length && !hasPaid && !hasCanceled && !doubled.length) continue
    const regularized = latest(events.filter((e) => /\bregularizado\b/.test(e.text)).map((e) => e.date))
    const first = list[0]
    const sorted = [...list].sort((a, b) => (a.dataAndamento?.getTime() ?? 0) - (b.dataAndamento?.getTime() ?? 0))
    const fiscal = sorted.find((row) => row.nomeFiscal && row.nomeFiscal !== 'Não informado')?.nomeFiscal || first.nomeFiscal || 'Não informado'
    const motive = mergeMotive(motiveFor(sorted, extras, number, first.numeroCNPJ || ''))
    const nonAr = sorted.filter((row) => !isArStatus(row.andamento))
    const lastRow = nonAr[nonAr.length - 1] || sorted[sorted.length - 1]
    const informed = (t: unknown) => { const v = String(t ?? '').trim(); return v && !/^n[aã]o (informado|identificado)/i.test(v) ? v : '' }
    const motiveRaw = sorted.map((row) => informed(row.motivoFiscalizacao)).find(Boolean) || (extras[number] || []).map(informed).find(Boolean) || undefined
    records.push({ motiveRaw, multaTxt: extras[MULTA_PREFIX + number]?.[0] || undefined, aiNumber: extras[AI_NUMBER_PREFIX + number]?.[0] || undefined, phase: classifyStage(lastRow.andamento), lastStatus: lastRow.andamento, lastDate: lastRow.dataAndamento, number, fiscal, group: (ai.length && aiGroup(ai[0].what)) || motiveGroup(motive), motive, inspected: first.nomeFiscalizado || '', cnpj: String(first.numeroCNPJ ?? '').replace(/\D/g, ''), ai, paid: hasPaid ? paid : null, canceled: hasCanceled ? canceled : null, doubled, regularized })
  }
  records.sort((a, b) => a.fiscal.localeCompare(b.fiscal, 'pt-BR') || a.number.localeCompare(b.number))
  return summarizeMultas(records)
}

/** Ano da multa = ano do primeiro Auto de Infração (ou, sem AI, do primeiro andamento de multa). */
export function multaYear(r: MultaRecord): number | null {
  const dates = [...r.ai.map((a) => a.date), ...r.doubled.map((d) => d.date), r.paid, r.canceled].filter((d): d is Date => Boolean(d)).sort((a, b) => a.getTime() - b.getTime())
  return dates[0] ? dates[0].getFullYear() : null
}

export function summarizeMultas(records: MultaRecord[]): MultaData {
  const fiscals = [...new Set(records.map((r) => r.fiscal))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  const paidByFiscal: MultaData['paidByFiscal'] = {}, doubledByFiscal: MultaData['doubledByFiscal'] = {}
  for (const f of fiscals) { paidByFiscal[f] = emptyGroups(); doubledByFiscal[f] = emptyGroups() }
  const isPaid = (r: MultaRecord) => Boolean(r.paid), isDoubled = (r: MultaRecord) => r.doubled.length > 0
  for (const r of records) { if (isPaid(r)) paidByFiscal[r.fiscal][r.group] += 1; if (isDoubled(r)) doubledByFiscal[r.fiscal][r.group] += 1 }
  const totals = {
    processes: records.length,
    paid: records.filter(isPaid).length,
    canceled: records.filter((r) => r.canceled).length,
    doubled: records.filter(isDoubled).length,
    paidAndDoubled: records.filter((r) => isPaid(r) && isDoubled(r)).length,
    doubledNotPaid: records.filter((r) => isDoubled(r) && !isPaid(r)).length,
    regularized: records.filter((r) => r.regularized).length,
    paidWithoutRegistration: records.filter((r) => isPaid(r) && !r.regularized).length
  }
  return { records, fiscals, paidByFiscal, doubledByFiscal, totals }
}

export { MOTIVE_GROUPS }

import { cityLabeler } from './city'
import { META_RULES } from './config'
import { normText } from './city'
import type { Payment } from './recebimentos'
import { installmentPlans, isCreditCard } from './recebimentos'

/** Tipos de multa do relatório de recebimentos, agrupados para o quadro mensal. */
export const PAID_GROUPS = ['Falta de registro PJ', 'Falta de RT', 'Sonegação / embaraço', 'Registro profissional', 'Inadimplência PJ', 'Outras multas'] as const
export type PaidGroup = (typeof PAID_GROUPS)[number]

export function paidGroup(tipo: string): PaidGroup {
  const t = normText(tipo)
  if (t.includes('inadimpl')) return 'Inadimplência PJ'
  if (t.includes('sonega') || t.includes('embara')) return 'Sonegação / embaraço'
  if (t.includes('responsavel tecnico') || t.includes('adm res') || t.includes('administrador responsavel')) return 'Falta de RT'
  if (t.includes('registro') && (t.includes('pessoa juridica') || /\bpj\b/.test(t))) return 'Falta de registro PJ'
  if (t.includes('registro prof')) return 'Registro profissional'
  return 'Outras multas'
}
/** Nomenclaturas de multa da fiscalização no SISCAF (lista do Alexandre, 11/12/2026): só estes tipos de débito contam como
 *  multa paga no CRA-BA. Comparação sem acento, caixa, pontuação nem "R$" (o SISCAF repete "R$ R$" na faixa 6). */
export const FINE_TYPES = [
  '(1) Multa - Falta de registro de Pessoa Jurídica no CRA - capital social até R$ 50.000,00',
  '(2) Multa - Falta de registro de Pessoa Jurídica no CRA - capital social de R$ 50.000,01 a R$ 200.000,00',
  '(3) Multa - Falta de registro de Pessoa Jurídica no CRA - capital social de R$ 200.000,01 a R$ 500.000,00',
  '(4) Multa - Falta de registro de Pessoa Jurídica no CRA - capital social de R$ 500.000,01 a R$ 1.000.000,00',
  '(5) Multa - Falta de registro de Pessoa Jurídica no CRA - capital social de R$ 1.000.000,01 a R$ 2.000.000,00',
  '(6) Multa - Falta de registro de Pessoa Jurídica no CRA - capital social de R$ R$ 2.000.000,01 a R$ 10.000.000,00',
  '(7) Multa - Falta de registro de Pessoa Jurídica no CRA - capital social acima de R$ 10.000.000,01',
  'Multa - Falta de Registro Profissional CRA',
  'Multa - Leigo exercendo como Empresário Individual',
  'Multa - Não Graduado em Administração',
  'Multa - Sonegação de Informação - Embaraço Fiscalização',
  'Multa Conivência com Execício Ilegal da Profissão de Administrador',
  'Multa Falta de Registro Pessoa Jurídica',
  'Multa Falta do Administrador Responsável Técnico',
  'Multa por Falta de Registro Profissional',
  'Multa por Inadimplência'
]
const fineKey = (s: string) => normText(s).replace(/r\$/g, '').replace(/[^a-z0-9]/g, '')
const FINE_KEYS = new Set(FINE_TYPES.map(fineKey))
/** Tipo de débito é multa da fiscalização? No CRA-BA, só a lista acima; nos outros regionais, qualquer "multa" (menos eleitoral). */
export const isFineType = (tipo: string) => META_RULES ? FINE_KEYS.has(fineKey(tipo)) : normText(tipo).includes('mult') && !normText(tipo).includes('eleitor')
export const isMulta = (p: Payment) => isFineType(p.tipo)
/** Tipos com "multa" no relatório que ficaram fora da lista (para mostrar na aba). */
export const ignoredFineTypes = (payments: Payment[]) => [...new Set(payments.filter((p) => normText(p.tipo).includes('mult') && !isFineType(p.tipo)).map((p) => p.tipo.trim()))].sort()

/** Parcela "k/n": incompleta enquanto k < n (parcelamento em andamento); 1/1 ou n/n quita. Sem parcela, conta como quitada. */
export function installment(parcela: string): { k: number; n: number } | null {
  const m = String(parcela).match(/(\d+)\s*\/\s*(\d+)/); return m ? { k: Number(m[1]), n: Number(m[2]) } : null
}
const keyOf = (p: Payment, i: number) => p.cnpj || `sem-cnpj-${i}`

export type PaidMonth = { month: string; cnpjs: number; payments: number; value: number; byGroup: Record<PaidGroup, number> }
const empty = () => Object.fromEntries(PAID_GROUPS.map((g) => [g, 0])) as Record<PaidGroup, number>
const round = (v: number) => Math.round(v * 100) / 100

/** Multas pagas por mês do ano escolhido (data do pagamento): quantidade de CNPJs distintos que pagaram (parcelas do mesmo CNPJ contam uma vez), pagamentos e valor. */
export function paidByMonth(payments: Payment[], year: number): { months: PaidMonth[]; total: PaidMonth } {
  const sets = Array.from({ length: 12 }, () => ({ all: new Set<string>(), g: Object.fromEntries(PAID_GROUPS.map((x) => [x, new Set<string>()])) as Record<PaidGroup, Set<string>> }))
  const tot = { all: new Set<string>(), g: Object.fromEntries(PAID_GROUPS.map((x) => [x, new Set<string>()])) as Record<PaidGroup, Set<string>> }
  const months: PaidMonth[] = Array.from({ length: 12 }, (_, i) => ({ month: `${year}-${String(i + 1).padStart(2, '0')}`, cnpjs: 0, payments: 0, value: 0, byGroup: empty() }))
  const total: PaidMonth = { month: 'Total', cnpjs: 0, payments: 0, value: 0, byGroup: empty() }
  payments.forEach((p, i) => {
    if (!isMulta(p) || !p.date.startsWith(String(year))) return
    const idx = Number(p.date.slice(5, 7)) - 1, m = months[idx]; if (!m) return
    const k = keyOf(p, i), g = paidGroup(p.tipo)
    for (const [x, st] of [[m, sets[idx]], [total, tot]] as const) { x.payments++; x.value += p.valor; st.all.add(k); st.g[g].add(k) }
  })
  months.forEach((m, i) => { m.cnpjs = sets[i].all.size; for (const g of PAID_GROUPS) m.byGroup[g] = sets[i].g[g].size; m.value = round(m.value) })
  total.cnpjs = tot.all.size; for (const g of PAID_GROUPS) total.byGroup[g] = tot.g[g].size; total.value = round(total.value)
  return { months, total }
}
/** Primeiro ano de pagamentos de multa considerado; 2020 e antes ficam de fora. */
export const PAID_FIRST_YEAR = 2021
export const paidYears = (payments: Payment[]) => [...new Set(payments.filter(isMulta).map((p) => Number(p.date.slice(0, 4))).filter((y) => y > 2000))].sort((a, b) => b - a)

export type YearPaidRow = { label: string; generated: number; paid: number; complete: number; incomplete: number; byBaseOnly: number; value: number }
/**
 * Multas geradas no ano (processos com Auto de Infração no ano, pela base de andamentos) e quantas foram pagas no mesmo ano.
 * Paga = o CNPJ/CPF do processo tem pagamento de multa no relatório de recebimentos com data no ano e lançamento (AnoReferencia) do ano,
 * ou o processo tem o andamento "MULTA PAGA" no ano. Quitada: parcela única ou última parcela paga; incompleta: parcelamento em andamento (ex.: 3/10).
 */
export function generatedPaidInYear(records: { group: string; cnpj: string; paid: Date | null; ai: { date: Date | null }[] }[], payments: Payment[], year: number, labelOf: (g: string) => string, groups: string[]): { rows: YearPaidRow[]; total: YearPaidRow } {
  const byCnpj = new Map<string, Payment[]>()
  for (const p of payments) {
    if (!isMulta(p) || !p.cnpj || !p.date.startsWith(String(year))) continue
    if (p.exercicio && /^\d{4}$/.test(p.exercicio) && Number(p.exercicio) !== year) continue
    const l = byCnpj.get(p.cnpj) || []; l.push(p); byCnpj.set(p.cnpj, l)
  }
  const mk = (label: string): YearPaidRow => ({ label, generated: 0, paid: 0, complete: 0, incomplete: 0, byBaseOnly: 0, value: 0 })
  const rows = new Map(groups.map((g) => [g, mk(labelOf(g))])), total = mk('Total')
  const counted = new Set<string>()
  for (const r of records) {
    const first = r.ai.map((a) => a.date).filter((d): d is Date => Boolean(d)).sort((a, b) => a.getTime() - b.getTime())[0]
    if (!first || first.getFullYear() !== year) continue
    const row = rows.get(r.group) || mk(labelOf(r.group)); rows.set(r.group, row)
    const pays = r.cnpj ? byCnpj.get(r.cnpj) || [] : []
    const base = Boolean(r.paid && r.paid.getFullYear() === year)
    for (const x of [row, total]) {
      x.generated++
      if (!pays.length && !base) continue
      x.paid++
      if (!pays.length) { x.byBaseOnly++; continue }
      // quitada: parcela única, última parcela ou parcelado no cartão de crédito (considerado pago)
      const done = pays.some((p) => { const t = installment(p.parcela); return !t || t.k >= t.n || isCreditCard(p.forma) })
      if (done) x.complete++; else x.incomplete++
      if (!counted.has(`${x.label}|${r.cnpj}`)) { counted.add(`${x.label}|${r.cnpj}`); x.value += pays.reduce((s, p) => s + p.valor, 0) }
    }
  }
  for (const x of [...rows.values(), total]) x.value = round(x.value)
  return { rows: [...rows.values()].filter((x) => x.generated), total }
}

/** Quem pagou no ano: CPF/CNPJ distintos, empresas (CNPJ agrupado pela raiz de 8 dígitos: matriz e filiais = 1 empresa) e pessoas físicas (CPF). */
export function payers(payments: Payment[], year: number | number[]): { total: number; cnpjs: number; empresas: number; pessoas: number; outros: number } {
  const ids = new Set<string>(); let outros = 0
  const ys = new Set((Array.isArray(year) ? year : [year]).map(String))
  for (const p of payments) { if (!isMulta(p) || !ys.has(p.date.slice(0, 4))) continue; if (p.cnpj) ids.add(p.cnpj); else outros++ }
  const cnpjs = [...ids].filter((c) => c.length === 14), cpfs = [...ids].filter((c) => c.length === 11)
  return { total: ids.size + outros, cnpjs: cnpjs.length, empresas: new Set(cnpjs.map((c) => c.slice(0, 8))).size, pessoas: cpfs.length, outros: ids.size - cnpjs.length - cpfs.length + outros }
}

/** Anos que fazem parte da amostra: têm pagamento de multa no relatório e, se a base de andamentos foi carregada, Auto de Infração na base. */
export function sampleYears(payments: Payment[], records: { ai: { date: Date | null }[] }[]): number[] {
  const pay = paidYears(payments).filter((y) => y >= PAID_FIRST_YEAR) // pagamentos de 2020 e antes não entram (pedido do Alexandre)
  const base = new Set(records.flatMap((r) => r.ai.map((a) => a.date?.getFullYear()).filter((y): y is number => Boolean(y))))
  return base.size ? pay.filter((y) => base.has(y)) : pay
}

export const NO_PROCESS = 'Sem processo na base'
export type FiscalPaidCell = { payers: number; value: number }
/**
 * Multas pagas por fiscal e tipo: pagamentos de multa do relatório do SISCAF (mesmos dos outros quadros) cruzados pelo CPF/CNPJ
 * com os processos da base que têm Auto de Infração. Fiscal e tipo vêm do processo cujo 1º A.I. é o mais recente até a data do
 * pagamento (se nenhum é anterior, o mais antigo). CNPJ sem processo com o número completo é procurado pela raiz (8 dígitos).
 * Conta pagadores distintos (cada CPF/CNPJ uma vez por célula e uma vez no total) e soma o valor pago.
 */
type MatchRec = { fiscal: string; group: string; cnpj: string; number?: string; ai: { date: Date | null }[] }
/** Cruza cada pagamento de multa (anos escolhidos) com o processo autuado: o de 1º A.I. mais recente até a data do pagamento (se nenhum é anterior, o mais antigo); CPF/CNPJ completo e, para CNPJ, a raiz. */
function matchPaid<R extends MatchRec>(records: R[], payments: Payment[], years: number[]): { p: Payment; id: string; hit: R | null }[] {
  const ys = new Set(years.map(String))
  const withAi = records.map((r) => ({ r, d: r.ai.map((a) => a.date).filter((x): x is Date => Boolean(x)).sort((a, b) => a.getTime() - b.getTime())[0] || null })).filter((x) => x.d)
  const byId = new Map<string, typeof withAi>(), byRoot = new Map<string, typeof withAi>()
  for (const x of withAi) {
    if (!x.r.cnpj) continue
    byId.set(x.r.cnpj, [...(byId.get(x.r.cnpj) || []), x])
    if (x.r.cnpj.length === 14) byRoot.set(x.r.cnpj.slice(0, 8), [...(byRoot.get(x.r.cnpj.slice(0, 8)) || []), x])
  }
  const out: { p: Payment; id: string; hit: R | null }[] = []
  for (const p of payments) {
    if (!isMulta(p) || !ys.has(p.date.slice(0, 4))) continue
    const cands = (p.cnpj && (byId.get(p.cnpj) || (p.cnpj.length === 14 ? byRoot.get(p.cnpj.slice(0, 8)) : undefined))) || []
    const day = new Date(`${p.date}T12:00:00`)
    const before = cands.filter((c) => c.d! <= day).sort((a, b) => b.d!.getTime() - a.d!.getTime())
    const hit = before[0] || [...cands].sort((a, b) => a.d!.getTime() - b.d!.getTime())[0]
    out.push({ p, id: p.cnpj || `sem-id-${p.name}`, hit: hit ? hit.r : null })
  }
  return out
}

/** Município de cada processo (base de andamentos), com a grafia mais frequente. */
export function processCityOf(rows: { numeroProcesso: string; cidade?: string }[]): (n: string) => string | null {
  const lab = cityLabeler(rows.map((r) => r.cidade)), m = new Map<string, string>()
  for (const r of rows) { const k = lab.key(r.cidade); if (k && !m.has(r.numeroProcesso)) m.set(r.numeroProcesso, lab.label(k)) }
  return (n) => m.get(n) || null
}
export const NO_CITY = 'Município não informado'
export type CityPaidRow = { city: string; payers: number; payments: number; value: number }
/**
 * Multas pagas por município: mesmo cruzamento do quadro por fiscal; o município é o do processo autuado ligado ao pagamento.
 * Os 20 maiores por valor pago, depois "Demais municípios", "Município não informado" e "Sem processo na base". Pagadores distintos.
 */
export function paidByCity(records: MatchRec[], payments: Payment[], years: number[], cityOf: (processNumber: string) => string | null, top = 20) {
  const m = new Map<string, { ids: Set<string>; payments: number; value: number }>(), all = new Set<string>(); let total = 0, count = 0
  for (const { p, id, hit } of matchPaid(records, payments, years)) {
    const city = hit ? (hit.number && cityOf(hit.number)) || NO_CITY : NO_PROCESS
    const c = m.get(city) || { ids: new Set<string>(), payments: 0, value: 0 }; m.set(city, c)
    c.ids.add(id); c.payments++; c.value += p.valor; all.add(id); total += p.valor; count++
  }
  const row = (city: string, x: { ids: Set<string>; payments: number; value: number }): CityPaidRow => ({ city, payers: x.ids.size, payments: x.payments, value: x.value })
  const named = [...m.entries()].filter(([k]) => k !== NO_CITY && k !== NO_PROCESS).map(([k, v]) => row(k, v)).sort((a, b) => b.value - a.value || b.payers - a.payers)
  const rest = named.slice(top), restIds = new Set<string>()
  for (const r of rest) for (const id of m.get(r.city)!.ids) restIds.add(id)
  const others = rest.length ? { city: `Demais municípios (${rest.length})`, payers: restIds.size, payments: rest.reduce((s, r) => s + r.payments, 0), value: rest.reduce((s, r) => s + r.value, 0) } : null
  return {
    top: named.slice(0, top), others, cities: named.length,
    noCity: m.has(NO_CITY) ? row(NO_CITY, m.get(NO_CITY)!) : null,
    noProcess: m.has(NO_PROCESS) ? row(NO_PROCESS, m.get(NO_PROCESS)!) : null,
    total: { city: 'Total', payers: all.size, payments: count, value: total } as CityPaidRow,
  }
}

export function paidByFiscalType(records: MatchRec[], payments: Payment[], years: number[]) {
  const cells = new Map<string, Map<string, { ids: Set<string>; value: number }>>(), fiscalIds = new Map<string, Set<string>>(), groupIds = new Map<string, Set<string>>()
  const allIds = new Set<string>(); let total = 0
  for (const { p, id, hit } of matchPaid(records, payments, years)) {
    const fiscal = hit ? hit.fiscal : NO_PROCESS, group = hit ? hit.group : '' // sem processo: sem tipo
    const row = cells.get(fiscal) || new Map(); cells.set(fiscal, row)
    const c = row.get(group) || { ids: new Set<string>(), value: 0 }; row.set(group, c)
    c.ids.add(id); c.value += p.valor
    fiscalIds.set(fiscal, (fiscalIds.get(fiscal) || new Set()).add(id)); groupIds.set(group, (groupIds.get(group) || new Set()).add(id))
    allIds.add(id); total += p.valor
  }
  const fiscals = [...cells.keys()].sort((a, b) => (a === NO_PROCESS ? 1 : b === NO_PROCESS ? -1 : a.localeCompare(b, 'pt-BR')))
  const value = (f: string) => [...cells.get(f)!.values()].reduce((s, c) => s + c.value, 0)
  return {
    fiscals,
    cell: (f: string, g: string): FiscalPaidCell => { const c = cells.get(f)?.get(g); return { payers: c?.ids.size || 0, value: c?.value || 0 } },
    fiscalTotal: (f: string): FiscalPaidCell => ({ payers: fiscalIds.get(f)?.size || 0, value: value(f) }),
    groupTotal: (g: string) => groupIds.get(g)?.size || 0,
    total: { payers: allIds.size, value: total },
  }
}

export type InstallmentRow = { label: string; payers: number; plans: number; parcels: number; value: number; cardToReceive: number }
/**
 * Parcelamentos das multas pagas nos anos escolhidos (por CPF/CNPJ, débito, ano de referência e nº de parcelas).
 * Boleto: só o que já foi recebido ("k de N"); quitado/em andamento pelo parcelamento inteiro. Cartão de crédito: considerado pago; parcelas ainda não creditadas pela média.
 */
export function paidInstallments(payments: Payment[], years: number[], include: (p: Payment) => boolean = isMulta) {
  const ys = new Set(years.map(String)), by = new Map<string, Payment[]>(), whole = new Map<string, Payment[]>()
  for (const p of payments) {
    if (!include(p)) continue
    const k = p.cnpj || '?', w = whole.get(k) || []; w.push(p); whole.set(k, w)
    if (!ys.has(p.date.slice(0, 4))) continue
    const l = by.get(k) || []; l.push(p); by.set(k, l)
  }
  // situação do boleto pelo parcelamento inteiro (parcelas podem cair em anos diferentes)
  const done = new Set<string>()
  for (const [id, pays] of whole) for (const pl of installmentPlans(pays)) if (pl.paid >= pl.total) done.add(id + '|' + pl.key)
  const labels = ['À vista', 'Cartão de crédito parcelado (considerado pago)', 'Boleto parcelado — todas as parcelas pagas', 'Boleto parcelado — em andamento (só o recebido)'] as const
  const mk = (label: string): InstallmentRow & { ids: Set<string> } => ({ label, payers: 0, plans: 0, parcels: 0, value: 0, cardToReceive: 0, ids: new Set() })
  const rows = labels.map(mk), total = mk('Total')
  const plans: { payer: string; tipo: string; text: string; paid: number; total: number; value: number; cardToReceive: number }[] = []
  for (const [id, pays] of by) for (const pl of installmentPlans(pays)) {
    const i = pl.total <= 1 ? 0 : pl.card ? 1 : done.has(id + '|' + pl.key) ? 2 : 3
    for (const r of [rows[i], total]) { r.ids.add(id); r.plans++; r.parcels += pl.count; r.value += pl.value; r.cardToReceive += pl.cardToReceive }
    plans.push({ payer: id, tipo: pl.tipo, text: i === 2 && pl.paid < pl.total ? `Boleto: ${pl.paid} de ${pl.total} parcelas no período (quitado)` : pl.text, paid: pl.paid, total: pl.total, value: round(pl.value), cardToReceive: round(pl.cardToReceive) })
  }
  const out = (r: ReturnType<typeof mk>): InstallmentRow => ({ label: r.label, payers: r.ids.size, plans: r.plans, parcels: r.parcels, value: round(r.value), cardToReceive: round(r.cardToReceive) })
  return { rows: rows.map(out), total: out(total), plans }
}

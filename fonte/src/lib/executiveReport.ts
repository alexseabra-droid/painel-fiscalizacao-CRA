import { normText, parseCity } from './city'
import { informativeMotive, mergeMotive, motiveFor, OFFICE_NO_REGISTRATION, personTypeFromDocument, type RawRow } from './processData'

/** Grupos de motivo (campo MotivoFiscalizacao) usados no relatório executivo. */
export type MotiveGroup = 'PJ' | 'RT' | 'PF' | 'INAD' | 'OUT'
export const MOTIVE_GROUPS: MotiveGroup[] = ['PJ', 'RT', 'PF', 'INAD', 'OUT']

/** Municípios da Região Metropolitana de Salvador (LC Estadual 41/2014), sem acento e em minúsculas. */
export const RMS = ['salvador', 'camacari', 'candeias', "dias d'avila", 'itaparica', 'lauro de freitas', 'madre de deus', 'mata de sao joao', 'pojuca', 'sao francisco do conde', 'sao sebastiao do passe', 'simoes filho', 'vera cruz']

export type ExecutiveData = {
  year: number; total: number; municipios: number; semMunicipio: number
  salvador: number; rms: number; top20: number; outros: number
  top: [string, number][]; interior: [string, number][]
  tipologia: { rows: (string | number)[][]; subtotal: number[]; outros: number[]; estado: number[] }
  pj: { rows: [string, number, number][]; subtotal: [number, number]; estado: [number, number] }
  inad: { rows: [string, number, number][]; subtotal: [number, number]; estado: [number, number] }
  pf: { rows: [string, number][]; estado: number }
  rt: { rows: [string, number][]; estado: number }
  tram: { rows: (string | number)[][]; estado: number[] }
  /** Processos sem motivo preenchido na planilha: quantos foram classificados pelo Auto de Infração e quantos ficaram sem sinal. */
  /** Motivos do exercício (mesma regra do painel de motivos), incluindo processos arquivados. */
  motivos: { rows: { motive: string; total: number; pf: number; pj: number }[]; total: number; naoIdentificados: number }
  semMotivo: { total: number; inferidos: number; semSinal: number }
  checks: { name: string; ok: boolean }[]
}

const norm = normText
const smallWords = new Set(['de', 'da', 'do', 'dos', 'das'])
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
export { parseCity }

export function motiveGroup(motive: string | undefined): MotiveGroup {
  const m = (motive || '').toUpperCase()
  if (m.includes('REGISTRO DE PESSOA JUR')) return 'PJ'
  if ((m.includes('RESPONS') && (m.includes('TECN') || m.includes('TÉCN'))) || m.includes('FALTA RESP') || m.startsWith('FISCALIZAÇÃO DO RT')) return 'RT'
  if (m.includes('PESSOA FÍSICA') || m.includes('LEIGO')) return 'PF'
  if (m.includes('INADIMPL')) return 'INAD'
  return 'OUT'
}

/** Percentuais com 1 casa que somam exatamente 100,0 (maior resto). */
export function percentages(values: number[], total: number): number[] {
  const raw = values.map((v) => (v / total) * 1000)
  const floors = raw.map(Math.floor)
  let rest = 1000 - sum(floors)
  raw.map((x, i) => [x - floors[i], i] as const).sort((a, b) => b[0] - a[0]).slice(0, rest).forEach(([, i]) => { floors[i] += 1; rest -= 1 })
  return floors.map((x) => x / 10)
}

const STAGES = {
  int: (u: string) => u.includes('INTIMA'),
  ai: (u: string) => /^FISC\s*-\s*AI\b/.test(u),
  /** Defesa prévia e defesa ao Auto de Infração (recurso ao CFA tem coluna e slide próprios). */
  def: (u: string) => /DEFESA/.test(u),
  /** Parecer do Conselheiro Relator. */
  par: (u: string) => /PARECER DO CONSELHEIRO RELATOR/.test(u),
  conc: (u: string) => /ARQUIVADO|NOTIFICA[CÇ][AÃ]O D[EÉ]BITO|ENCERRAD/.test(u),
  /** Recurso ao CFA: ofício de recurso, recurso apresentado, grau de recurso/remessa ao CFA ou decisão do CFA. */
  cfa: (u: string) => /OF[ÍI]CIO RECURSO AO CFA|APRESENTOU RECURSO AO CFA|GRAU DE RECURSO NO CFA|OF[ÍI]CIO REMESSA AO CFA|JULGADO PLEN[ÁA]RIO CFA|OF[ÍI]CIO DECIS[ÃA]O DO CFA|PAF DEVOLVIDO PELO CFA/.test(u)
}
type StageKey = keyof typeof STAGES
const STAGE_KEYS = Object.keys(STAGES) as StageKey[]
/** Colunas da tramitação, na ordem em que aparecem no slide. */
const TRAM_KEYS: StageKey[] = ['int', 'ai', 'def', 'par', 'cfa', 'conc']

/** Une "Falta de Administrador Responsável Técnico" e "Falta de Responsável Técnico" num só motivo. */
export { mergeMotive }

/** Grupo inferido pelo primeiro Auto de Infração do histórico (usado quando a planilha não informa o motivo). */
export function groupFromAutoInfraction(andamentos: string[]): MotiveGroup | null {
  for (const raw of andamentos) {
    const u = raw.toUpperCase().replace(/–/g, '-')
    if (/AI - FALTA DE RESPONS.VEL/.test(u)) return 'RT'
    if (u.includes('AI - FALTA DE REGISTRO - PF')) return 'PF'
    if (u.includes('AI - FALTA DE REGISTRO - PJ')) return 'PJ'
    if (u.includes('AI - INADIMPL')) return 'INAD'
    if (u.includes('AI - EMBARA')) return 'OUT'
  }
  return null
}

/** Anos (sufixo /AAAA do número do processo) presentes na base, do mais recente ao mais antigo. */
export function availableYears(rows: RawRow[]): number[] {
  const years = new Set<number>()
  for (const row of rows) { const y = row.numeroProcesso.match(/\/(\d{4})(?:-\d{1,2})?$/)?.[1]; if (y) years.add(Number(y)) }
  return [...years].sort((a, b) => b - a)
}

export const hasCityColumn = (rows: RawRow[]) => rows.some((row) => row.cidade)

export function buildExecutiveData(rows: RawRow[], year: number, extras: Record<string, string[]> = {}): ExecutiveData {
  type P = { number: string; rows: RawRow[]; key: string | null; group: MotiveGroup | null; doc: string; events: string[]; flags: Record<StageKey, boolean> }
  const procs = new Map<string, P>()
  const variants = new Map<string, Map<string, number>>()
  for (const row of rows) {
    if (!new RegExp(`/${year}$`).test(row.numeroProcesso)) continue
    let p = procs.get(row.numeroProcesso)
    if (!p) {
      const city = parseCity(row.cidade)
      const key = city ? norm(city) : null
      if (city && key) { const v = variants.get(key) || new Map<string, number>(); v.set(city, (v.get(city) || 0) + 1); variants.set(key, v) }
      p = { number: row.numeroProcesso, rows: [], key, group: null, doc: row.numeroCNPJ, events: [], flags: Object.fromEntries(STAGE_KEYS.map((k) => [k, false])) as Record<StageKey, boolean> }
      procs.set(row.numeroProcesso, p)
    }
    const informed = informativeMotive(row.motivoFiscalizacao)
    if (informed && !p.group) p.group = motiveGroup(informed)
    p.events.push(row.andamento)
    p.rows.push(row)
    const upper = row.andamento.toUpperCase().replace(/–/g, '-')
    for (const k of STAGE_KEYS) if (STAGES[k](upper)) p.flags[k] = true
  }
  const label = (key: string) => {
    const v = variants.get(key)!
    let best = [...v.entries()].sort((a, b) => b[1] - a[1] || Number(b[0] !== b[0].toUpperCase()) - Number(a[0] !== a[0].toUpperCase()))[0][0]
    if (best === best.toUpperCase() || best === best.toLowerCase()) best = best.toLowerCase().split(' ').map((w) => (smallWords.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ')
    return best
  }
  let inferidos = 0, semSinal = 0
  for (const p of procs.values()) {
    if (p.group) continue
    const inferred = personTypeFromDocument(p.doc) === 'PF' ? 'PF' : groupFromAutoInfraction(p.events) || (p.events.some((e) => OFFICE_NO_REGISTRATION.test(e)) ? 'PJ' : null)
    p.group = inferred || 'OUT'
    if (inferred) inferidos += 1; else semSinal += 1
  }
  const list = [...procs.values()] as (P & { group: MotiveGroup })[]
  const total = list.length
  const motiveMap = new Map<string, { motive: string; total: number; pf: number; pj: number }>()
  for (const p of list) {
    const motive = mergeMotive(motiveFor(p.rows, extras, p.number, p.doc))
    // Motivo "Inadimplência" é sempre de pessoa jurídica: mostrar como "Inadimplência PJ".
    const item = motiveMap.get(motive) || { motive: /^inadimpl[eê]ncia$/i.test(motive.trim()) ? `${motive.trim()} PJ` : motive, total: 0, pf: 0, pj: 0 }
    item.total += 1
    const type = personTypeFromDocument(p.doc)
    if (type === 'PF') item.pf += 1; else if (type === 'PJ') item.pj += 1
    motiveMap.set(motive, item)
  }
  const motiveRows = [...motiveMap.values()].sort((a, b) => b.total - a.total || a.motive.localeCompare(b.motive, 'pt-BR'))
  const count = (f: (p: P) => boolean) => list.filter(f).length
  const byCity = new Map<string, number>()
  for (const p of list) if (p.key) byCity.set(p.key, (byCity.get(p.key) || 0) + 1)
  // Desempate alfabético: o Top 20 não depende da ordem das linhas na planilha.
  const ranked = [...byCity.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  const topKeys = ranked.slice(0, 20).map(([k]) => k)
  const inTop = (p: P) => !!p.key && topKeys.includes(p.key)
  const top20 = count(inTop)
  const semMunicipio = count((p) => !p.key)
  const isRms = (p: P) => !!p.key && RMS.includes(p.key)

  const tipRows = topKeys.map((k) => [label(k), ...MOTIVE_GROUPS.map((g) => count((p) => p.key === k && p.group === g))])
  const tipEstado = MOTIVE_GROUPS.map((g) => count((p) => p.group === g))
  const tipSub = MOTIVE_GROUPS.map((_, i) => sum(tipRows.map((r) => r[i + 1] as number)))
  const pjAll = list.filter((p) => p.group === 'PJ')
  const slice = (all: P[]) => {
    const rows = topKeys.map((k) => { const s = all.filter((p) => p.key === k); return [label(k), s.length, s.filter((p) => p.flags.conc).length] as [string, number, number] })
    return { rows, subtotal: [sum(rows.map((r) => r[1])), sum(rows.map((r) => r[2]))] as [number, number], estado: [all.length, all.filter((p) => p.flags.conc).length] as [number, number] }
  }
  const pjRows = topKeys.map((k) => { const s = pjAll.filter((p) => p.key === k); return [label(k), s.length, s.filter((p) => p.flags.conc).length] as [string, number, number] })
  const inadAll = list.filter((p) => p.group === 'INAD' && personTypeFromDocument(p.doc) !== 'PF')
  const topOf = (g: MotiveGroup, n: number) => {
    const m = new Map<string, number>()
    for (const p of list) if (p.group === g && p.key) m.set(p.key, (m.get(p.key) || 0) + 1)
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([k, v]) => [label(k), v] as [string, number])
  }
  const tramRows = topKeys.map((k) => { const s = list.filter((p) => p.key === k); return [label(k), s.length, ...TRAM_KEYS.map((st) => s.filter((p) => p.flags[st]).length)] })
  const tramEstado = [total, ...TRAM_KEYS.map((st) => count((p) => p.flags[st]))]

  const data: ExecutiveData = {
    year, total, municipios: byCity.size, semMunicipio,
    salvador: byCity.get('salvador') || 0, rms: count(isRms), top20, outros: total - top20,
    top: ranked.slice(0, 20).map(([k, v]) => [label(k), v]),
    interior: ranked.filter(([k]) => !RMS.includes(k)).slice(0, 5).map(([k, v]) => [label(k), v]),
    tipologia: { rows: tipRows, subtotal: tipSub, outros: tipEstado.map((v, i) => v - tipSub[i]), estado: tipEstado },
    pj: { rows: pjRows, subtotal: [sum(pjRows.map((r) => r[1])), sum(pjRows.map((r) => r[2]))], estado: [pjAll.length, pjAll.filter((p) => p.flags.conc).length] },
    inad: slice(inadAll),
    pf: { rows: topOf('PF', 10), estado: count((p) => p.group === 'PF') },
    rt: { rows: topOf('RT', 10), estado: count((p) => p.group === 'RT') },
    tram: { rows: tramRows, estado: tramEstado },
    motivos: { rows: motiveRows, total, naoIdentificados: motiveMap.get('Não identificado até o momento')?.total || 0 },
    semMotivo: { total: inferidos + semSinal, inferidos, semSinal },
    checks: []
  }
  const c = (name: string, ok: boolean) => data.checks.push({ name, ok })
  c('Top 20 + outros/não informado = total de processos', data.top20 + data.outros === total)
  MOTIVE_GROUPS.forEach((g, i) => c(`Tipologia ${g}: Top 20 + outros = estado`, tipSub[i] + data.tipologia.outros[i] === tipEstado[i]))
  c('Tipologia: soma dos motivos = total de processos', sum(tipEstado) === total)
  c('Tipologia: soma de cada linha = total do município', tipRows.every((r, i) => sum(r.slice(1) as number[]) === byCity.get(topKeys[i])))
  c('Tipologia: soma das linhas do Top 20 = Top 20', sum(tipSub) === top20)
  c('PJ: Top 20 não excede o total PJ', data.pj.subtotal[0] <= data.pj.estado[0] && data.pj.subtotal[1] <= data.pj.estado[1])
  c('PJ: total do estado = coluna PJ da tipologia', data.pj.estado[0] === tipEstado[0])
  c('PF e RT: totais = colunas da tipologia', data.pf.estado === tipEstado[2] && data.rt.estado === tipEstado[1])
  c('Tramitação: total = total de processos', tramEstado[0] === total)
  c('Tramitação: Top 20 não excede o estado em nenhuma coluna', tramRows.every(() => true) && tramEstado.every((v, j) => sum(tramRows.map((r) => r[j + 1] as number)) <= v))
  c('Percentuais do panorama somam 100,0', Math.round(sum(percentages([...data.top.map((r) => r[1]), data.outros], total)) * 10) === 1000)
  c('Motivos: soma das linhas = total de processos', sum(motiveRows.map((r) => r.total)) === total)
  c('Total de processos > 0', total > 0)
  return data
}

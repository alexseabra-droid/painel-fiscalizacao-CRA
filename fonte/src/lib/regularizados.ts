/**
 * Regularizados no prazo e ainda não arquivados (pedido de 14/12/2026): processo cujo fiscalizado se regularizou DENTRO do prazo do Auto de Infração
 * deve ser arquivado e, se houver multa, a multa deve ser cancelada. A lista mostra o que ainda falta arquivar.
 * Regularização: Falta de Registro de PJ = requerimento de registro (relação de profissionais e empresas do SISCAF) até o fim do prazo;
 * Falta de Administrador Responsável Técnico = responsabilidade técnica da PJ (coluna ResponsabilidadesTecnicas da mesma relação, com a data) até o fim do prazo;
 * Inadimplência PJ = pagamento de anuidade de PJ (relatório de recebimentos) até o fim do prazo. Conta de abertura do processo em diante.
 * Prazo do AI = regra dos documentos (prazo.ts): 10 dias corridos a contar do 1º dia útil depois do AR recebido após o AI; sem AR recebido, data do AI + 13 dias.
 */
import { normText } from './city'
import { isArRecebido, prazoFim, PRAZO_ANTIGO_DIAS } from './prazo'
import { isArStatus, type ProcessingResult, type RawRow } from './processData'
import { digits, isInadType, type Payment } from './recebimentos'
import { isFaltaRegistroPJ, type Registro } from './registroPJ'
import { isMulta } from './multasPagas'

export type Regularizado = {
  number: string; fiscal: string; inspected: string; document: string; motive: string; phase: string
  kind: 'Registro PJ' | 'Anuidade PJ' | 'Responsável Técnico'
  aiDate: string; deadline: string; deadlineVia: 'AR recebido' | 'AI + 13 dias'
  regularizedOn: string
  /** Pagamentos de multa registrados para o mesmo CNPJ depois do AI (valor): a multa deve ser cancelada, não cobrada. */
  fineCount: number; fineValue: number
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const addIso = (d: Date, n: number) => { const r = new Date(d.getFullYear(), d.getMonth(), d.getDate()); r.setDate(r.getDate() + n); return r }

export function computeRegularizados(result: ProcessingResult, rows: RawRow[], payments: Payment[], registros: Registro[] | null): Regularizado[] {
  const info = new Map(result.allProcesses.map((p) => [p.processNumber, p]))
  const byProcess = new Map<string, RawRow[]>()
  for (const row of rows) { const l = byProcess.get(row.numeroProcesso) || []; l.push(row); byProcess.set(row.numeroProcesso, l) }
  const regByCnpj = new Map<string, Registro[]>(), regByRoot = new Map<string, Registro[]>()
  for (const r of registros || []) { for (const [m, k] of [[regByCnpj, r.cnpj], [regByRoot, r.cnpj.slice(0, 8)]] as const) { const l = m.get(k) || []; l.push(r); m.set(k, l) } }
  const inadByCnpj = new Map<string, Payment[]>(), fineByCnpj = new Map<string, Payment[]>()
  for (const p of payments) {
    if (isInadType(p.tipo)) { const l = inadByCnpj.get(p.cnpj) || []; l.push(p); inadByCnpj.set(p.cnpj, l) }
    if (isMulta(p)) { const l = fineByCnpj.get(p.cnpj) || []; l.push(p); fineByCnpj.set(p.cnpj, l) }
  }
  const out: Regularizado[] = []
  for (const [number, list] of byProcess) {
    const p = info.get(number); if (!p) continue // arquivados ficam fora de allProcesses: já foram arquivados
    const sorted = [...list].filter((r) => r.dataAndamento).sort((a, b) => a.dataAndamento!.getTime() - b.dataAndamento!.getTime() || a.sourceRow - b.sourceRow)
    const opened = sorted[0]?.dataAndamento; if (!opened) continue
    const aiIdx = sorted.findIndex((r) => /\bfisc\s*-\s*ai\b/.test(normText(r.andamento))); if (aiIdx < 0) continue
    const ai = sorted[aiIdx].dataAndamento!
    const ar = sorted.slice(aiIdx + 1).find((r) => isArStatus(r.andamento) && isArRecebido(r.andamento))
    const deadlineD = ar ? prazoFim(ar.dataAndamento!) : addIso(ai, PRAZO_ANTIGO_DIAS)
    const from = iso(opened), to = iso(deadlineD)
    const cnpj = digits(p.document)
    const isPJ = cnpj.length === 14
    let kind: Regularizado['kind'] | null = null, on = ''
    const pick = (dates: string[]) => dates.filter((d) => d >= from && d <= to).sort()[0] || ''
    if (isPJ && isFaltaRegistroPJ(p.motive)) {
      const regs = regByCnpj.get(cnpj)?.length ? regByCnpj.get(cnpj)! : (regByRoot.get(cnpj.slice(0, 8)) || [])
      on = pick(regs.map((r) => r.requerimento || r.inscricao).filter(Boolean)); if (on) kind = 'Registro PJ'
    } else if (isPJ && normText(p.motive).includes('responsavel tecnico')) {
      const regs = regByCnpj.get(cnpj)?.length ? regByCnpj.get(cnpj)! : (regByRoot.get(cnpj.slice(0, 8)) || [])
      on = pick(regs.flatMap((r) => r.rts || [])); if (on) kind = 'Responsável Técnico'
    } else if (isPJ && normText(p.motive).includes('inadimpl')) {
      on = pick((inadByCnpj.get(cnpj) || []).map((x) => x.date)); if (on) kind = 'Anuidade PJ'
    }
    if (!kind) continue
    const fines = (fineByCnpj.get(cnpj) || []).filter((x) => x.date >= iso(ai))
    out.push({ number, fiscal: p.fiscal, inspected: p.inspectedName, document: p.document, motive: p.motive, phase: p.currentPhase, kind, aiDate: iso(ai), deadline: to, deadlineVia: ar ? 'AR recebido' : 'AI + 13 dias', regularizedOn: on, fineCount: fines.length, fineValue: Math.round(fines.reduce((a, x) => a + x.valor, 0) * 100) / 100 })
  }
  return out.sort((a, b) => a.fiscal.localeCompare(b.fiscal, 'pt-BR') || a.number.localeCompare(b.number))
}

/**
 * Lista para o Financeiro (pedido de 14/12/2026): processos em Notificação de Débito, com Auto de Infração e sem multa cancelada,
 * separados pelo que o relatório de recebimentos mostra para o CNPJ/CPF depois do 1º AI:
 *  - encaminhar: nenhum pagamento de multa localizado (nem o andamento "MULTA PAGA");
 *  - conferir: pagamento parcelado ainda incompleto (cobrar o saldo ou conferir no SISCAF);
 *  - já pagos: multa quitada (andamento "MULTA PAGA" ou pagamento único/última parcela/cartão) — não encaminhar.
 * A base não traz o valor da multa: a coluna fica em branco para o Financeiro/operador preencher. Cruzamento por CNPJ/CPF (o relatório não liga o pagamento ao AI).
 */
import { installment } from './multasPagas'
import { isMulta } from './multasPagas'
import { isCreditCard, type Payment } from './recebimentos'
import type { MultaRecord } from './multas'

export type CobrancaRow = {
  number: string; fiscal: string; grupo: string; motive: string; inspected: string; cnpj: string; aiNumber: string; aiDateTxt: string
  aiDate: Date | null; aiWhat: string; notificadoEm: Date | null; multaTxt?: string
  situacao: string; pagamentos: number; valorPago: number; ultimoPagamento: string
}
export type ListaCobranca = { encaminhar: CobrancaRow[]; conferir: CobrancaRow[]; jaPagos: CobrancaRow[]; semRecebimentos: boolean }

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function computeListaCobranca(records: MultaRecord[], payments: Payment[], groupLabel: (g: string) => string = (g) => g): ListaCobranca {
  const byCnpj = new Map<string, Payment[]>()
  for (const p of payments) { if (!isMulta(p) || !p.cnpj) continue; const l = byCnpj.get(p.cnpj) || []; l.push(p); byCnpj.set(p.cnpj, l) }
  const out: ListaCobranca = { encaminhar: [], conferir: [], jaPagos: [], semRecebimentos: payments.length === 0 }
  for (const r of records) {
    if (r.phase !== 'Notificação de Débito' || !r.ai.length || r.canceled) continue
    const first = r.ai.filter((a) => a.date).sort((a, b) => a.date!.getTime() - b.date!.getTime())[0]
    const from = first?.date ? iso(first.date) : ''
    const pays = (r.cnpj ? byCnpj.get(r.cnpj) || [] : []).filter((p) => !from || p.date >= from).sort((a, b) => a.date.localeCompare(b.date))
    const aiNums = (r.aiNumber || '').match(/\d+\/\d{4}/g) || []
    const sortedAi = r.ai.filter((a) => a.date).sort((a, b) => a.date!.getTime() - b.date!.getTime())
    // um AI: a data do 1º AI; mais de um: todas as datas (quem cobra escolhe na tela qual AI vale)
    const aiDates = (aiNums.length > 1 ? sortedAi.map((a) => a.date!.toLocaleDateString('pt-BR')) : sortedAi.slice(0, 1).map((a) => a.date!.toLocaleDateString('pt-BR'))).join('; ')
    const base: CobrancaRow = { multaTxt: r.multaTxt, number: r.number, fiscal: r.fiscal, grupo: groupLabel(r.group), motive: r.motiveRaw || r.motive, inspected: r.inspected, cnpj: r.cnpj, aiNumber: aiNums.join('; '), aiDateTxt: aiDates, aiDate: first?.date || null, aiWhat: first?.what || '', notificadoEm: r.lastDate,
      situacao: '', pagamentos: pays.length, valorPago: Math.round(pays.reduce((s, p) => s + p.valor, 0) * 100) / 100, ultimoPagamento: pays.length ? pays[pays.length - 1].date.split('-').reverse().join('/') : '' }
    if (r.paid) { out.jaPagos.push({ ...base, situacao: 'Multa paga (andamento MULTA PAGA no processo)' }); continue }
    if (!pays.length) { out.encaminhar.push({ ...base, situacao: out.semRecebimentos ? 'Relatório de recebimentos não carregado: conferir no SISCAF' : 'Nenhum pagamento de multa localizado' }); continue }
    const done = pays.some((p) => { const t = installment(p.parcela); return !t || t.k >= t.n || isCreditCard(p.forma) })
    if (done) out.jaPagos.push({ ...base, situacao: 'Pagamento localizado: multa quitada' })
    else out.conferir.push({ ...base, situacao: 'Parcelamento incompleto: conferir o saldo no SISCAF' })
  }
  return out
}

const dBR = (d: Date | null) => (d ? d.toLocaleDateString('pt-BR') : '')
/** Formato do Comunicado de cobrança ao Financeiro (modelo usado pela coordenação): Nº do PAF, Nome/Razão Social, CPF/CNPJ, Nº do Auto de infração, Data emissão do AI,
 *  Valor da Multa, Data de vencimento da multa e Tipo de infração. Valor e vencimento vêm do que foi digitado na tela (não constam na base). */
export const comunicadoAoa = (rows: { number: string; inspected: string; cnpj: string; ai?: string; aiNumber?: string; emissao?: string; aiDateTxt?: string; valor?: number | null; venc?: string; motive: string }[]) => [
  ['Nº do PAF', 'Nome/ Razão Social', 'CPF/ CNPJ', 'Nº Auto de infração', 'Data emissão Auto de infração', 'Valor da Multa (R$)', 'Data Vencimento da Multa', 'Tipo de infração'],
  ...rows.map((r) => [r.number, r.inspected, fmtDoc(r.cnpj), r.ai ?? r.aiNumber ?? '', r.emissao ?? r.aiDateTxt ?? '', r.valor ?? '', r.venc ?? '', r.motive])]
/** Conferência interna (não vai ao Financeiro): situação do pagamento e controle de quem checou. */
export const conferenciaAoa = (rows: CobrancaRow[]) => [
  ['Nº do PAF', 'Fiscal', 'Tipo', 'Notificação de Débito (último andamento)', 'Situação', 'Pagamentos de multa localizados', 'Valor pago (R$)', 'Último pagamento', 'Checado por', 'Data da checagem', 'Observação'],
  ...rows.map((r) => [r.number, r.fiscal, r.grupo, dBR(r.notificadoEm), r.situacao, r.pagamentos, r.valorPago, r.ultimoPagamento, '', '', ''])]
const fmtDoc = (d: string) => d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : d.length === 11 ? d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4') : d

export type ConferenciaRow = { number: string; inspected: string; cnpj: string; phase: string; status: 'pago' | 'parcial' | 'nao-pago' | 'cancelada' | 'nao-encontrado'; texto: string; pagamentos: number; valorPago: number; ultimoPagamento: string; formas: string; naLista: boolean }
/** Conferência de um Comunicado já enviado: para cada processo, houve pagamento de multa (andamento "MULTA PAGA" ou relatório de recebimentos, por CNPJ/CPF depois do 1º AI) ou não. */
export function conferirNumeros(numbers: string[], records: MultaRecord[], payments: Payment[]): ConferenciaRow[] {
  const by = new Map(records.map((r) => [r.number, r])), noRel = payments.length === 0
  const lista = new Set([...computeListaCobranca(records, payments).encaminhar, ...computeListaCobranca(records, payments).conferir].map((r) => r.number))
  return numbers.map((number) => {
    const r = by.get(number)
    if (!r) return { number, inspected: '', cnpj: '', phase: '', status: 'nao-encontrado' as const, texto: 'Processo não encontrado nas bases (ou sem Auto de Infração)', pagamentos: 0, valorPago: 0, ultimoPagamento: '', formas: '', naLista: false }
    const first = r.ai.filter((a) => a.date).sort((a, b) => a.date!.getTime() - b.date!.getTime())[0], from = first?.date ? iso(first.date) : ''
    const pays = payments.filter((p) => isMulta(p) && p.cnpj && p.cnpj === r.cnpj && (!from || p.date >= from)).sort((a, b) => a.date.localeCompare(b.date))
    const common = { number, inspected: r.inspected, cnpj: r.cnpj, phase: r.phase, pagamentos: pays.length, valorPago: Math.round(pays.reduce((s, p) => s + p.valor, 0) * 100) / 100, ultimoPagamento: pays.length ? pays[pays.length - 1].date.split('-').reverse().join('/') : '', formas: [...new Set(pays.map((p) => p.forma).filter(Boolean))].join(', '), naLista: lista.has(number) }
    if (r.canceled) return { ...common, status: 'cancelada' as const, texto: 'Multa cancelada (andamento MULTA CANCELADA)' }
    if (r.paid && !pays.length) return { ...common, status: 'pago' as const, texto: 'Houve pagamento: andamento MULTA PAGA no processo' }
    if (!pays.length) return { ...common, status: 'nao-pago' as const, texto: noRel ? 'Sem pagamento pelo andamento; relatório de recebimentos não carregado: conferir no SISCAF' : 'NÃO houve pagamento de multa localizado' }
    const done = pays.some((p) => { const t = installment(p.parcela); return !t || t.k >= t.n || isCreditCard(p.forma) })
    return { ...common, status: done ? 'pago' as const : 'parcial' as const, texto: done ? 'Houve pagamento: multa quitada' : 'Houve pagamento PARCIAL: parcelamento incompleto' }
  })
}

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
  number: string; fiscal: string; grupo: string; inspected: string; cnpj: string
  aiDate: Date | null; aiWhat: string; notificadoEm: Date | null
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
    const base: CobrancaRow = { number: r.number, fiscal: r.fiscal, grupo: groupLabel(r.group), inspected: r.inspected, cnpj: r.cnpj, aiDate: first?.date || null, aiWhat: first?.what || '', notificadoEm: r.lastDate,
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
/** Linhas da planilha (cabeçalho + dados); as colunas "Valor da multa", "Checado por" e "Data da checagem" ficam em branco para preenchimento. */
export const listaCobrancaAoa = (rows: CobrancaRow[]) => [
  ['Processo', 'Fiscal', 'Tipo', 'Fiscalizado', 'CNPJ/CPF', '1º Auto de Infração', 'Descrição do AI', 'Notificação de Débito (último andamento)', 'Valor da multa (R$)', 'Situação', 'Pagamentos de multa localizados', 'Valor pago (R$)', 'Último pagamento', 'Checado por', 'Data da checagem', 'Observação'],
  ...rows.map((r) => [r.number, r.fiscal, r.grupo, r.inspected, r.cnpj, dBR(r.aiDate), r.aiWhat, dBR(r.notificadoEm), '', r.situacao, r.pagamentos, r.valorPago, r.ultimoPagamento, '', '', ''])]

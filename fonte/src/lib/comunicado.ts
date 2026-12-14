/**
 * Texto do Comunicado ao Financeiro (cobrança administrativa de multas), pronto para copiar e colar no SEI (pedido de 14/12/2026).
 * Valor e vencimento da multa não constam na base: são digitados na tela e guardados neste navegador (por processo). Nº do AI e data de emissão
 * podem ser corrigidos na tela quando a base traz mais de um Auto de Infração ou nenhum.
 */
import { REGIONAL } from './config'
import type { CobrancaRow } from './listaCobranca'

export type Ajuste = { valor?: string; venc?: string; ai?: string; emissao?: string }
const kA = () => `fiscflux:cobrancaAjustes:${REGIONAL.sigla}`
export function loadAjustes(): Record<string, Ajuste> { try { const v = JSON.parse(localStorage.getItem(kA()) || '{}'); return v && typeof v === 'object' ? v : {} } catch { return {} } }
export function saveAjuste(number: string, patch: Ajuste) {
  const all = loadAjustes(), cur = { ...all[number], ...patch }
  for (const k of Object.keys(cur) as (keyof Ajuste)[]) if (!String(cur[k] ?? '').trim()) delete cur[k]
  if (Object.keys(cur).length) all[number] = cur; else delete all[number]
  try { localStorage.setItem(kA(), JSON.stringify(all)) } catch { /* sem espaço */ }
}
export const parseValor = (t: string | undefined): number | null => {
  const s = String(t ?? '').replace(/[R$\s]/g, ''); if (!s) return null
  const n = s.includes(',') ? Number(s.replace(/\./g, '').replace(',', '.')) : Number(s)
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null
}
export const validaData = (t: string | undefined) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(t ?? '').trim()); if (!m) return false; const d = new Date(+m[3], +m[2] - 1, +m[1]); return d.getFullYear() === +m[3] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[1] }
export const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export type LinhaComunicado = CobrancaRow & { valor: number | null; venc: string; ai: string; emissao: string; pendencias: string[] }
const dBR = (d: Date | null) => (d ? d.toLocaleDateString('pt-BR') : '')
/** Aplica os ajustes digitados e lista o que ainda impede a linha de ir ao Financeiro. */
export function aplicarAjustes(rows: CobrancaRow[], ajustes: Record<string, Ajuste> = loadAjustes()): LinhaComunicado[] {
  return rows.map((r) => {
    const a = ajustes[r.number] || {}
    const ai = (a.ai ?? r.aiNumber).trim(), emissao = (a.emissao ?? r.aiDateTxt).trim(), valor = parseValor(a.valor ?? r.multaTxt), venc = (a.venc || '').trim()
    const pend: string[] = []
    if (!ai) pend.push('Nº do Auto de Infração')
    else if ((ai.match(/\d+\/\d{4}/g) || []).length > 1) pend.push('mais de um Auto de Infração: informe o que será cobrado')
    if (!emissao) pend.push('data de emissão do AI')
    else if ((emissao.match(/\d{2}\/\d{2}\/\d{4}/g) || []).length > 1) pend.push('mais de uma data de emissão: informe a do AI cobrado')
    if (!valor) pend.push('valor da multa')
    if (!validaData(venc)) pend.push('vencimento da multa (dd/mm/aaaa)')
    if (!r.cnpj) pend.push('CPF/CNPJ')
    if (!r.inspected) pend.push('nome/razão social')
    if (!r.motive) pend.push('tipo de infração')
    return { ...r, ai, emissao, valor, venc, pendencias: pend }
  })
}
export const completas = (l: LinhaComunicado[]) => l.filter((r) => !r.pendencias.length)
export const totalValor = (l: LinhaComunicado[]) => Math.round(l.reduce((s, r) => s + (r.valor || 0), 0) * 100) / 100

export type Campos = { de: string; deCargo: string; para: string; paraCargo: string; registro: string }
const kC = () => `fiscflux:comunicadoCampos:${REGIONAL.sigla}`
export function loadCampos(): Campos {
  const eq = REGIONAL.equipe || [], coord = eq.find((e) => /coordenador/i.test(e.cargo) && /fiscaliza/i.test(e.cargo)) || eq.find((e) => /coordenador/i.test(e.cargo))
  const def: Campos = { de: coord?.nome || '', deCargo: 'Coordenador do Setor de Fiscalização', para: '', paraCargo: 'Coordenador do Setor Administrativo e Financeiro', registro: '' }
  try { return { ...def, ...JSON.parse(localStorage.getItem(kC()) || '{}') } } catch { return def }
}
export const saveCampos = (c: Campos) => { try { localStorage.setItem(kC(), JSON.stringify(c)) } catch { /* ok */ } }

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
/** Cabeçalho + mensagem + tabela + total + assinatura. `cabecalho=false` copia só da mensagem em diante. */
export function comunicadoDoc(rows: LinhaComunicado[], c: Campos, cabecalho = true, today = new Date()): { html: string; text: string } {
  const th = 'border:1px solid #000;padding:3px 5px;text-align:left;font-size:10pt', td = 'border:1px solid #000;padding:3px 5px;font-size:10pt'
  const head = ['Nº do PAF', 'Nome/ Razão Social', 'CPF/ CNPJ', 'Nº Auto de infração', 'Data emissão Auto de infração', 'Valor da Multa (R$)', 'Data Vencimento da Multa', 'Tipo de infração']
  const fmtDoc = (d: string) => d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : d.length === 11 ? d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4') : d
  const cells = rows.map((r) => [r.number, r.inspected, fmtDoc(r.cnpj), r.ai, r.emissao, (r.valor ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), r.venc, r.motive])
  const total = `Total: ${brl(totalValor(rows))}`
  const msg = 'Senhor Coordenador, solicitamos a Cobrança Administrativa da multa aplicada aos Fiscalizados elencados no Relatório abaixo:'
  const sig = [c.de, c.deCargo, c.registro ? `${REGIONAL.sigla} Nº. ${c.registro}` : ''].filter(Boolean)
  const html = (cabecalho ? `<p style="text-align:center"><b>COMUNICAÇÃO INTERNA</b></p><p>DO: ${esc(c.deCargo)}<br>${esc(c.de)}</p><p>PARA: ${esc(c.paraCargo)}<br>${esc(c.para)}</p><p>ASSUNTO: Cobrança Administrativa de Multas dos Processos Administrativos de Fiscalização</p><p>MENSAGEM:</p>` : '')
    + `<p>${msg}</p><table style="border-collapse:collapse;width:100%"><thead><tr>${head.map((h) => `<th style="${th}">${esc(h)}</th>`).join('')}</tr></thead><tbody>${cells.map((r) => `<tr>${r.map((x) => `<td style="${td}">${esc(String(x))}</td>`).join('')}</tr>`).join('')}</tbody></table>`
    + `<p style="text-align:right"><b>${esc(total)}</b></p><p style="text-align:center">${sig.map(esc).join('<br>')}</p>`
  const text = [...(cabecalho ? ['COMUNICAÇÃO INTERNA', '', `DO: ${c.deCargo}`, c.de, '', `PARA: ${c.paraCargo}`, c.para, '', 'ASSUNTO: Cobrança Administrativa de Multas dos Processos Administrativos de Fiscalização', '', 'MENSAGEM:', ''] : []), msg, '', head.join('\t'), ...cells.map((r) => r.join('\t')), '', total, '', ...sig].join('\n')
  void today
  return { html, text }
}

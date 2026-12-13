// @ts-nocheck — montagem do PPTX com pptxgenjs (opções de estilo são objetos literais extensos)
import { merging, newPres } from "./deckHost"
import { addTeamSlide } from "./teamSlide"
import { REGIONAL, deckFooter, sourceNote } from "./config"
import type { InadData, SavedReceipts } from "./recebimentos"

const K = { navy: "0B2545", blue: "13315C", teal: "1B998B", gold: "C8963E", ice: "EEF3F8", line: "C9D6E3", mute: "5C6B7A", white: "FFFFFF", red: "D1495B", green: "0B8A4B" }
const brl = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
const dBR = (d) => (d ? d.toLocaleDateString("pt-BR") : "")
const isoBR = (s) => (s ? s.split("-").reverse().join("/") : "")
const PER_SLIDE = 11

/** Apresentação da Inadimplência PJ: quem pagou e quanto, com a data de carregamento e a data da pesquisa dos recebimentos. */
export async function buildInadDeck(data: InadData, src: { loadedAt: string; generatedAt: string; fileName: string }, opts: { year: number }): Promise<ArrayBuffer> {
  const { default: pptxgen } = await import("pptxgenjs")
  const pres = newPres(pptxgen); pres.layout = "LAYOUT_WIDE"; pres.theme = { headFontFace: "Cambria", bodyFontFace: "Calibri" }
  pres.title = "Inadimplência PJ • Pagamentos " + opts.year; pres.author = REGIONAL.sigla + " — Coordenação de Fiscalização"
  const loaded = new Date(src.loadedAt).toLocaleString("pt-BR"), t = data.totals
  const foot = "Recebimentos: carregados em " + loaded + (src.generatedAt ? " • pesquisa feita em " + src.generatedAt : "")
  pres.defineSlideMaster({ title: "CAPA", background: { color: K.navy } })
  pres.defineSlideMaster({ title: "CONTEUDO", background: { color: K.white }, slideNumber: { x: 12.3, y: 7.05, w: 0.6, h: 0.3, fontFace: "Calibri", fontSize: 10, color: K.mute },
    objects: [{ text: { text: deckFooter(), options: { x: 0.5, y: 7.05, w: 11.5, h: 0.3, fontFace: "Calibri", fontSize: 10, color: K.mute, margin: 0 } } }] })
  const title = (s, kicker, tt) => { s.addText(kicker, { x: 0.5, y: 0.3, w: 12.3, h: 0.3, fontFace: "Calibri", fontSize: 12, bold: true, color: K.teal, margin: 0, charSpacing: 2 })
    s.addText(tt, { x: 0.5, y: 0.6, w: 12.3, h: 0.6, fontFace: "Cambria", fontSize: 28, bold: true, color: K.navy, margin: 0 }) }
  const hdr = (x) => ({ text: x, options: { bold: true, color: K.white, fill: { color: K.blue }, align: "center", valign: "middle", fontFace: "Calibri", fontSize: 11 } })
  const cell = (x, o = {}) => ({ text: String(x), options: Object.assign({ fontFace: "Calibri", fontSize: 11, color: K.navy, align: "center", valign: "middle" }, o) })
  const lbl = (x, o = {}) => cell(x, Object.assign({ align: "left" }, o))
  const tbl = (s, rows, y, colW, rh) => s.addTable(rows, { x: 0.5, y, w: 12.3, colW, rowH: rh, margin: [0, 0.06, 0, 0.06], border: { type: "solid", pt: 0.5, color: K.line }, autoPage: false })
  const pct = (a, b) => (b ? (a / b * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) : "0") + "%"

  let s = pres.addSlide({ masterName: "CAPA" })
  s.addText(REGIONAL.sigla.toUpperCase() + " • COORDENAÇÃO DE FISCALIZAÇÃO", { x: 0.7, y: 1.6, w: 12, h: 0.4, fontFace: "Calibri", fontSize: 14, bold: true, color: K.gold, charSpacing: 3, margin: 0 })
  s.addText("Inadimplência PJ " + opts.year, { x: 0.7, y: 2.2, w: 12, h: 1.1, fontFace: "Cambria", fontSize: 44, bold: true, color: K.white, margin: 0 })
  s.addText("Fiscalizados que realizaram o pagamento e valor pago", { x: 0.7, y: 3.4, w: 12, h: 0.5, fontFace: "Calibri", fontSize: 18, color: "C9D6E3", margin: 0 })

  s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "RESUMO", "Quantos pagaram e quanto")
  const cards = [[String(t.inspected), "Fiscalizados (PJ, " + opts.year + ")", K.blue], [String(t.paid), "Pagaram", K.green], [pct(t.paid, t.inspected), "% que pagou", K.teal], [brl(t.value), "Valor pago", K.gold]]
  cards.forEach(([v, l, c], i) => { const x = 0.5 + i * 3.1
    s.addShape(pres.ShapeType.roundRect, { x, y: 1.6, w: 2.9, h: 1.9, fill: { color: K.ice }, line: { color: K.line, width: 0.75 }, rectRadius: 0.1 })
    s.addShape(pres.ShapeType.rect, { x, y: 1.6, w: 0.09, h: 1.9, fill: { color: c }, line: { color: c, width: 0 } })
    s.addText(v, { x: x + 0.2, y: 1.85, w: 2.6, h: 0.9, fontFace: "Cambria", fontSize: i === 3 ? 26 : 38, bold: true, color: c, margin: 0, valign: "middle" })
    s.addText(l, { x: x + 0.2, y: 2.8, w: 2.6, h: 0.5, fontFace: "Calibri", fontSize: 13, color: K.mute, margin: 0 }) })
  const notPaid = data.records.filter((r) => !r.paidCount)
  s.addText("Fiscalizados com motivo Inadimplência, pessoa jurídica, em processos abertos em " + opts.year + ", cruzados pelo CNPJ com o Relatório de Recebimentos do SISCAF; contam só pagamentos feitos na data de abertura do processo ou depois. " + notPaid.length + " fiscalizados não constam com pagamento na planilha.", { x: 0.5, y: 3.9, w: 12.3, h: 0.9, fontFace: "Calibri", fontSize: 14, color: K.navy, margin: 0, valign: "top" })

  const paid = data.records.filter((r) => r.paidCount).sort((a, b) => b.paidValue - a.paidValue)
  const pages = Math.max(1, Math.ceil(paid.length / PER_SLIDE))
  for (let p = 0; p < pages; p++) {
    s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "QUEM PAGOU", "Fiscalizados que pagaram" + (pages > 1 ? " (" + (p + 1) + "/" + pages + ")" : ""))
    const rows = [[hdr("Fiscalizado"), hdr("Processo(s)"), hdr("Abertura"), hdr("Data do A.I."), hdr("Pagamentos"), hdr("Valor pago"), hdr("Último pagamento"), hdr("Parcelamento")]]
    for (const r of paid.slice(p * PER_SLIDE, p * PER_SLIDE + PER_SLIDE)) rows.push([lbl(r.inspected), cell(r.processes.join(", ")), cell(dBR(r.opened)), cell(dBR(r.aiDate) || "—"), cell(r.paidCount), cell(brl(r.paidValue), { bold: true, color: K.green }), cell(isoBR(r.lastPayment)), cell(r.parcelamento || "—", { fontSize: 9 })])
    if (p === pages - 1) rows.push([lbl("Total", { bold: true, color: K.white, fill: { color: K.navy } }), cell("", { fill: { color: K.navy } }), cell("", { fill: { color: K.navy } }), cell("", { fill: { color: K.navy } }), cell(t.payments, { bold: true, color: K.white, fill: { color: K.navy } }), cell(brl(t.value), { bold: true, color: K.white, fill: { color: K.navy } }), cell("", { fill: { color: K.navy } }), cell("", { fill: { color: K.navy } })])
    tbl(s, rows, 1.4, [2.9, 1.5, 1.1, 1.1, 0.9, 1.4, 1.2, 2.2], 0.42)
  }

  const phases = {}; for (const r of notPaid) phases[r.phase] = (phases[r.phase] || 0) + 1
  const pr = Object.entries(phases).sort((a, b) => b[1] - a[1])
  if (pr.length) { s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "SEM PAGAMENTO", "Quem não pagou, por fase atual do processo")
    tbl(s, [[hdr("Fase atual"), hdr("Fiscalizados")], ...pr.map(([f, c]) => [lbl(f), cell(c)]), [lbl("Total", { bold: true, color: K.white, fill: { color: K.navy } }), cell(notPaid.length, { bold: true, color: K.white, fill: { color: K.navy } })]], 1.5, [8.3, 4], 0.45) }

  if (!merging()) addTeamSlide(pres) // equipe do setor antes da última lâmina (no arquivo único, uma vez no fim)
  s = pres.addSlide({ masterName: "CAPA" })
  s.addText("Obrigado", { x: 0.7, y: 2.8, w: 12, h: 1.2, fontFace: "Cambria", fontSize: 54, bold: true, color: K.white, margin: 0 })
  s.addText(REGIONAL.sigla + " • Coordenação de Fiscalização", { x: 0.7, y: 4.1, w: 12, h: 0.5, fontFace: "Calibri", fontSize: 18, color: K.gold, margin: 0 })
  s.addText(sourceNote((/\d{2}\/\d{2}\/\d{4}/.exec(src.generatedAt)?.[0]) || new Date(src.loadedAt).toLocaleDateString("pt-BR")), { x: 0.7, y: 6.6, w: 11.9, h: 0.4, fontFace: "Calibri", fontSize: 12, color: "C9D6E3", margin: 0 })
  return await pres.write({ outputType: "arraybuffer" })
}

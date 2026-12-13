// @ts-nocheck — montagem do PPTX com pptxgenjs (opções de estilo são objetos literais extensos)
import { merging, newPres } from "./deckHost"
import { addTeamSlide } from "./teamSlide"
import { REGIONAL, deckFooter, sourceNote } from "./config"
import { brDate, pctTxt, registroComparativo, type RegistroData } from "./registroPJ"

const K = { navy: "0B2545", blue: "13315C", teal: "1B998B", gold: "C8963E", ice: "EEF3F8", line: "C9D6E3", mute: "5C6B7A", white: "FFFFFF", green: "0B8A4B" }
const n = (v) => v.toLocaleString("pt-BR")
const first = (s) => (s || "").split(" ")[0]
const PER_SLIDE = 11

/** Apresentação do Registro PJ: PJ registradas por ano e quantas vieram de processo de fiscalização (Falta de Registro de PJ). */
export async function buildRegistroPJDeck(d: RegistroData, opts: { asOf: Date; consolidated?: boolean }): Promise<ArrayBuffer> {
  const { default: pptxgen } = await import("pptxgenjs")
  const pres = newPres(pptxgen); pres.layout = "LAYOUT_WIDE"; pres.theme = { headFontFace: "Cambria", bodyFontFace: "Calibri" }
  pres.title = "Registro PJ proveniente da fiscalização"; pres.author = REGIONAL.sigla + " — Coordenação de Fiscalização"
  const t = d.totals, ys = d.byYear
  pres.defineSlideMaster({ title: "CAPA", background: { color: K.navy } })
  pres.defineSlideMaster({ title: "CONTEUDO", background: { color: K.white }, slideNumber: { x: 12.3, y: 7.05, w: 0.6, h: 0.3, fontFace: "Calibri", fontSize: 10, color: K.mute },
    objects: [{ text: { text: deckFooter(opts.asOf), options: { x: 0.5, y: 7.05, w: 11.5, h: 0.3, fontFace: "Calibri", fontSize: 10, color: K.mute, margin: 0 } } }] })
  const title = (s, kicker, tt) => { s.addText(kicker, { x: 0.5, y: 0.3, w: 12.3, h: 0.3, fontFace: "Calibri", fontSize: 12, bold: true, color: K.teal, margin: 0, charSpacing: 2 })
    s.addText(tt, { x: 0.5, y: 0.6, w: 12.3, h: 0.6, fontFace: "Cambria", fontSize: 28, bold: true, color: K.navy, margin: 0 }) }
  const hdr = (x) => ({ text: x, options: { bold: true, color: K.white, fill: { color: K.blue }, align: "center", valign: "middle", fontFace: "Calibri", fontSize: 11 } })
  const cell = (x, o = {}) => ({ text: String(x), options: Object.assign({ fontFace: "Calibri", fontSize: 11, color: K.navy, align: "center", valign: "middle" }, o) })
  const lbl = (x, o = {}) => cell(x, Object.assign({ align: "left" }, o))
  const TOT = { bold: true, color: K.white, fill: { color: K.navy } }
  const tbl = (s, rows, x, y, w, colW, rh) => s.addTable(rows, { x, y, w, colW, rowH: rh, margin: [0, 0.06, 0, 0.06], border: { type: "solid", pt: 0.5, color: K.line }, autoPage: false })
  const period = ys.length ? (ys[0].year === ys[ys.length - 1].year ? String(ys[0].year) : ys[0].year + " a " + ys[ys.length - 1].year) : ""

  // Capa do Registro PJ: fora da Consolidada (pedido de 13/12/2026, slide 18)
  let s: any = null
  if (!opts.consolidated) {
  s = pres.addSlide({ masterName: "CAPA" })
  s.addText(REGIONAL.sigla.toUpperCase() + " • COORDENAÇÃO DE FISCALIZAÇÃO", { x: 0.7, y: 1.6, w: 12, h: 0.4, fontFace: "Calibri", fontSize: 14, bold: true, color: K.gold, charSpacing: 3, margin: 0 })
  s.addText("Registro PJ", { x: 0.7, y: 2.2, w: 12, h: 1.1, fontFace: "Cambria", fontSize: 44, bold: true, color: K.white, margin: 0 })
  s.addText("Pessoas jurídicas registradas a partir de processo de fiscalização (Falta de Registro de PJ) • " + period, { x: 0.7, y: 3.4, w: 12, h: 0.8, fontFace: "Calibri", fontSize: 18, color: "C9D6E3", margin: 0 })
  s.addNotes("Registro de pessoas jurídicas proveniente de processos de fiscalização, " + period + ".")
  }

  s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "RESUMO", n(t.fromFisc) + " PJ registradas vieram da fiscalização")
  const cards = [[n(t.opened), "Processos abertos (" + period + ")", K.blue], [n(t.fromFisc), "PJ registradas vindas por processos de Fiscalização", K.green], [pctTxt(t.fromFisc, t.opened), "% registrados", K.teal]]
  cards.forEach(([v, l, c], i) => { const x = 0.5 + i * 4.15
    s.addShape(pres.ShapeType.roundRect, { x, y: 1.6, w: 3.95, h: 1.9, fill: { color: K.ice }, line: { color: K.line, width: 0.75 }, rectRadius: 0.1 })
    s.addShape(pres.ShapeType.rect, { x, y: 1.6, w: 0.09, h: 1.9, fill: { color: c }, line: { color: c, width: 0 } })
    s.addText(v, { x: x + 0.2, y: 1.85, w: 3.6, h: 0.9, fontFace: "Cambria", fontSize: 38, bold: true, color: c, margin: 0, valign: "middle" })
    s.addText(l, { x: x + 0.2, y: 2.8, w: 3.6, h: 0.6, fontFace: "Calibri", fontSize: 13, color: K.mute, margin: 0 }) })
  s.addText("Cruzamento pelo CNPJ (ou pela raiz, matriz/filial) entre a relação de PJ registradas e os processos de fiscalização Falta de Registro de PJ da base carregada. Conta quando o processo foi aberto até a data do requerimento do registro. Só processos abertos por esse motivo, nos anos da base. " + n(t.principal) + " inscrições principais e " + n(t.secundario) + " secundárias.", { x: 0.5, y: 3.9, w: 12.3, h: 1.2, fontFace: "Calibri", fontSize: 14, color: K.navy, margin: 0, valign: "top" })
  s.addNotes("De " + period + ", " + n(t.opened) + " processos abertos e " + n(t.fromFisc) + " PJ registradas a partir deles (" + pctTxt(t.fromFisc, t.opened) + ").")

  s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "POR ANO", "Processos abertos e PJ registradas, por ano")
  tbl(s, [[hdr("Ano"), hdr("Processos abertos"), hdr("PJ registradas no ano"), hdr("%")], ...ys.flatMap((y) => [[cell(y.year), cell(n(y.opened)), cell(n(y.fromFisc), { bold: true, color: K.green }), cell(pctTxt(y.fromFisc, y.opened))], ...(y.ia && y.fiscais ? [["Projeto IA", y.ia], ["Fiscais", y.fiscais]].map(([l, v]) => { const o = { fontSize: 10, color: K.mute }; return [lbl("   " + l, o), cell(n(v.opened), o), cell(n(v.fromFisc), o), cell(pctTxt(v.fromFisc, v.opened), o)] }) : [])]),
    [cell("Total", TOT), cell(n(t.opened), TOT), cell(n(t.fromFisc), TOT), cell(pctTxt(t.fromFisc, t.opened), TOT)]], 0.5, 1.5, 5.6, [1.1, 1.6, 1.6, 1.3], ys.some((y) => y.ia) ? 0.34 : 0.42)
  s.addChart(pres.charts.BAR, [{ name: "De fiscalização", labels: ys.map((y) => String(y.year)), values: ys.map((y) => y.fromFisc) }], { x: 6.5, y: 1.4, w: 6.3, h: 4.6, barDir: "col", chartColors: [K.teal], showValue: true, dataLabelPosition: "outEnd", dataLabelColor: K.navy, dataLabelFontSize: 12, dataLabelFontFace: "Calibri", catAxisLabelColor: K.navy, catAxisLabelFontSize: 12, catAxisLabelFontFace: "Calibri", valAxisHidden: true, valGridLine: { style: "none" }, showLegend: false, barGapWidthPct: 60, showTitle: true, title: "PJ registradas vindas por processos de Fiscalização", titleFontSize: 13, titleColor: K.navy })
  s.addText("Processos abertos: só Falta de Registro de PJ, pelo ano do número do processo. PJ registradas: pelo ano da inscrição, vindas de processo de fiscalização. Só os anos da base carregada.", { x: 0.5, y: 6.35, w: 12.3, h: 0.45, fontFace: "Calibri", fontSize: 11, color: K.mute, margin: 0 })
  s.addNotes("Por ano: " + ys.map((y) => y.year + ", " + n(y.fromFisc) + " de " + n(y.opened) + (y.ia && y.fiscais ? " (Projeto IA " + n(y.ia.fromFisc) + " de " + n(y.ia.opened) + "; fiscais " + n(y.fiscais.fromFisc) + " de " + n(y.fiscais.opened) + ")" : "")).join("; ") + ".")

  // Comparativo com o total de registros do regional (pedido de 11/12/2026)
  const cmp = registroComparativo(d)
  if (cmp) {
    s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "COMPARATIVO COM O TOTAL", "Registros de PJ no " + REGIONAL.sigla + " × vindos da fiscalização")
    tbl(s, [[hdr("Ano"), hdr("Total no " + REGIONAL.sigla), hdr("Da fiscalização"), hdr("Demais"), hdr("%")], ...cmp.rows.map((r) => [cell(r.year), cell(n(r.registered)), cell(n(r.fromFisc), { bold: true, color: K.green }), cell(n(r.others)), cell(r.pct, { bold: true })]),
      [cell("Total", TOT), cell(n(cmp.total.registered), TOT), cell(n(cmp.total.fromFisc), TOT), cell(n(cmp.total.others), TOT), cell(cmp.total.pct, TOT)]], 0.5, 1.5, 5.9, [0.9, 1.5, 1.4, 1.1, 1.0], 0.42)
    s.addChart(pres.charts.BAR, [{ name: "Total de registros", labels: cmp.rows.map((r) => String(r.year)), values: cmp.rows.map((r) => r.registered) }, { name: "Da fiscalização", labels: cmp.rows.map((r) => String(r.year)), values: cmp.rows.map((r) => r.fromFisc) }], { x: 6.7, y: 1.4, w: 6.1, h: 4.6, barDir: "col", chartColors: ["9FB3C8", K.teal], showValue: true, dataLabelPosition: "outEnd", dataLabelColor: K.navy, dataLabelFontSize: 11, dataLabelFontFace: "Calibri", catAxisLabelColor: K.navy, catAxisLabelFontSize: 12, catAxisLabelFontFace: "Calibri", valAxisHidden: true, valGridLine: { style: "none" }, showLegend: true, legendPos: "b", legendFontSize: 11, barGapWidthPct: 60 })
    s.addText("Total = todas as PJ da relação do SISCAF com inscrição no ano (principais e filiais), de " + cmp.from + " a " + cmp.to + ". Da fiscalização = vindas de processo de Falta de Registro de PJ.", { x: 0.5, y: 6.35, w: 12.3, h: 0.45, fontFace: "Calibri", fontSize: 11, color: K.mute, margin: 0 })
    s.addNotes("Do total de PJ registradas no " + REGIONAL.sigla + ", vieram da fiscalização: " + cmp.rows.map((r) => r.year + ", " + n(r.fromFisc) + " de " + n(r.registered) + " (" + r.pct + ")").join("; ") + ". No período, " + n(cmp.total.fromFisc) + " de " + n(cmp.total.registered) + " (" + cmp.total.pct + ").")
  }

  // Consolidada: sem as lâminas por fiscal e da lista de empresas (pedido de 10/12/2026)
  if (d.byFiscal.length && !opts.consolidated) {
    s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "POR FISCAL", "Fiscal do processo que levou ao registro")
    tbl(s, [[hdr("Fiscal"), hdr("PJ registradas"), hdr("% do total")], ...d.byFiscal.map((f) => [lbl(f.fiscal), cell(n(f.total)), cell(pctTxt(f.total, t.fromFisc))]), [lbl("Total", TOT), cell(n(t.fromFisc), TOT), cell("100,0%", TOT)]], 0.5, 1.5, 8.5, [5, 1.9, 1.6], 0.42)
    s.addNotes("Por fiscal: " + d.byFiscal.map((f) => first(f.fiscal) + ", " + n(f.total)).join("; ") + ".")
  }

  const list = d.records.filter((r) => r.process)
  const pages = opts.consolidated ? 0 : Math.ceil(list.length / PER_SLIDE)
  for (let p = 0; p < pages; p++) {
    s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "EMPRESAS", "PJ registradas após a fiscalização" + (pages > 1 ? " (" + (p + 1) + "/" + pages + ")" : ""))
    const rows = [[hdr("Empresa"), hdr("Registro"), hdr("Data do registro"), hdr("Processo"), hdr("Abertura"), hdr("Fiscal")]]
    for (const r of list.slice(p * PER_SLIDE, p * PER_SLIDE + PER_SLIDE)) rows.push([lbl(r.name), cell(r.number), cell(brDate(r.inscricao)), cell(r.process.number), cell(brDate(r.process.opened)), cell(first(r.process.fiscal))])
    tbl(s, rows, 0.5, 1.4, 12.3, [4.6, 1.2, 1.5, 1.5, 1.5, 2.0], 0.42)
  }

  if (!merging()) addTeamSlide(pres) // equipe do setor antes da última lâmina (no arquivo único, uma vez no fim)
  s = pres.addSlide({ masterName: "CAPA" })
  s.addText("Obrigado", { x: 0.7, y: 2.8, w: 12, h: 1.2, fontFace: "Cambria", fontSize: 54, bold: true, color: K.white, margin: 0 })
  s.addText(REGIONAL.sigla + " • Coordenação de Fiscalização", { x: 0.7, y: 4.1, w: 12, h: 0.5, fontFace: "Calibri", fontSize: 18, color: K.gold, margin: 0 })
  s.addText(sourceNote(opts.asOf.toLocaleDateString("pt-BR")), { x: 0.7, y: 6.6, w: 11.9, h: 0.4, fontFace: "Calibri", fontSize: 12, color: "C9D6E3", margin: 0 })
  return await pres.write({ outputType: "arraybuffer" })
}

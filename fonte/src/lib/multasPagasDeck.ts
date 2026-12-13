// @ts-nocheck — montagem do PPTX com pptxgenjs (opções de estilo são objetos literais extensos)
import { merging, newPres } from "./deckHost"
import { addTeamSlide } from "./teamSlide"
import { REGIONAL, deckFooter, sourceNote } from "./config"

const K = { navy: "0B2545", blue: "13315C", teal: "1B998B", gold: "C8963E", ice: "EEF3F8", line: "C9D6E3", mute: "5C6B7A", white: "FFFFFF", orange: "B45309", green: "0B8A4B", red: "B42318" }
const brl = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
const n = (v) => v.toLocaleString("pt-BR")
const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"]

/** Apresentação das multas pagas: resumo, quem pagou (empresas × pessoas físicas), pagas por mês e geradas × pagas no ano. */
export async function buildMultasPagasDeck(d: { year: number; period?: string; perYear?; months; total; payers; gen; byYear; prev; source: string; byCity?; installments?; cobranca? }, opts: { consolidated?: boolean } = {}): Promise<ArrayBuffer> {
  const ALL = d.year === 0, Y = ALL ? d.period : String(d.year)
  const { default: pptxgen } = await import("pptxgenjs")
  const pres = newPres(pptxgen); pres.layout = "LAYOUT_WIDE"; pres.theme = { headFontFace: "Cambria", bodyFontFace: "Calibri" }
  pres.title = "Multas pagas " + Y; pres.author = REGIONAL.sigla + " — Coordenação de Fiscalização"
  pres.defineSlideMaster({ title: "CAPA", background: { color: K.navy } })
  pres.defineSlideMaster({ title: "CONTEUDO", background: { color: K.white }, slideNumber: { x: 12.3, y: 7.05, w: 0.6, h: 0.3, fontFace: "Calibri", fontSize: 10, color: K.mute },
    objects: [{ text: { text: deckFooter(), options: { x: 0.5, y: 7.05, w: 11.5, h: 0.3, fontFace: "Calibri", fontSize: 10, color: K.mute, margin: 0 } } }] })
  const title = (s, kicker, tt) => { s.addText(kicker, { x: 0.5, y: 0.3, w: 12.3, h: 0.3, fontFace: "Calibri", fontSize: 12, bold: true, color: K.teal, margin: 0, charSpacing: 2 })
    s.addText(tt, { x: 0.5, y: 0.6, w: 12.3, h: 0.6, fontFace: "Cambria", fontSize: 28, bold: true, color: K.navy, margin: 0 }) }
  const hdr = (x) => ({ text: x, options: { bold: true, color: K.white, fill: { color: K.blue }, align: "center", valign: "middle", fontFace: "Calibri", fontSize: 11 } })
  const cell = (x, o = {}) => ({ text: String(x), options: Object.assign({ fontFace: "Calibri", fontSize: 11, color: K.navy, align: "center", valign: "middle" }, o) })
  const TOT = { bold: true, color: K.white, fill: { color: K.navy } }
  const note = (s, t, y = 6.35) => s.addText(t, { x: 0.5, y, w: 12.3, h: 0.6, fontFace: "Calibri", fontSize: 11, color: K.mute, margin: 0, valign: "top" })
  const P = d.payers

  let s = pres.addSlide({ masterName: "CAPA" })
  s.addText(REGIONAL.sigla.toUpperCase() + " • COORDENAÇÃO DE FISCALIZAÇÃO", { x: 0.7, y: 1.6, w: 12, h: 0.4, fontFace: "Calibri", fontSize: 14, bold: true, color: K.gold, charSpacing: 3, margin: 0 })
  s.addText("Multas pagas " + Y, { x: 0.7, y: 2.2, w: 12, h: 1.1, fontFace: "Cambria", fontSize: 44, bold: true, color: K.white, margin: 0 })
  s.addText(ALL ? "Todos os anos da amostra: quem pagou, mês a mês, geradas × pagas e comparativo anual" : "Quem pagou, geradas × pagas no ano e comparativos", { x: 0.7, y: 3.4, w: 12, h: 0.5, fontFace: "Calibri", fontSize: 18, color: "C9D6E3", margin: 0 })

  const var_ = (a, b) => (b ? ((a - b) / b * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1, signDisplay: "exceptZero" }) + "%" : "—")
  const signColor = (a, b) => (a > b ? K.green : a < b ? K.red : K.navy)
  const kpis = (s, cards, y = 1.45) => cards.forEach(([v, l, c], i) => { const w = (12.3 - 0.2 * (cards.length - 1)) / cards.length, x = 0.5 + i * (w + 0.2)
    s.addShape(pres.ShapeType.roundRect, { x, y, w, h: 1.35, fill: { color: K.ice }, line: { color: K.line, width: 0.75 }, rectRadius: 0.1 })
    s.addShape(pres.ShapeType.rect, { x, y, w: 0.09, h: 1.35, fill: { color: c }, line: { color: c, width: 0 } })
    s.addText(v, { x: x + 0.22, y: y + 0.12, w: w - 0.35, h: 0.7, fontFace: "Cambria", fontSize: String(v).length > 9 ? 22 : 32, bold: true, color: c, margin: 0, valign: "middle", fit: "shrink" })
    s.addText(l, { x: x + 0.22, y: y + 0.85, w: w - 0.35, h: 0.4, fontFace: "Calibri", fontSize: 12, color: K.mute, margin: 0 }) })
  const sh = (v) => brl(v).replace("R$", "").trim()
  if (ALL) {
    const PY = d.perYear, last = PY[PY.length - 1]?.year
    // RESUMO DO PERÍODO
    s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "RESUMO " + Y, brl(d.total.value) + " em multas pagas de " + Y)
    kpis(s, [[n(P.total), "Pagadores distintos (CPF/CNPJ)", K.blue], [n(P.empresas), "Empresas (CNPJ)", K.teal], [n(P.pessoas), "Pessoas físicas (CPF)", K.gold], [brl(d.total.value), "Valor recebido no período", K.green]])
    const t1 = [["Ano", "Pagadores", "Empresas", "Pessoas físicas", "Pagamentos", "Valor pago", "Var. ano ant."].map(hdr)]
    PY.forEach((p, i) => { const p0 = PY[i - 1]; t1.push([cell(String(p.year), { bold: true }), cell(n(p.payers.total)), cell(n(p.payers.empresas)), cell(n(p.payers.pessoas)), cell(n(p.total.payments)), cell(brl(p.total.value), { bold: true }), cell(p0 ? var_(p.total.value, p0.total.value) : "—", p0 ? { bold: true, color: signColor(p.total.value, p0.total.value) } : {})]) })
    t1.push([cell("Total", TOT), cell(n(P.total), TOT), cell(n(P.empresas), TOT), cell(n(P.pessoas), TOT), cell(n(d.total.payments), TOT), cell(brl(d.total.value), TOT), cell("", TOT)])
    s.addTable(t1, { x: 0.5, y: 3.05, w: 12.3, colW: [1.3, 1.6, 1.6, 1.7, 1.6, 2.6, 1.9], rowH: 0.33, margin: [0, 0.06, 0, 0.06], border: { type: "solid", pt: 0.5, color: K.line } })
    note(s, "Pagadores: CPF/CNPJ distintos (no total, cada um conta uma vez no período). Empresas: CNPJ pela raiz (matriz e filiais = 1). Estornos não entram." + (last === new Date().getFullYear() ? " " + last + " ainda em andamento." : ""), 6.35)

    // MÊS A MÊS, TODOS OS ANOS
    const COLS = [K.line, "9DB4CC", K.gold, "6C8EAD", K.blue, K.teal, K.green, K.orange]
    s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "MÊS A MÊS", "Valor pago por mês — " + Y)
    s.addChart(pres.charts.LINE, PY.map((p) => ({ name: String(p.year), labels: MONTHS, values: p.months.map((m) => m.value) })),
      { x: 0.5, y: 1.3, w: 12.3, h: 2.35, chartColors: PY.map((_, i) => COLS[(COLS.length - PY.length + i) % COLS.length]), lineSize: 2, lineDataSymbolSize: 5, showLegend: true, legendPos: "r", legendFontSize: 11, valAxisLabelFontSize: 9, valAxisLabelFormatCode: '#,##0', valGridLine: { color: "E5EAF1", size: 0.5 }, catAxisLabelFontSize: 10 })
    const t2 = [[hdr("Ano"), ...MONTHS.map(hdr), hdr("Total")]]
    PY.forEach((p) => t2.push([cell(String(p.year), { bold: true, fontSize: 9 }), ...p.months.map((m) => cell(m.value ? sh(m.value) : "—", { fontSize: 8 })), cell(sh(p.total.value), { fontSize: 8, bold: true })]))
    s.addTable(t2, { x: 0.5, y: 3.8, w: 12.3, colW: [0.75, ...MONTHS.map(() => 0.835), 1.53], rowH: 0.28, margin: [0, 0.02, 0, 0.02], border: { type: "solid", pt: 0.5, color: K.line } })
    note(s, "Valores em R$ pela data do pagamento." + (last === new Date().getFullYear() ? " " + last + " ainda em andamento: os meses que faltam aparecem com —." : ""), 6.45)

    // GERADAS × PAGAS POR ANO
    const pct = (x) => (x.generated ? (x.paid / x.generated * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%" : "—")
    s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "GERADAS × PAGAS", "Multas geradas e pagas no mesmo ano — " + Y)
    // Consolidada: sem a coluna "Só pelo andamento" (pedido de 10/12/2026)
    const noBase = !!opts.consolidated, cut = (row) => (noBase ? row.filter((_, i) => i !== 5) : row)
    const t3 = [cut(["Ano", "Geradas", "Pagas no ano", "Quitadas", "Pagamento incompleto", "Só pelo andamento", "% pagas", "Valor pago"]).map(hdr)]
    PY.forEach((p) => { const x = p.gen; t3.push(cut([cell(String(p.year), { bold: true }), cell(n(x.generated)), cell(n(x.paid), { bold: true }), cell(n(x.complete)), cell(n(x.incomplete), x.incomplete ? { bold: true, color: K.orange } : {}), cell(n(x.byBaseOnly)), cell(pct(x)), cell(brl(x.value))])) })
    const G = d.gen.total
    t3.push(cut([cell("Total", TOT), cell(n(G.generated), TOT), cell(n(G.paid), TOT), cell(n(G.complete), TOT), cell(n(G.incomplete), TOT), cell(n(G.byBaseOnly), TOT), cell(pct(G), TOT), cell(brl(G.value), TOT)]))
    s.addTable(t3, { x: 0.5, y: 1.45, w: 12.3, colW: noBase ? [1.5, 1.6, 1.8, 1.6, 2.2, 1.4, 2.2] : [1.3, 1.4, 1.5, 1.3, 2.0, 1.7, 1.2, 1.9], rowH: 0.42, margin: [0, 0.06, 0, 0.06], border: { type: "solid", pt: 0.5, color: K.line } })
    note(s, "Geradas: processos com o primeiro Auto de Infração no ano (base de andamentos). Pagas no ano: o CNPJ/CPF pagou no mesmo ano multa daquele ano (relatório de recebimentos) ou o processo tem \"MULTA PAGA\" no ano. Quitada: parcela única, última ou cartão de crédito. Incompleto: boleto em andamento.", 5.75)
  } else {
  s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "RESUMO " + d.year, n(P.total) + " pagadores: " + n(P.empresas) + " empresas e " + n(P.pessoas) + " pessoas físicas")
  const cards = [[n(P.empresas), "Empresas (CNPJ)", K.blue], [n(P.pessoas), "Pessoas físicas (CPF)", K.teal], [n(d.total.payments), "Pagamentos (parcelas)", K.gold], [brl(d.total.value), "Valor recebido", K.green]]
  cards.forEach(([v, l, c], i) => { const x = 0.5 + i * 3.1
    s.addShape(pres.ShapeType.roundRect, { x, y: 1.6, w: 2.9, h: 1.9, fill: { color: K.ice }, line: { color: K.line, width: 0.75 }, rectRadius: 0.1 })
    s.addShape(pres.ShapeType.rect, { x, y: 1.6, w: 0.09, h: 1.9, fill: { color: c }, line: { color: c, width: 0 } })
    s.addText(v, { x: x + 0.2, y: 1.85, w: 2.6, h: 0.9, fontFace: "Cambria", fontSize: i === 3 ? 24 : 38, bold: true, color: c, margin: 0, valign: "middle" })
    s.addText(l, { x: x + 0.2, y: 2.8, w: 2.6, h: 0.5, fontFace: "Calibri", fontSize: 13, color: K.mute, margin: 0 }) })
  const G = d.gen.total
  s.addText([{ text: "Multas geradas em " + d.year + " e pagas no ano: ", options: { bold: true } }, { text: n(G.paid) + " de " + n(G.generated) + " (" + (G.generated ? (G.paid / G.generated * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) : "0") + "%), " + n(G.complete) + " quitadas e " + n(G.incomplete) + " com pagamento incompleto (parcelado)." }],
    { x: 0.5, y: 3.9, w: 12.3, h: 0.6, fontFace: "Calibri", fontSize: 16, color: K.navy, margin: 0 })
  note(s, "Empresas: CNPJ agrupado pela raiz (matriz e filiais contam como uma empresa). Cada pagador conta uma vez no ano, mesmo pagando várias parcelas. Estornos não entram.", 4.8)

  s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "GERADAS × PAGAS", "Multas geradas em " + d.year + " e pagas em " + d.year)
  const pct = (x) => (x.generated ? (x.paid / x.generated * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%" : "—")
  const gr = [["Tipo de processo", "Geradas", "Pagas", "Quitadas", "Pagamento incompleto", "Só pelo andamento", "% pagas", "Valor pago"].map(hdr)]
  for (const x of d.gen.rows) gr.push([cell(x.label, { align: "left" }), cell(n(x.generated)), cell(n(x.paid), { bold: true }), cell(n(x.complete)), cell(n(x.incomplete), x.incomplete ? { bold: true, color: K.orange } : {}), cell(n(x.byBaseOnly)), cell(pct(x)), cell(brl(x.value))])
  gr.push([cell("Total", { ...TOT, align: "left" }), cell(n(G.generated), TOT), cell(n(G.paid), TOT), cell(n(G.complete), TOT), cell(n(G.incomplete), TOT), cell(n(G.byBaseOnly), TOT), cell(pct(G), TOT), cell(brl(G.value), TOT)])
  s.addTable(gr, { x: 0.5, y: 1.45, w: 12.3, colW: [2.6, 1.2, 1.2, 1.2, 1.8, 1.5, 1.1, 1.7], rowH: 0.42, margin: [0, 0.06, 0, 0.06], border: { type: "solid", pt: 0.5, color: K.line } })
  note(s, "Geradas: processos com o primeiro Auto de Infração em " + d.year + " (base de andamentos). Pagas: o CNPJ/CPF pagou em " + d.year + " multa lançada em " + d.year + " (relatório de recebimentos) ou o processo tem \"MULTA PAGA\" em " + d.year + ". Quitada: parcela única, última parcela ou cartão de crédito. Incompleto: boleto em andamento; valor parcial.", 5.6)

  // Mês a mês: ano filtrado × ano anterior (só se o ano anterior faz parte da amostra)
  if (d.prev) {
    const py = d.year - 1, pm = d.prev.months
    s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "MÊS A MÊS", "Valor pago: " + d.year + " × " + py)
    s.addChart(pres.charts.BAR, [{ name: String(py), labels: MONTHS, values: pm.map((m) => m.value) }, { name: String(d.year), labels: MONTHS, values: d.months.map((m) => m.value) }],
      { x: 0.5, y: 1.3, w: 12.3, h: 2.3, barDir: "col", barGrouping: "clustered", chartColors: [K.line, K.teal], showLegend: true, legendPos: "t", legendFontSize: 11, valAxisHidden: true, valGridLine: { style: "none" }, catAxisLabelFontSize: 11, barGapWidthPct: 50 })
    const rr = [[hdr("Mês"), ...MONTHS.map(hdr), hdr("Total")]]
    rr.push([cell(String(py), { align: "left" }), ...pm.map((m) => cell(brl(m.value).replace("R$", "").trim(), { fontSize: 9 })), cell(brl(d.prev.total.value).replace("R$", "").trim(), { fontSize: 9, bold: true })])
    rr.push([cell(String(d.year), { align: "left", bold: true }), ...d.months.map((m) => cell(brl(m.value).replace("R$", "").trim(), { fontSize: 9, bold: true })), cell(brl(d.total.value).replace("R$", "").trim(), { fontSize: 9, bold: true })])
    rr.push([cell("Variação", { align: "left" }), ...d.months.map((m, i) => cell(var_(m.value, pm[i].value), { fontSize: 9, bold: true, color: signColor(m.value, pm[i].value) })), cell(var_(d.total.value, d.prev.total.value), { fontSize: 9, bold: true, color: signColor(d.total.value, d.prev.total.value) })])
    rr.push([cell("Pagadores " + py, { align: "left", fontSize: 9 }), ...pm.map((m) => cell(m.cnpjs, { fontSize: 9 })), cell(d.prev.total.cnpjs, { fontSize: 9 })])
    rr.push([cell("Pagadores " + d.year, { align: "left", fontSize: 9 }), ...d.months.map((m) => cell(m.cnpjs, { fontSize: 9 })), cell(d.total.cnpjs, { fontSize: 9 })])
    s.addTable(rr, { x: 0.5, y: 3.75, w: 12.3, colW: [1.55, ...MONTHS.map(() => 0.81), 1.03], rowH: 0.32, margin: [0, 0.03, 0, 0.03], border: { type: "solid", pt: 0.5, color: K.line } })
    note(s, "Valores em R$ pela data do pagamento. Variação = " + d.year + " sobre " + py + " no mesmo mês." + (d.year === new Date().getFullYear() ? " " + d.year + " ainda em andamento: os meses que faltam aparecem zerados." : ""), 6.0)
  }

  }

  // Por município: 20 maiores pelo valor pago
  if (d.byCity && d.byCity.top.length) {
    const C = d.byCity, sm = (x, o = {}) => cell(x, Object.assign({ fontSize: 9 }, o)), sh = (x) => ({ text: x, options: { bold: true, color: K.white, fill: { color: K.blue }, align: "center", valign: "middle", fontFace: "Calibri", fontSize: 9 } })
    s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "POR MUNICÍPIO", "Multas pagas por município — 20 maiores (" + Y + ")")
    const pct = (v) => (C.total.value ? (v / C.total.value * 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + "%" : "—")
    const t = [[sh("#"), sh("Município"), sh("Pagadores"), sh("Pagamentos"), sh("Valor pago"), sh("% do valor")]]
    C.top.forEach((r, i) => t.push([sm(i + 1), sm(r.city, { align: "left", bold: true }), sm(n(r.payers)), sm(n(r.payments)), sm(brl(r.value), { bold: true }), sm(pct(r.value))]))
    for (const r of [C.others, C.noCity, C.noProcess].filter(Boolean)) t.push([sm(""), sm(r.city, { align: "left" }), sm(n(r.payers)), sm(n(r.payments)), sm(brl(r.value)), sm(pct(r.value))])
    t.push([sm("", TOT), sm("Total (" + n(C.cities) + " municípios)", Object.assign({}, TOT, { align: "left", fontSize: 9 })), sm(n(C.total.payers), TOT), sm(n(C.total.payments), TOT), sm(brl(C.total.value), TOT), sm("100,0%", TOT)])
    s.addTable(t, { x: 0.5, y: 1.3, w: 12.3, colW: [0.5, 4.6, 1.6, 1.6, 2.4, 1.6], rowH: Math.min(0.24, 5.0 / t.length), margin: [0, 0.05, 0, 0.05], border: { type: "solid", pt: 0.5, color: K.line } })
    note(s, "Município do processo autuado ligado ao pagamento (mesmo cruzamento do quadro por fiscal). Pagadores = CPF/CNPJ distintos. Sem processo na base: pagador sem processo com Auto de Infração na planilha.", 6.5)
  }

  // Parcelamentos: boleto só o recebido; cartão de crédito considerado pago
  if (d.installments && d.installments.total.plans) {
    const I = d.installments, sh = (x) => hdr(x)
    s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "PARCELAMENTOS", "Multas pagas por forma de pagamento (" + Y + ")")
    const t = [["Forma de pagamento", "Pagadores", "Multas", "Parcelas recebidas", "Valor recebido", "A creditar no cartão", "Considerado pago"].map(sh)]
    for (const r of [...I.rows, I.total]) { const o = r.label === "Total" ? TOT : {}; t.push([cell(r.label, Object.assign({ align: "left", bold: true }, o)), cell(n(r.payers), o), cell(n(r.plans), o), cell(n(r.parcels), o), cell(brl(r.value), o), cell(r.cardToReceive ? brl(r.cardToReceive) : "—", o), cell(brl(Math.round((r.value + r.cardToReceive) * 100) / 100), Object.assign({ bold: true }, o))]) }
    s.addTable(t, { x: 0.5, y: 1.5, w: 12.3, colW: [4.1, 1.2, 1.1, 1.5, 1.5, 1.5, 1.4], rowH: 0.5, margin: [0, 0.05, 0, 0.05], border: { type: "solid", pt: 0.5, color: K.line } })
    note(s, "Boleto: só as parcelas já recebidas (ex.: 3 de 10). Cartão de crédito parcelado: considerado pago; parcelas ainda não creditadas estimadas pela média do parcelamento.", 5.6)
  }

  // Multas PJ encaminhadas para cobrança (CIs ao Financeiro informadas na aba; pedido de 10/12/2026)
  if (d.cobranca && d.cobranca.list.length) {
    const C = d.cobranca
    s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "ENCAMINHADO PARA COBRANÇA", "Multas PJ encaminhadas para cobrança em " + C.year + ": " + brl(C.total))
    const t = [[hdr("Encaminhamento"), hdr("Data do envio"), hdr("Valor")]]
    for (const c of C.list) t.push([cell(c.text, { align: "left" }), cell(c.date.split("-").reverse().join("/"), { align: "center" }), cell(c.value < 0 ? "(" + brl(-c.value) + ")" : brl(c.value), c.value < 0 ? { color: "B42318" } : {})])
    t.push([cell("Total encaminhado para cobrança em " + C.year, Object.assign({ align: "left" }, TOT)), cell("", TOT), cell(brl(C.total), TOT)])
    s.addTable(t, { x: 0.5, y: 1.3, w: 12.3, colW: [8.1, 1.8, 2.4], rowH: Math.min(0.3, 5.1 / t.length), margin: [0, 0.05, 0, 0.05], border: { type: "solid", pt: 0.5, color: K.line } })
    note(s, "Comunicações internas (CI) ao Financeiro informadas pela coordenação. Valor entre parênteses = retirada da execução fiscal (diminui o total)." + (C.removed ? " Enviado " + brl(C.sent) + "; retiradas " + brl(-C.removed) + "." : ""), 6.5)
  }

  // Encaminhado para cobrança nos últimos 3 anos (pedido de 12/12/2026)
  if (d.cobranca && d.cobranca.list.length && d.cobranca.anos) cobrancaAnosSlide(pres, d.cobranca.anos, { title, hdr, cell, TOT, note, K, brl, n })

  // Comparativo de todos os anos da amostra
  if (d.byYear.length > 1 && !opts.consolidated) { // fora da Consolidada (pedido de 10/12/2026)
    s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "COMPARATIVO ANUAL", "Pagamentos de multas por ano (" + d.byYear[0].year + "–" + d.byYear[d.byYear.length - 1].year + ")")
    s.addChart(pres.charts.BAR, [{ name: "Valor pago", labels: d.byYear.map((y) => String(y.year)), values: d.byYear.map((y) => y.value) }],
      { x: 0.5, y: 1.35, w: 6.3, h: 4.6, barDir: "col", chartColors: [K.teal], showValue: true, dataLabelFormatCode: '"R$" #,##0', dataLabelFontSize: 10, dataLabelColor: K.navy, dataLabelPosition: "outEnd", valAxisHidden: true, valGridLine: { style: "none" }, catAxisLabelFontSize: 12, showLegend: false, barGapWidthPct: 40 })
    const tot = d.byYear.reduce((a, y) => ({ payments: a.payments + y.payments, value: a.value + y.value }), { payments: 0, value: 0 })
    const yr = [[hdr("Ano"), hdr("Pagadores"), hdr("Pagamentos"), hdr("Valor pago"), hdr("Var. ano ant.")]]
    d.byYear.forEach((y, i) => { const p0 = d.byYear[i - 1]; yr.push([cell(String(y.year), y.year === d.year ? { bold: true } : {}), cell(n(y.payers)), cell(n(y.payments)), cell(brl(y.value), { bold: true }), cell(p0 ? var_(y.value, p0.value) : "—", p0 ? { color: signColor(y.value, p0.value), bold: true } : {})]) })
    yr.push([cell("Total", TOT), cell("—", TOT), cell(n(tot.payments), TOT), cell(brl(Math.round(tot.value * 100) / 100), TOT), cell("", TOT)])
    s.addTable(yr, { x: 7.0, y: 1.45, w: 5.8, colW: [0.9, 1.1, 1.2, 1.6, 1.0], rowH: 0.4, margin: [0, 0.05, 0, 0.05], border: { type: "solid", pt: 0.5, color: K.line } })
    note(s, "Anos da amostra: com pagamento no relatório de recebimentos e Auto de Infração na base de andamentos. Pagadores = CPF/CNPJ distintos no ano (por isso não somam no total)." + (d.byYear[d.byYear.length - 1].year === new Date().getFullYear() ? " O último ano ainda está em andamento." : ""), 6.15)
  }

  if (!merging()) addTeamSlide(pres) // equipe do setor antes da última lâmina (no arquivo único, uma vez no fim)
  s = pres.addSlide({ masterName: "CAPA" })
  s.addText("Obrigado", { x: 0.7, y: 2.6, w: 12, h: 1.0, fontFace: "Cambria", fontSize: 44, bold: true, color: K.white, margin: 0 })
  s.addText(REGIONAL.nome + " • Coordenação de Fiscalização", { x: 0.7, y: 3.7, w: 12, h: 0.5, fontFace: "Calibri", fontSize: 16, color: "C9D6E3", margin: 0 })
  s.addText(sourceNote(d.source), { x: 0.7, y: 6.6, w: 11.9, h: 0.4, fontFace: "Calibri", fontSize: 12, color: "C9D6E3", margin: 0 })
  return (await pres.write({ outputType: "arraybuffer" })) as ArrayBuffer
}

/** Lâmina "ENCAMINHADO PARA COBRANÇA — ÚLTIMOS 3 ANOS": barras + tabela com variação; ano sem lista = "não informado" (fora do gráfico). Usada também no resumo. */
export function cobrancaAnosSlide(pres, anos, h) {
  const { title, hdr, cell, TOT, note, K, brl, n } = h
  const inf = anos.filter((a) => a.informed), last = anos[anos.length - 1]
  const s = pres.addSlide({ masterName: "CONTEUDO" })
  title(s, "ENCAMINHADO PARA COBRANÇA — ÚLTIMOS 3 ANOS", "Multas PJ encaminhadas ao Financeiro para cobrança, " + anos[0].year + " a " + last.year)
  const chart = inf.length >= 2 // gráfico só com 2 anos ou mais (pedido de 12/12/2026: barra única não ajuda)
  if (chart) s.addChart(pres.charts.BAR, [{ name: "Encaminhado", labels: inf.map((a) => String(a.year)), values: inf.map((a) => a.total) }],
    { x: 0.5, y: 1.35, w: 6.3, h: 4.7, barDir: "col", chartColors: [K.teal], showValue: true, dataLabelFormatCode: '"R$" #,##0', dataLabelFontSize: 11, dataLabelColor: K.navy, dataLabelPosition: "outEnd", valAxisHidden: true, valGridLine: { style: "none" }, catAxisLabelFontSize: 13, showLegend: false, barGapWidthPct: 50 })
  const t = [[hdr("Ano"), hdr("Valor encaminhado"), hdr("Var. ano ant.")]]
  anos.forEach((a, i) => { const p = anos[i - 1], v = a.informed && p && p.informed && p.total ? (a.total / p.total - 1) * 100 : null
    t.push([cell(String(a.year), a.year === last.year ? { bold: true } : {}), cell(a.informed ? brl(a.total) : "não informado", { bold: a.informed }),
      cell(v === null ? "—" : (v >= 0 ? "+" : "") + v.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%", v === null ? {} : { color: v >= 0 ? K.green : K.red, bold: true })]) })
  const tot = inf.reduce((x, a) => x + a.total, 0)
  t.push([cell("Soma", TOT), cell(brl(Math.round(tot * 100) / 100), TOT), cell("", TOT)])
  if (inf.length) t.push([cell("Média/ano", TOT), cell(brl(Math.round((tot / inf.length) * 100) / 100), TOT), cell("", TOT)])
  s.addTable(t, chart ? { x: 7.0, y: 1.5, w: 5.8, colW: [1.4, 2.7, 1.7], rowH: 0.5, margin: [0, 0.05, 0, 0.05], border: { type: "solid", pt: 0.5, color: K.line } } : { x: 2.4, y: 1.7, w: 8.5, colW: [1.6, 4.2, 2.7], rowH: 0.65, margin: [0, 0.05, 0, 0.05], border: { type: "solid", pt: 0.5, color: K.line } })
  note(s, "Soma das comunicações internas (CI) ao Financeiro de cada ano, pela data do envio. Informadas pela coordenação na aba Multas pagas; não vêm das bases." + (inf.length < anos.length ? " Ano \"não informado\": cole as CIs desse ano na lista da aba Multas pagas." : ""))
  return s
}

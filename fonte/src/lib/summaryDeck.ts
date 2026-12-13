// @ts-nocheck — montagem do PPTX com pptxgenjs (opções de estilo são objetos literais extensos)
import { META_YEAR, deckFooter, sourceNote } from "./config"
import { merging, newPres } from "./deckHost"
import { addTeamSlide } from "./teamSlide"
import { cobrancaAnosSlide } from "./multasPagasDeck"
import type { SummaryData } from "./summaryData"

const K = { navy: "0B2545", blue: "13315C", teal: "1B998B", gold: "C8963E", ice: "EEF3F8", line: "C9D6E3", mute: "5C6B7A", white: "FFFFFF", green: "0B8A4B", red: "B42318", soft: "C9D6E3" }
const n = (v) => v.toLocaleString("pt-BR")
const brl = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
const pc = (a, b) => (b ? (a / b * 100) : 0).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + "%"
const f1 = (x) => (x * 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + "%"
const varTxt = (a, b) => (b ? (a >= b ? "+" : "") + ((a - b) / b * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%" : "—")
const dBR = (iso) => iso.split("-").reverse().join("/")

/** Apresentação resumida (PPTX): os principais resultados de todas as apresentações, em poucos slides. */
export async function buildSummaryDeck(d: SummaryData, opts: { consolidated?: boolean } = {}): Promise<ArrayBuffer> {
  const { default: pptxgen } = await import("pptxgenjs")
  const pres = newPres(pptxgen); pres.layout = "LAYOUT_WIDE"; pres.theme = { headFontFace: "Cambria", bodyFontFace: "Calibri" }
  pres.title = "Apresentação resumida " + d.year; pres.author = d.regional + " — Coordenação de Fiscalização"
  const asOf = d.asOf.toLocaleDateString("pt-BR")
  pres.defineSlideMaster({ title: "CAPA", background: { color: K.navy } })
  pres.defineSlideMaster({ title: "CONTEUDO", background: { color: K.white }, slideNumber: { x: 12.3, y: 7.05, w: 0.6, h: 0.3, fontFace: "Calibri", fontSize: 10, color: K.mute },
    objects: [{ rect: { x: 0, y: 0, w: 13.333, h: 0.08, fill: { color: K.gold } } }, { text: { text: deckFooter(d.asOf), options: { x: 0.5, y: 7.05, w: 11.5, h: 0.3, fontFace: "Calibri", fontSize: 10, color: K.mute, margin: 0 } } }] })
  const title = (s, kicker, tt) => { s.addText(kicker, { x: 0.5, y: 0.3, w: 12.3, h: 0.3, fontFace: "Calibri", fontSize: 12, bold: true, color: K.teal, margin: 0, charSpacing: 2 })
    s.addText(tt, { x: 0.5, y: 0.62, w: 12.3, h: 0.65, fontFace: "Cambria", fontSize: 28, bold: true, color: K.navy, margin: 0, fit: "shrink" }) }
  const card = (s, x, y, w, h, value, label, sub, color = K.blue, dark = false) => {
    s.addShape(pres.ShapeType.roundRect, { x, y, w, h, rectRadius: 0.08, fill: { color: dark ? K.blue : K.ice }, line: { color: dark ? K.blue : K.line, width: 0.75 } })
    s.addShape(pres.ShapeType.rect, { x, y, w: 0.08, h, fill: { color }, line: { color, width: 0 } })
    s.addText(value, { x: x + 0.22, y: y + 0.12, w: w - 0.35, h: h * 0.45, fontFace: "Cambria", fontSize: value.length > 12 ? 22 : value.length > 8 ? 28 : 36, bold: true, color: dark ? K.white : color, margin: 0, valign: "middle", fit: "shrink" })
    s.addText(label, { x: x + 0.22, y: y + h * 0.55, w: w - 0.35, h: 0.32, fontFace: "Calibri", fontSize: 13, bold: true, color: dark ? K.gold : K.navy, margin: 0 })
    if (sub) s.addText(sub, { x: x + 0.22, y: y + h * 0.55 + 0.32, w: w - 0.35, h: 0.3, fontFace: "Calibri", fontSize: 11, color: dark ? K.soft : K.mute, margin: 0 }) }
  const hdr = (x, al = "center") => ({ text: x, options: { bold: true, color: K.white, fill: { color: K.blue }, align: al, valign: "middle", fontFace: "Calibri", fontSize: 12 } })
  const cell = (x, o = {}) => ({ text: String(x), options: Object.assign({ fontFace: "Calibri", fontSize: 12, color: K.navy, align: "center", valign: "middle" }, o) })
  const TOT = { bold: true, color: K.white, fill: { color: K.navy } }
  const bar = (s, x, y, w, frac, color) => { s.addShape(pres.ShapeType.roundRect, { x, y, w, h: 0.22, rectRadius: 0.05, fill: { color: "E3EAF2" }, line: { color: "E3EAF2", width: 0 } })
    if (frac > 0) s.addShape(pres.ShapeType.roundRect, { x, y, w: Math.max(0.1, w * Math.min(1, frac)), h: 0.22, rectRadius: 0.05, fill: { color }, line: { color, width: 0 } }) }
  const C = d.carteira, M = d.meta, P = d.pagas

  // 1. CAPA
  let s = pres.addSlide({ masterName: "CAPA" })
  s.addText(d.regional.toUpperCase() + " • COORDENAÇÃO DE FISCALIZAÇÃO", { x: 0.7, y: 0.9, w: 12, h: 0.4, fontFace: "Calibri", fontSize: 14, bold: true, color: K.gold, charSpacing: 3, margin: 0 })
  s.addText("Resultados da Fiscalização — situação em " + d.year, { x: 0.7, y: 1.4, w: 12, h: 1.0, fontFace: "Cambria", fontSize: 38, bold: true, color: K.white, margin: 0 })
  s.addText("Período pesquisado: processos de " + d.since + " a " + d.year + " • situação em " + asOf + " • " + d.nome, { x: 0.7, y: 2.45, w: 12, h: 0.4, fontFace: "Calibri", fontSize: 16, color: K.soft, margin: 0 })
  const cap = [[n(C.total), "Processos no acervo", "abertos de " + d.since + " a " + d.year], [n(C.active), "Ativos", pc(C.active, C.total) + " do acervo"], [n(C.finalized), "Finalizados", pc(C.finalized, C.total) + " do acervo"]]
  const M4 = d.meta4
  if (M4) cap.push([pc(M4.finalized, M4.target), "Meta 4 de " + M4.year + " realizada", n(M4.finalized) + " de " + n(M4.target) + " • abertos em " + M4.year])
  else if (M) cap.push([pc(M.finalized, M.target), "Meta de " + Math.round(M.pct * 100) + "% realizada", n(M.finalized) + " de " + n(M.target)])
  const cw = (11.9 - 0.25 * (cap.length - 1)) / cap.length
  cap.forEach((c, i) => card(s, 0.7 + i * (cw + 0.25), 3.6, cw, 1.75, c[0], c[1], c[2], K.gold, true))

  // 2. META (fora da Consolidada: pedido de 10/12/2026)
  if (M && !opts.consolidated) {
    const pt = Math.round(M.pct * 100)
    s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "META DE " + pt + "% • ABERTOS EM " + META_YEAR, pc(M.finalized, M.target) + " da meta realizada" + (M.reached ? " — meta atingida" : " — faltam " + n(M.missing) + " processos"))
    card(s, 0.5, 1.45, 2.9, 1.5, n(M.base), "Abertos em " + META_YEAR, "fiscais com meta")
    card(s, 3.6, 1.45, 2.9, 1.5, n(M.target), "Meta (" + pt + "%)", "processos a finalizar")
    card(s, 6.7, 1.45, 2.9, 1.5, n(M.finalized), "Finalizados", pc(M.finalized, M.base) + " dos abertos", K.teal)
    card(s, 9.8, 1.45, 3.0, 1.5, M.reached ? "Atingida" : n(M.missing), M.reached ? "Meta" : "Faltam", n(M.oficio) + " em Ofício CFA → " + (M.projectedReaches ? "bate a meta" : "ainda não bate"), M.reached ? K.green : K.red)
    const rows = [[hdr("Fiscal", "left"), hdr("Abertos"), hdr("Meta"), hdr("Finalizados"), hdr("Faltam"), hdr("Andamento da meta", "left")]]
    M.rows.forEach((r) => rows.push([cell(r.fiscal.split(" ")[0], { align: "left", bold: true }), cell(n(r.base)), cell(n(r.target)), cell(n(r.finalized)), cell(r.reached ? "—" : n(r.missing)), cell(pc(r.finalized, r.target), { bold: true, color: r.reached ? K.green : K.blue, align: "right" })]))
    rows.push([cell("Total", { ...TOT, align: "left" }), cell(n(M.base), TOT), cell(n(M.target), TOT), cell(n(M.finalized), TOT), cell(n(M.missing), TOT), cell(pc(M.finalized, M.target), { ...TOT, align: "right" })])
    const ty = 3.25, rh = 0.42
    s.addTable(rows, { x: 0.5, y: ty, w: 12.3, colW: [2.4, 1.4, 1.4, 1.5, 1.3, 4.3], rowH: rh, margin: [0, 0.08, 0, 0.08], border: { type: "solid", pt: 0.5, color: K.line } })
    M.rows.forEach((r, i) => bar(s, 8.6, ty + rh * (i + 1) + 0.1, 3.2, r.target ? r.finalized / r.target : 0, r.reached ? K.green : K.teal))
    bar(s, 8.6, ty + rh * (M.rows.length + 1) + 0.1, 3.2, M.target ? M.finalized / M.target : 0, K.gold)
    s.addText("Andamento da meta = finalizados ÷ meta (a barra cheia é a meta batida). Finalizado: arquivado, notificação de débito ou recurso enviado ao CFA. Abertos em janeiro ficam no total geral, com o Projeto IA, que não tem meta.", { x: 0.5, y: 6.45, w: 12.3, h: 0.45, fontFace: "Calibri", fontSize: 11, color: K.mute, margin: 0 })
  }

  // 3. METAS DO SETOR
  if (d.goals.length) {
    const ok = d.goals.filter((g) => g.reached).length
    s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "METAS DO SETOR • " + d.year, ok + " de " + d.goals.length + " metas atingidas")
    const rows = [[hdr("Meta", "left"), hdr("Previsto"), hdr("Realizado"), hdr("%"), hdr("Situação")]]
    d.goals.forEach((g) => rows.push([cell(g.id + ". " + g.title, { align: "left", fontSize: 11 }), cell(n(g.planned)), cell(n(g.done), { bold: true }), cell(g.pctText, { bold: true, color: g.reached ? K.green : K.red }), cell(g.reached ? "✔ Atingida" : "✖ Em andamento", { color: g.reached ? K.green : K.red, bold: true, fontSize: 11 })]))
    s.addTable(rows, { x: 0.5, y: 1.45, w: 12.3, colW: [7.3, 1.1, 1.2, 1.1, 1.6], rowH: Math.min(0.5, 5.3 / rows.length), margin: [0, 0.08, 0, 0.08], border: { type: "solid", pt: 0.5, color: K.line } })
  }

  // 4. PROCESSOS ABERTOS NO ANO
  const E = d.exec
  if (E) {
    s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "PROCESSOS ABERTOS EM " + E.year, n(E.total) + " processos abertos em " + E.year + ", em " + n(E.municipios) + " municípios")
    card(s, 0.5, 1.45, 3.9, 1.5, n(E.total), "Abertos em " + E.year, "de " + n(C.total) + " no acervo (" + d.since + "–" + d.year + ")")
    card(s, 4.7, 1.45, 3.9, 1.5, n(E.municipios), "Municípios", "com processo aberto no ano", K.teal)
    card(s, 8.9, 1.45, 3.9, 1.5, f1(E.rmsPct), "Salvador e Região Metropolitana", n(E.salvador) + " só em Salvador", K.gold)
    const t1 = [[hdr("Municípios com mais processos", "left"), hdr("Processos"), hdr("%")], ...E.top.map(([c, v]) => [cell(c, { align: "left" }), cell(n(v)), cell(pc(v, E.total))])]
    s.addTable(t1, { x: 0.5, y: 3.25, w: 5.9, colW: [3.5, 1.2, 1.2], rowH: 0.42, margin: [0, 0.08, 0, 0.08], border: { type: "solid", pt: 0.5, color: K.line } })
    const t2 = [[hdr("Motivos mais frequentes", "left"), hdr("Processos"), hdr("%")], ...E.motivos.map((r) => [cell(r.motive.replace(/\s*\(.*\)$/, ""), { align: "left", fontSize: 11 }), cell(n(r.total)), cell(pc(r.total, E.motTotal))])]
    s.addTable(t2, { x: 6.7, y: 3.25, w: 6.1, colW: [3.7, 1.2, 1.2], rowH: 0.42, margin: [0, 0.08, 0, 0.08], border: { type: "solid", pt: 0.5, color: K.line } })
  }

  // 5. RECEBIMENTOS (multas pagas e Inadimplência PJ)
  if (P || d.inad) {
    s = pres.addSlide({ masterName: "CONTEUDO" })
    const same = P && P.prevSame !== null ? varTxt(P.value, P.prevSame) : null
    title(s, "RECEBIMENTOS", P ? brl(P.value) + " em multas pagas em " + P.year + (same ? " (" + same + " sobre o mesmo período de " + P.prevYear + ")" : "") : "Inadimplência PJ " + d.inad.year)
    if (P) {
      card(s, 0.5, 1.45, 3.0, 1.5, brl(P.value), "Multas pagas em " + P.year, "até " + dBR(P.cut), K.green)
      card(s, 3.7, 1.45, 3.0, 1.5, same || "—", "× mesmo período de " + (P.prevYear || "—"), P.prevSame !== null ? brl(P.prevSame) + " até " + dBR((P.prevYear) + P.cut.slice(4)) : "ano anterior fora da amostra", same && same.startsWith("+") ? K.green : K.red)
      card(s, 6.9, 1.45, 2.9, 1.5, n(P.payers), "Pagadores", n(P.empresas) + " empresas • " + n(P.pessoas) + " pessoas físicas", K.teal)
      card(s, 10.0, 1.45, 2.8, 1.5, n(P.paidGen) + " de " + n(P.generated), "Geradas e pagas no ano", n(P.incomplete) + " ainda em parcelamento", K.gold)
      if (P.byYear.length > 1) s.addChart(pres.charts.BAR, [{ name: "Multas pagas", labels: P.byYear.map((b) => String(b.year)), values: P.byYear.map((b) => b.value) }],
        { x: 0.5, y: 3.2, w: d.inad ? 7.6 : 12.3, h: 3.1, barDir: "col", chartColors: [K.teal], showValue: true, dataLabelFormatCode: "#,##0", dataLabelFontSize: 10, dataLabelColor: K.navy, dataLabelPosition: "outEnd", valAxisHidden: true, valGridLine: { style: "none" }, catAxisLabelFontSize: 12, showLegend: false, barGapWidthPct: 40, showTitle: true, title: "Multas pagas por ano (R$)", titleFontSize: 12, titleColor: K.navy })
    }
    if (d.inad) {
      const I = d.inad, x = P ? 8.4 : 0.5, w = P ? 4.4 : 12.3, y0 = P ? 3.3 : 1.45
      s.addShape(pres.ShapeType.roundRect, { x, y: y0, w, h: 2.9, rectRadius: 0.08, fill: { color: K.ice }, line: { color: K.line, width: 0.75 } })
      s.addText("Inadimplência PJ " + I.year, { x: x + 0.25, y: y0 + 0.15, w: w - 0.5, h: 0.4, fontFace: "Calibri", fontSize: 15, bold: true, color: K.teal, margin: 0 })
      s.addText(n(I.paid) + " de " + n(I.inspected), { x: x + 0.25, y: y0 + 0.6, w: w - 0.5, h: 0.75, fontFace: "Cambria", fontSize: 36, bold: true, color: K.navy, margin: 0 })
      s.addText("fiscalizados pagaram (" + pc(I.paid, I.inspected) + ")", { x: x + 0.25, y: y0 + 1.35, w: w - 0.5, h: 0.35, fontFace: "Calibri", fontSize: 13, color: K.mute, margin: 0 })
      s.addText(brl(I.value), { x: x + 0.25, y: y0 + 1.8, w: w - 0.5, h: 0.6, fontFace: "Cambria", fontSize: 26, bold: true, color: K.green, margin: 0 })
      s.addText("valor pago", { x: x + 0.25, y: y0 + 2.4, w: w - 0.5, h: 0.3, fontFace: "Calibri", fontSize: 13, color: K.mute, margin: 0 })
    }
    s.addText("Relatório de Recebimentos do SISCAF. Comparação com o ano anterior até o mesmo dia (" + (P ? dBR(P.cut).slice(0, 5) : "") + "), porque o ano atual ainda está em andamento. Pagadores: CPF/CNPJ distintos; empresas pela raiz do CNPJ.", { x: 0.5, y: 6.45, w: 12.3, h: 0.45, fontFace: "Calibri", fontSize: 11, color: K.mute, margin: 0 })
  }

  // 5b. ENCAMINHADO PARA COBRANÇA (pedido de 11/12/2026; na Consolidada com multas pagas a lâmina detalhada já vem do deck de multas pagas)
  if (d.cobranca && !(opts.consolidated && P)) {
    const note = (sl, t) => sl.addText(t, { x: 0.5, y: 6.35, w: 12.3, h: 0.6, fontFace: "Calibri", fontSize: 11, color: K.mute, margin: 0, valign: "top" })
    s = cobrancaAnosSlide(pres, d.cobranca.anos, { title, hdr, cell, TOT, note, K, brl, n }) // últimos 3 anos (pedido de 12/12/2026)
  }

  // 6. DESTAQUES (encerramento)
  if (!merging()) addTeamSlide(pres) // equipe do setor antes da última lâmina (no arquivo único, uma vez no fim)
  s = pres.addSlide({ masterName: "CAPA" })
  s.addText("PRINCIPAIS RESULTADOS", { x: 0.7, y: 0.7, w: 12, h: 0.4, fontFace: "Calibri", fontSize: 14, bold: true, color: K.gold, charSpacing: 3, margin: 0 })
  const items = [["Acervo " + d.since + "–" + d.year, n(C.total) + " processos: " + n(C.active) + " ativos e " + n(C.finalized) + " finalizados"]]
  if (M4) items.push(["Meta 4 de " + M4.year, pc(M4.finalized, M4.target) + " realizada — " + n(M4.finalized) + " de " + n(M4.target) + " (70% dos processos abertos em " + M4.year + " até 30/09)" + (M4.reached ? ", meta atingida" : ", faltam " + n(M4.missing))])
  else if (M) items.push(["Meta de " + Math.round(M.pct * 100) + "%", pc(M.finalized, M.target) + " realizada — " + n(M.finalized) + " de " + n(M.target) + (M.reached ? ", meta atingida" : ", faltam " + n(M.missing))])
  if (d.goals.length) items.push(["Metas do setor", d.goals.filter((g) => g.reached).length + " de " + d.goals.length + " atingidas"])
  if (E) items.push(["Abertos em " + E.year, n(E.total) + " processos em " + n(E.municipios) + " municípios"])
  if (P) items.push(["Multas pagas " + P.year, brl(P.value) + (P.prevSame !== null ? " (" + varTxt(P.value, P.prevSame) + " sobre o mesmo período de " + P.prevYear + ")" : "") + " — " + n(P.empresas) + " empresas e " + n(P.pessoas) + " PF"])
  if (d.cobranca) items.push(["Cobrança " + d.cobranca.year, brl(d.cobranca.total) + " em multas PJ encaminhadas para cobrança (" + n(d.cobranca.count) + " CIs ao Financeiro)"])
  if (d.inad) items.push(["Inadimplência PJ", n(d.inad.paid) + " de " + n(d.inad.inspected) + " pagaram — " + brl(d.inad.value)])
  if (d.ia) items.push(["Projeto IA", n(d.ia.total) + " processos criados com IA, " + n(d.ia.finalized) + " finalizados"])
  const ih = Math.min(0.72, 5.4 / items.length)
  items.forEach(([k, v], i) => { const y = 1.4 + i * ih
    s.addShape(pres.ShapeType.rect, { x: 0.7, y: y + 0.08, w: 0.08, h: ih - 0.22, fill: { color: K.gold }, line: { color: K.gold, width: 0 } })
    s.addText(k, { x: 0.95, y, w: 3.0, h: ih - 0.06, fontFace: "Calibri", fontSize: 16, bold: true, color: K.gold, margin: 0, valign: "middle" })
    s.addText(v, { x: 4.0, y, w: 8.7, h: ih - 0.06, fontFace: "Calibri", fontSize: 16, color: K.white, margin: 0, valign: "middle", fit: "shrink" }) })
  if (!merging()) s.addText(sourceNote(d.asOf), { x: 0.7, y: 6.75, w: 11.9, h: 0.4, fontFace: "Calibri", fontSize: 12, color: K.soft, margin: 0 })
  return (await pres.write({ outputType: "arraybuffer" })) as ArrayBuffer
}

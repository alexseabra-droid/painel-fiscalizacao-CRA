// @ts-nocheck — montagem do PPTX com pptxgenjs (opções de estilo são objetos literais extensos)
import { merging, newPres } from "./deckHost"
import { addTeamSlide } from "./teamSlide"
import { barChartSvg, lineChartSvg, svgToPng } from "./chartImages"
import { GOAL_APPLIES_TO_IA, META_YEAR, TARGET_PERCENT, REGIONAL, deckFooter, sourceNote } from "./config"
import type { GoalsData } from "./goalsReport"

const K = { navy: "0B2545", blue: "13315C", teal: "1B998B", gold: "C8963E", ice: "EEF3F8", line: "C9D6E3", mute: "5C6B7A", white: "FFFFFF", red: "D1495B" }
const n = (v) => Number(v).toLocaleString("pt-BR")
const p1 = (v) => (v * 100).toFixed(1).replace(".", ",") + "%"
const mlabel = (m) => { const [y, mo] = m.split("-").map(Number); return new Intl.DateTimeFormat("pt-BR", { month: "short" }).format(new Date(y, mo - 1, 1)).replace(".", "") + "/" + String(y).slice(2) }
const short = (name) => name.split(" ").slice(0, 2).join(" ")
const pctTxt = Math.round(TARGET_PERCENT * 100)

/**
 * Apresentação de metas. Ano da meta (2026): 70% dos processos abertos no ano, por fiscal, de janeiro em diante;
 * demais anos: a meta não se aplica e os slides mostram só a evolução. O fiscal do Projeto IA fica fora da meta.
 */
export async function buildGoalsDeck(D: GoalsData): Promise<ArrayBuffer> {
  const { default: pptxgen } = await import("pptxgenjs")
  const goalOn = D.goal
  const semIa = goalOn && !!D.highlighted && !GOAL_APPLIES_TO_IA
  const G = semIa ? { ...D.othersGroup, name: "Sem IA" } : D.geral
  const gLabel = semIa ? "Processos sem IA" : "Todos os fiscais"
  const baseWord = goalOn ? "Abertos" : "Processos"
  const pres = newPres(pptxgen); pres.layout = "LAYOUT_WIDE"; pres.theme = { headFontFace: "Cambria", bodyFontFace: "Calibri" }
  pres.title = "Evolução das Metas • Exercício " + D.year; pres.author = REGIONAL.sigla + " — Coordenação de Fiscalização"
  const year = D.year, labels = D.months.map(mlabel), asOf = D.asOf.toLocaleDateString("pt-BR")
  pres.defineSlideMaster({ title: "CAPA", background: { color: K.navy } })
  pres.defineSlideMaster({ title: "CONTEUDO", background: { color: K.white }, slideNumber: { x: 12.3, y: 7.05, w: 0.6, h: 0.3, fontFace: "Calibri", fontSize: 10, color: K.mute },
    objects: [{ text: { text: deckFooter(D.asOf), options: { x: 0.5, y: 7.05, w: 8, h: 0.3, fontFace: "Calibri", fontSize: 10, color: K.mute, margin: 0 } } }] })
  const hdr = (t) => ({ text: t, options: { bold: true, color: K.white, fill: { color: K.blue }, align: "center", valign: "middle", fontFace: "Calibri", fontSize: 10 } })
  const cell = (t, o = {}) => ({ text: String(t), options: Object.assign({ fontFace: "Calibri", fontSize: 11, color: K.navy, align: "right", valign: "middle" }, o) })
  const lbl = (t, o = {}) => cell(t, Object.assign({ align: "left" }, o))
  const TOT = { bold: true, color: K.white, fill: { color: K.navy } }
  let slideNo = 0; const nx = () => String(merging() && pres.slides?.length ? (++slideNo, pres.slides.length) : ++slideNo).padStart(2, "0")
  const title = (s, kicker, t) => { s.addText(kicker, { x: 0.5, y: 0.3, w: 12.3, h: 0.3, fontFace: "Calibri", fontSize: 12, bold: true, color: K.teal, margin: 0, charSpacing: 2 })
    s.addText(t, { x: 0.5, y: 0.6, w: 12.3, h: 0.6, fontFace: "Cambria", fontSize: 28, bold: true, color: K.navy, margin: 0 }) }
  const note = (s, t) => s.addText(t, { x: 0.5, y: 6.62, w: 12.3, h: 0.4, fontFace: "Calibri", fontSize: 10, color: K.mute, margin: 0, valign: "top" })
  const tbl = (s, rows, x, y, w, colW, rh) => s.addTable(rows, { x, y, w, colW, rowH: rh, margin: [0, 0.06, 0, 0.06], border: { type: "solid", pt: 0.5, color: K.line }, autoPage: false })
  const meta = { name: "Meta " + pctTxt + "%", labels, values: labels.map(() => pctTxt) }
  const pctValues = (it) => it.months.map((m) => Math.round(m.pct * 1000) / 10)
  const line = async (s, list, x, y, w, h, colors, withMeta = goalOn, metaName = meta.name) => {
    const hh = Math.round((1200 * h) / w)
    const svg = lineChartSvg({ labels, series: list.map((it, i) => ({ name: it.name, color: colors[i], values: pctValues(it) })), meta: withMeta ? { name: metaName, value: pctTxt, color: K.red } : null, height: hh })
    const png = await svgToPng(svg, 1200, hh)
    const alt = "Evolução do percentual: " + list.map((it) => it.name + " " + p1(it.months[it.months.length - 1]?.pct || 0)).join("; ")
    if (png) return s.addImage({ data: png, x, y, w, h, altText: alt })
    return s.addChart(pres.charts.LINE, list.map((it) => ({ name: it.name, labels, values: pctValues(it) })).concat(withMeta ? [{ ...meta, name: metaName }] : []),
      { x, y, w, h, chartColors: withMeta ? colors.concat([K.red]) : colors, lineSize: 2.5, lineDataSymbol: "circle", lineDataSymbolSize: 7, valAxisMinVal: 0, valAxisMaxVal: 100, valAxisMajorUnit: 25, valAxisLabelFormatCode: '0"%"',
        valAxisLabelFontSize: 11, catAxisLabelFontSize: 11, valGridLine: { color: "E3E9F2", size: 0.5 }, showLegend: true, legendPos: "b", legendFontSize: 11 })
  }
  const bars = async (s, ser, x, y, w, h, color) => {
    const hh = Math.round((1200 * h) / w)
    const png = await svgToPng(barChartSvg({ labels, values: ser.months.map((m) => m.finalized), color, title: "Finalizados no mês", height: hh }), 1200, hh)
    if (png) return s.addImage({ data: png, x, y, w, h, altText: "Processos finalizados por mês: " + ser.months.map((m, i) => labels[i] + " " + m.finalized).join(", ") })
    return s.addChart(pres.charts.BAR, [{ name: "Finalizados no mês", labels, values: ser.months.map((m) => m.finalized) }],
      { x, y, w, h, barDir: "col", chartColors: [color], showValue: true, dataLabelFontSize: 11, dataLabelColor: K.navy, dataLabelPosition: "outEnd", catAxisLabelFontSize: 11, valAxisHidden: true, valGridLine: { style: "none" }, showLegend: false, barGapWidthPct: 40, showTitle: true, title: "Finalizados no mês", titleFontSize: 12, titleColor: K.navy })
  }
  const rz = (sr) => (sr.target ? sr.finalizedNow / sr.target : 0)
  const statusTxt = (sr) => (sr.reached ? "Meta atingida" : "Faltam " + n(sr.missing))
  const pace = (sr) => sr.pace.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "/mês"
  const proj = (sr) => (D.year !== D.asOf.getFullYear() || !goalOn ? "—" : sr.reached ? "Atingida" : sr.monthsToGoal === null ? "Sem ritmo" : "~" + sr.monthsToGoal + (sr.monthsToGoal === 1 ? " mês" : " meses"))
  const statRow = (s, sr, y) => tbl(s, [[baseWord + (goalOn ? " em " + year : ""), "Meta (nº)", "Finalizados", "% dos abertos", "% da meta realizada", "Situação", "Ritmo (3 meses)", "Projeção"].map(hdr),
    [cell(n(sr.total)), cell(n(sr.target)), cell(n(sr.finalizedNow)), cell(p1(sr.pct)), cell(p1(rz(sr)), { bold: true, color: sr.reached ? K.teal : K.red }), cell(statusTxt(sr)), cell(pace(sr)), cell(proj(sr))]], 0.5, y, 12.3, [1.5, 1.3, 1.4, 1.4, 1.8, 1.6, 1.7, 1.6], 0.4)
  const statRowNoGoal = (s, sr, y) => tbl(s, [[baseWord + (goalOn ? " em " + year : ""), "Finalizados", "% " + (goalOn ? "dos abertos" : "concluído"), "Meta de " + pctTxt + "%", "Ritmo (3 meses)"].map(hdr),
    [cell(n(sr.total)), cell(n(sr.finalizedNow)), cell(p1(sr.pct), { bold: true }), cell(goalOn ? "Não se aplica (Projeto IA)" : "Não se aplica a " + year), cell(pace(sr))]], 0.5, y, 12.3, [2.2, 2.4, 2.4, 2.9, 2.4], 0.4)
  const foot = goalOn
    ? "Meta: " + pctTxt + "% dos processos abertos em " + META_YEAR + " por cada fiscal (abertos em janeiro ficam no total geral, na linha do Projeto IA). Finalizado: arquivado, notificação de débito ou enviado recurso ao CFA. Posição em " + asOf + "."
    : "Processos numerados em " + year + ". A meta de " + pctTxt + "% (abertos em " + META_YEAR + ") não se aplica a este ano. Finalizado: arquivado, notificação de débito ou recurso ao CFA, no mês da finalização. Posição em " + asOf + "."

  // CAPA
  let s = pres.addSlide({ masterName: "CAPA" })
  s.addText("RELATÓRIO EXECUTIVO • EXERCÍCIO " + year, { x: 0.7, y: 1.0, w: 11.9, h: 0.5, fontFace: "Calibri", fontSize: 18, bold: true, color: K.gold, charSpacing: 3, margin: 0 })
  s.addText("Evolução das Metas de Fiscalização", { x: 0.7, y: 1.6, w: 11.9, h: 1.0, fontFace: "Cambria", fontSize: 44, bold: true, color: K.white, margin: 0 })
  s.addText("Geral e por fiscal • " + REGIONAL.nome + " • Posição em " + asOf, { x: 0.7, y: 2.9, w: 11.9, h: 0.4, fontFace: "Calibri", fontSize: 16, color: "CADCFC", margin: 0 })
  const kpis = goalOn
    ? [[n(G.total), semIa ? "Abertos sem IA em " + year : "Abertos em " + year, "Processos abertos em " + year], [p1(rz(G)), "Da meta realizada", n(G.finalizedNow) + " de " + n(G.target) + " • " + p1(G.pct) + " dos abertos"], [G.reached ? "Meta atingida" : "Faltam " + n(G.missing), "Meta de " + pctTxt + "%", "Meta: " + n(G.target) + " processos"]]
    : [[n(G.total), "Processos do exercício", "Processos de " + year], [p1(G.pct), "Concluídos", n(G.finalizedNow) + " finalizados"], ["Sem meta", "Meta de " + pctTxt + "%", "Não se aplica a " + year]]
  kpis.forEach((k, i) => { const x = 0.7 + i * 4.0
    s.addShape(pres.ShapeType.roundRect, { x, y: 4.2, w: 3.7, h: 2.1, rectRadius: 0.12, fill: { color: K.blue }, line: { color: K.blue }, objectName: "Card KPI " + (i + 1) })
    s.addText(k[0], { x: x + 0.25, y: 4.35, w: 3.2, h: 0.9, fontFace: "Cambria", fontSize: k[0].length > 8 ? 32 : 44, bold: true, color: K.white, margin: 0 })
    s.addText(k[1], { x: x + 0.25, y: 5.25, w: 3.2, h: 0.4, fontFace: "Calibri", fontSize: 16, bold: true, color: K.gold, margin: 0 })
    s.addText(k[2], { x: x + 0.25, y: 5.65, w: 3.2, h: 0.5, fontFace: "Calibri", fontSize: 12, color: "CADCFC", margin: 0 }) })

  // GERAL
  s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "SLIDE " + nx() + " • EVOLUÇÃO GERAL" + (goalOn ? " DA META" : ""), goalOn ? gLabel + ": " + p1(rz(G)) + " da meta realizada" : gLabel + ": " + p1(G.pct) + " concluído")
  await line(s, [G], 0.5, 1.35, 7.6, 3.75, [K.blue]); await bars(s, G, 8.3, 1.35, 4.5, 3.75, K.teal); (goalOn ? statRow : statRowNoGoal)(s, G, 5.35)
  note(s, foot + (semIa ? " O Projeto IA aparece em slides à parte, sem meta." : "")); 

  // FISCAIS (sem o fiscal em destaque)
  if (D.others.length) {
    s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "SLIDE " + nx() + " • EVOLUÇÃO" + (goalOn ? " DA META" : "") + " POR FISCAL", "Fiscais: " + D.others.map((o) => short(o.name).split(" ")[0]).join(", "))
    const palette = [K.blue, K.teal, K.gold, "7A5C9E", "5C6B7A"]
    await line(s, D.others, 0.5, 1.35, 6.6, 4.9, D.others.map((_, i) => palette[i % palette.length]))
    const g = D.othersGroup
    const rows = [(goalOn ? ["Fiscal", baseWord, "Meta", "Final.", "% est.", "% meta", "Situação"] : ["Fiscal", baseWord, "Final.", "%"]).map(hdr)]
    D.others.forEach((o) => rows.push(goalOn ? [lbl(short(o.name)), cell(n(o.total)), cell(n(o.target)), cell(n(o.finalizedNow)), cell(p1(o.pct)), cell(p1(rz(o)), { bold: true, color: o.reached ? K.teal : K.red }), cell(statusTxt(o))] : [lbl(short(o.name)), cell(n(o.total)), cell(n(o.finalizedNow)), cell(p1(o.pct), { bold: true })]))
    rows.push(goalOn ? [lbl("Total", TOT), cell(n(g.total), TOT), cell(n(g.target), TOT), cell(n(g.finalizedNow), TOT), cell(p1(g.pct), TOT), cell(p1(rz(g)), TOT), cell(statusTxt(g), TOT)] : [lbl("Total", TOT), cell(n(g.total), TOT), cell(n(g.finalizedNow), TOT), cell(p1(g.pct), TOT)])
    tbl(s, rows, 7.3, 1.45, 5.5, goalOn ? [1.3, 0.7, 0.6, 0.6, 0.65, 0.7, 0.95] : [2.3, 1.1, 1.0, 1.1], 0.42)
    if (goalOn) s.addText("Projeção pelo ritmo dos últimos 3 meses: " + D.others.map((o) => short(o.name).split(" ")[0] + " " + proj(o)).join(" • "), { x: 7.3, y: 1.45 + 0.42 * rows.length + 0.2, w: 5.5, h: 0.8, fontFace: "Calibri", fontSize: 11, color: K.mute, margin: 0, valign: "top" })
    note(s, foot + " O fiscal do Projeto IA aparece em slide à parte.") }

  // FISCAL EM DESTAQUE (Projeto IA)
  if (D.highlighted) {
    s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "SLIDE " + nx() + " • EVOLUÇÃO — " + short(D.highlighted.name).toUpperCase(), short(D.highlighted.name) + ": " + p1(D.highlighted.pct) + (goalOn ? " dos abertos finalizados (sem meta de " + pctTxt + "%)" : " concluído"))
    await line(s, [D.highlighted], 0.5, 1.35, 7.6, 3.75, [K.blue], false); await bars(s, D.highlighted, 8.3, 1.35, 4.5, 3.75, K.teal); statRowNoGoal(s, D.highlighted, 5.35)
    note(s, foot + (goalOn ? " A meta de " + pctTxt + "% não se aplica aos processos do Projeto IA." : ""))

    // COM IA × SEM IA
    s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "SLIDE " + nx() + " • PROCESSOS COM IA × SEM IA", "Com IA " + p1(D.highlighted.pct) + " × sem IA " + p1(D.othersGroup.pct) + (goalOn ? " dos abertos finalizados" : " concluídos"))
    const com = { ...D.highlighted, name: "Com IA (Projeto IA)" }, sem = { ...D.othersGroup, name: "Sem IA" }
    await line(s, [com, sem], 0.5, 1.35, 6.6, 4.9, [K.teal, K.blue], goalOn, meta.name + " (sem IA)")
    const tot = D.geral
    const rows = [(goalOn ? ["Grupo", baseWord, "Meta", "Final.", "%", "Situação"] : ["Grupo", baseWord, "Final.", "%"]).map(hdr)]
    rows.push(goalOn ? [lbl(com.name), cell(n(com.total)), cell("—"), cell(n(com.finalizedNow)), cell(p1(com.pct), { bold: true }), cell("Sem meta")] : [lbl(com.name), cell(n(com.total)), cell(n(com.finalizedNow)), cell(p1(com.pct), { bold: true })])
    rows.push(goalOn ? [lbl(sem.name), cell(n(sem.total)), cell(n(sem.target)), cell(n(sem.finalizedNow)), cell(p1(sem.pct), { bold: true, color: sem.reached ? K.teal : K.red }), cell(statusTxt(sem) + " (" + p1(rz(sem)) + " da meta)")] : [lbl(sem.name), cell(n(sem.total)), cell(n(sem.finalizedNow)), cell(p1(sem.pct), { bold: true })])
    rows.push(goalOn ? [lbl("Total", TOT), cell(n(tot.total), TOT), cell("—", TOT), cell(n(tot.finalizedNow), TOT), cell(p1(tot.pct), TOT), cell("—", TOT)] : [lbl("Total", TOT), cell(n(tot.total), TOT), cell(n(tot.finalizedNow), TOT), cell(p1(tot.pct), TOT)])
    tbl(s, rows, 7.3, 1.45, 5.5, goalOn ? [1.7, 0.8, 0.6, 0.7, 0.7, 1.0] : [2.4, 1.1, 1.0, 1.0], 0.45)
    note(s, "Com IA: processos do fiscal do Projeto IA (sem meta); sem IA: processos dos demais fiscais (a planilha não traz o assunto do processo). " + foot) }

  // ENCERRAMENTO
  if (!merging()) addTeamSlide(pres) // equipe do setor antes da última lâmina (no arquivo único, uma vez no fim)
  s = pres.addSlide({ masterName: "CAPA" })
  s.addText("Obrigado", { x: 0.7, y: 2.6, w: 11.9, h: 1.5, fontFace: "Cambria", fontSize: 66, bold: true, color: K.white, margin: 0 })
  s.addText(REGIONAL.nome + " • Coordenação de Fiscalização", { x: 0.7, y: 4.2, w: 11.9, h: 0.5, fontFace: "Calibri", fontSize: 18, color: "CADCFC", margin: 0 })
  s.addText(sourceNote(D.asOf), { x: 0.7, y: 6.6, w: 11.9, h: 0.4, fontFace: "Calibri", fontSize: 12, color: "C9D6E3", margin: 0 })

  const JSZip = (await import("jszip")).default
  const source = await JSZip.loadAsync((await pres.write({ outputType: "arraybuffer" })) as ArrayBuffer)
  const zip = new JSZip()
  for (const name of Object.keys(source.files)) {
    if (source.files[name].dir) continue
    if (/^ppt\/charts\/chart\d+\.xml$/.test(name)) {
      // pptxgenjs pode repetir ou pular a numeração das séries; o PowerPoint exige 0, 1, 2... sem repetição.
      let i = 0
      const xml = (await source.files[name].async("string")).replace(/<c:ser>\s*<c:idx val="\d+"\/>\s*<c:order val="\d+"\/>/g, () => { const k = i++; return `<c:ser><c:idx val="${k}"/><c:order val="${k}"/>` })
      zip.file(name, xml, { createFolders: false })
    } else zip.file(name, await source.files[name].async("uint8array"), { createFolders: false })
  }
  return zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" })
}

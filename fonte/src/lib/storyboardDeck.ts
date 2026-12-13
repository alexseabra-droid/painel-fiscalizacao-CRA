// @ts-nocheck — montagem do PPTX com pptxgenjs (opções de estilo são objetos literais extensos)
import { newPres } from "./deckHost"
import { REGIONAL, deckFooter, sourceNote } from "./config"
import type { Storyboard } from "./storyboard"

const K = { navy: "0B2545", blue: "13315C", teal: "1B998B", gold: "C8963E", ice: "EEF3F8", line: "C9D6E3", mute: "5C6B7A", white: "FFFFFF" }

/** PPTX editável a partir de um roteiro (quadros com números, barras e tabela): mesmo conteúdo do vídeo e da apresentação no navegador. */
export async function buildStoryboardDeck(sb: Storyboard): Promise<ArrayBuffer> {
  const { default: pptxgen } = await import("pptxgenjs")
  const pres = newPres(pptxgen); pres.layout = "LAYOUT_WIDE"; pres.theme = { headFontFace: "Cambria", bodyFontFace: "Calibri" }
  pres.title = sb.name; pres.author = REGIONAL.sigla + " — Coordenação de Fiscalização"
  pres.defineSlideMaster({ title: "CAPA", background: { color: K.navy } })
  pres.defineSlideMaster({ title: "CONTEUDO", background: { color: K.white }, slideNumber: { x: 12.3, y: 7.05, w: 0.6, h: 0.3, fontFace: "Calibri", fontSize: 10, color: K.mute },
    objects: [{ text: { text: deckFooter(), options: { x: 0.5, y: 7.05, w: 11.5, h: 0.3, fontFace: "Calibri", fontSize: 10, color: K.mute, margin: 0 } } }] })
  sb.slides.forEach((q, i) => {
    const cover = i === 0 || i === sb.slides.length - 1 && !q.kpis && !q.table && !q.bars
    const s = pres.addSlide({ masterName: cover ? "CAPA" : "CONTEUDO" })
    s.addNotes(q.narration)
    if (cover) {
      s.addText(q.kicker, { x: 0.7, y: 1.2, w: 12, h: 0.4, fontFace: "Calibri", fontSize: 14, bold: true, color: K.gold, charSpacing: 3, margin: 0 })
      s.addText(q.title, { x: 0.7, y: 1.7, w: 12, h: 1.4, fontFace: "Cambria", fontSize: 40, bold: true, color: K.white, margin: 0 })
      if (i === sb.slides.length - 1) s.addText(q.source || sourceNote(), { x: 0.7, y: 6.6, w: 11.9, h: 0.4, fontFace: "Calibri", fontSize: 12, color: "C9D6E3", margin: 0 })
    } else {
      s.addText(q.kicker, { x: 0.5, y: 0.3, w: 12.3, h: 0.3, fontFace: "Calibri", fontSize: 12, bold: true, color: K.teal, margin: 0, charSpacing: 2 })
      s.addText(q.title, { x: 0.5, y: 0.6, w: 12.3, h: 0.7, fontFace: "Cambria", fontSize: 26, bold: true, color: K.navy, margin: 0, fit: "shrink" })
    }
    let y = cover ? 3.6 : 1.5
    if (q.kpis?.length) {
      const w = (12.3 - 0.25 * (q.kpis.length - 1)) / q.kpis.length
      q.kpis.forEach((k, j) => { const x = (cover ? 0.7 : 0.5) + j * (w + 0.25)
        s.addShape(pres.ShapeType.roundRect, { x, y, w: cover ? w - 0.1 : w, h: 1.7, rectRadius: 0.1, fill: { color: cover ? K.blue : K.ice }, line: { color: cover ? K.blue : K.line, width: 0.75 } })
        s.addText(k.value, { x: x + 0.2, y: y + 0.12, w: w - 0.4, h: 0.75, fontFace: "Cambria", fontSize: k.value.length > 10 ? 24 : 34, bold: true, color: cover ? K.white : K.navy, margin: 0, fit: "shrink" })
        s.addText(k.label, { x: x + 0.2, y: y + 0.9, w: w - 0.4, h: 0.35, fontFace: "Calibri", fontSize: 14, bold: true, color: cover ? K.gold : K.teal, margin: 0 })
        if (k.sub) s.addText(k.sub, { x: x + 0.2, y: y + 1.25, w: w - 0.4, h: 0.35, fontFace: "Calibri", fontSize: 11, color: cover ? "C9D6E3" : K.mute, margin: 0 }) })
      y += 1.95
    }
    const room = 6.85 - y
    const side = q.bars?.length && q.table
    if (q.bars?.length) s.addChart(pres.charts.BAR, [{ name: "", labels: q.bars.map((b) => b.label), values: q.bars.map((b) => b.value) }],
      { x: 0.5, y, w: side ? 5.6 : 12.3, h: room, barDir: q.bars.length > 6 ? "bar" : "col", chartColors: [K.teal], showValue: false, catAxisLabelFontSize: 11, valAxisHidden: true, valGridLine: { style: "none" }, showLegend: false, barGapWidthPct: 40,
        showTitle: true, title: q.bars.map((b) => b.label + ": " + b.text).join("  •  "), titleFontSize: 10, titleColor: K.mute })
    if (q.table) {
      const rows = q.table.slice(0, 14).map((r, ri) => r.map((c, ci) => ({ text: String(c), options: ri === 0 ? { bold: true, color: K.white, fill: { color: K.blue }, fontSize: 11, align: ci ? "center" : "left" } : { fontSize: 11, color: K.navy, align: ci ? "center" : "left", bold: /^TOTAL/i.test(String(r[0])) } })))
      const x = side ? 6.3 : 0.5, w = side ? 6.5 : 12.3, cols = q.table[0].length
      s.addTable(rows, { x, y, w, colW: cols === 1 ? [w] : [w * 0.5, ...Array(cols - 1).fill((w * 0.5) / (cols - 1))], rowH: Math.min(0.42, room / rows.length), margin: [0, 0.06, 0, 0.06], border: { type: "solid", pt: 0.5, color: K.line }, fontFace: "Calibri" })
    }
  })
  return (await pres.write({ outputType: "arraybuffer" })) as ArrayBuffer
}

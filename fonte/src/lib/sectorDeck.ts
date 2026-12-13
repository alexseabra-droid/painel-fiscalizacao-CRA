// @ts-nocheck — montagem do PPTX com pptxgenjs (opções de estilo são objetos literais extensos)
import { merging, newPres } from "./deckHost"
import { addTeamSlide } from "./teamSlide"
import { IA_NAME, REGIONAL, deckFooter, sourceNote } from "./config"
import type { SectorGoal } from "./sectorGoals"

const K = { navy: "0B2545", blue: "13315C", teal: "1B998B", gold: "C8963E", ice: "EEF3F8", line: "C9D6E3", mute: "5C6B7A", white: "FFFFFF", red: "D1495B", green: "0B8A4B" }
const n = (v) => (typeof v === "number" ? v.toLocaleString("pt-BR") : String(v))
const SHORT = { 1: "Abrir processos de Prospecta PJ (fiscais)", 2: "Abrir processos de Falta de RT (fiscais)", 3: "Abrir processos de Prospecta PF", 4: "Arquivar 70% dos abertos no ano até 30/09 (sem Projeto IA)", 5: "Estoque abertos até 2024 (80%)", 6: "Estoque abertos em 2025 (80%)", 7: "Multa de autuação (80%) — Prospecta PJ", 8: "Multa de autuação (80%) — Falta de RT", 9: "Encaminhar processos para julgamento em Plenária" }
const fiscalShort = (name) => String(name).replace(/ \(Projeto IA.*\)/, " (IA)").split(" ").slice(0, 2).join(" ") + (/Projeto IA/.test(name) ? " (IA)" : "")

/** Apresentação das metas do setor; `withFiscal` inclui os slides de desmembramento por fiscal. */
export async function buildSectorDeck(goals: SectorGoal[], opts: { withFiscal: boolean; asOf: Date; year: number }): Promise<ArrayBuffer> {
  const { default: pptxgen } = await import("pptxgenjs")
  const pres = newPres(pptxgen); pres.layout = "LAYOUT_WIDE"; pres.theme = { headFontFace: "Cambria", bodyFontFace: "Calibri" }
  pres.title = "Metas do Setor • Exercício " + opts.year; pres.author = REGIONAL.sigla + " — Coordenação de Fiscalização"
  const asOf = opts.asOf.toLocaleDateString("pt-BR")
  pres.defineSlideMaster({ title: "CAPA", background: { color: K.navy } })
  pres.defineSlideMaster({ title: "CONTEUDO", background: { color: K.white }, slideNumber: { x: 12.3, y: 7.05, w: 0.6, h: 0.3, fontFace: "Calibri", fontSize: 10, color: K.mute },
    objects: [{ text: { text: deckFooter(opts.asOf), options: { x: 0.5, y: 7.05, w: 8, h: 0.3, fontFace: "Calibri", fontSize: 10, color: K.mute, margin: 0 } } }] })
  const by = (id) => goals.find((g) => g.id === id)
  const title = (s, kicker, t) => { s.addText(kicker, { x: 0.5, y: 0.3, w: 12.3, h: 0.3, fontFace: "Calibri", fontSize: 12, bold: true, color: K.teal, margin: 0, charSpacing: 2 })
    s.addText(t, { x: 0.5, y: 0.6, w: 12.3, h: 0.6, fontFace: "Cambria", fontSize: 28, bold: true, color: K.navy, margin: 0 }) }
  const note = (s, t) => s.addText(t, { x: 0.5, y: 6.55, w: 12.3, h: 0.45, fontFace: "Calibri", fontSize: 10, color: K.mute, margin: 0, valign: "top" })
  const hdr = (t) => ({ text: t, options: { bold: true, color: K.white, fill: { color: K.blue }, align: "center", valign: "middle", fontFace: "Calibri", fontSize: 11 } })
  const cell = (t, o = {}) => ({ text: String(t), options: Object.assign({ fontFace: "Calibri", fontSize: 12, color: K.navy, align: "center", valign: "middle" }, o) })
  const lbl = (t, o = {}) => cell(t, Object.assign({ align: "left" }, o))
  const TOT = { bold: true, color: K.white, fill: { color: K.navy } }
  const tbl = (s, rows, x, y, w, colW, rh) => s.addTable(rows, { x, y, w, colW, rowH: rh, margin: [0, 0.06, 0, 0.06], border: { type: "solid", pt: 0.5, color: K.line }, autoPage: false })
  const color = (g) => (parseFloat(String(g.pctText).replace(",", ".")) >= 100 ? K.green : K.blue)

  // Capa
  let s = pres.addSlide({ masterName: "CAPA" })
  s.addText(REGIONAL.sigla.toUpperCase() + " • COORDENAÇÃO DE FISCALIZAÇÃO", { x: 0.7, y: 1.6, w: 12, h: 0.4, fontFace: "Calibri", fontSize: 14, bold: true, color: K.gold, charSpacing: 3, margin: 0 })
  s.addText("Metas do Setor " + opts.year, { x: 0.7, y: 2.2, w: 12, h: 1.1, fontFace: "Cambria", fontSize: 44, bold: true, color: K.white, margin: 0 })
  s.addText("Previsto, realizado e percentual de cada meta" + (opts.withFiscal ? ", com desmembramento por fiscal" : ""), { x: 0.7, y: 3.4, w: 12, h: 0.5, fontFace: "Calibri", fontSize: 18, color: "C9D6E3", margin: 0 })
  s.addText("Posição em " + asOf, { x: 0.7, y: 4.1, w: 12, h: 0.4, fontFace: "Calibri", fontSize: 14, color: "C9D6E3", margin: 0 })

  // Resumo
  s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "PANORAMA", "As 9 metas do setor")
  const rows = [[hdr("Nº"), hdr("Meta"), hdr("Previsto"), hdr("Realizado"), hdr("% atingido")]]
  for (const g of goals) rows.push([cell(g.id), lbl(SHORT[g.id]), cell(n(g.planned)), cell(n(g.done)), cell(g.pctText, { bold: true, color: color(g) })])
  tbl(s, rows, 0.5, 1.4, 12.3, [0.7, 6.6, 1.6, 1.7, 1.7], 0.5)
  note(s, "Previsto da meta 4 = 70% dos processos abertos no ano até 30/09, sem Projeto IA. Metas 5 e 6: realizado informado pela coordenação. Metas 7 e 8: realizado = autuações criadas pelos fiscais (sem Projeto IA).")

  // Cartões de metas
  const cards = async (kicker, heading, ids, foot) => {
    const sl = pres.addSlide({ masterName: "CONTEUDO" }); title(sl, kicker, heading)
    const w = ids.length === 1 ? 5.4 : 12.3 / ids.length - 0.2
    ids.forEach((id, i) => { const g = by(id); const x = 0.5 + i * (w + 0.3)
      sl.addShape(pres.shapes.RECTANGLE, { x, y: 1.5, w, h: 4.7, fill: { color: K.ice }, line: { color: K.line, width: 1 } })
      sl.addText("Meta " + id, { x: x + 0.2, y: 1.65, w: w - 0.4, h: 0.3, fontFace: "Calibri", fontSize: 12, bold: true, color: K.teal, margin: 0 })
      sl.addText(SHORT[id], { x: x + 0.2, y: 1.95, w: w - 0.4, h: 0.8, fontFace: "Cambria", fontSize: 16, bold: true, color: K.navy, margin: 0, valign: "top" })
      sl.addText(g.pctText, { x: x + 0.2, y: 2.85, w: w - 0.4, h: 0.9, fontFace: "Cambria", fontSize: 44, bold: true, color: color(g), margin: 0, align: "center" })
      const pctN = Math.min(100, parseFloat(String(g.pctText).replace(",", ".")) || 0)
      sl.addShape(pres.shapes.RECTANGLE, { x: x + 0.3, y: 3.9, w: w - 0.6, h: 0.18, fill: { color: "E3E9F2" }, line: { color: "E3E9F2", width: 0 } })
      sl.addShape(pres.shapes.RECTANGLE, { x: x + 0.3, y: 3.9, w: Math.max(0.02, (w - 0.6) * pctN / 100), h: 0.18, fill: { color: color(g) }, line: { color: color(g), width: 0 } })
      sl.addText([{ text: "Previsto: ", options: { color: K.mute } }, { text: n(g.planned), options: { bold: true } }, { text: "     Realizado: ", options: { color: K.mute } }, { text: n(g.done), options: { bold: true } }], { x: x + 0.2, y: 4.4, w: w - 0.4, h: 0.4, fontFace: "Calibri", fontSize: 14, color: K.navy, margin: 0, align: "center" })
    })
    if (ids.length === 1) { const g = by(ids[0])
      sl.addText(g.lines.filter((l) => !/^%/.test(l.label)).map((l) => ({ text: l.label + ": " + n(l.value), options: { breakLine: true } })), { x: 6.4, y: 1.7, w: 6.4, h: 4.2, fontFace: "Calibri", fontSize: 18, color: K.navy, margin: 0, valign: "top", paraSpaceAfter: 12 }) }
    if (foot) note(sl, foot)
  }
  await cards("ABERTURAS " + opts.year, "Metas 1 a 3 — abertura de processos", [1, 2, 3], "Realizado = processos abertos em " + opts.year + " por tipo de motivo (Prospecta PJ, Falta de RT, Prospecta PF).")
  await cards("META 4", "Meta 4 — 70% dos abertos até 30/09", [4], "Sem os processos do Projeto IA. Meta: arquivar até 31/12 70% dos processos abertos no ano até 30/09, por fiscal.")
  await cards("ESTOQUE ANTIGO", "Metas 5 e 6 — estoque antigo (80%)", [5, 6], "Realizado informado pela coordenação. Previsto = 80% do total da meta na época.")
  await cards("AUTUAÇÃO", "Metas 7 e 8 — multa de autuação (80%)", [7, 8], "Previsto = 80% da meta de abertura do tipo. Realizado = processos com Auto de Infração criado em " + opts.year + ".")
  await cards("PLENÁRIA", "Meta 9 — julgamento em Plenária", [9], "Encaminhado = processo com parecer do Conselheiro Relator lançado no ano.")

  // Desmembramento por fiscal
  if (opts.withFiscal) {
    const fiscalSlide = (kicker, heading, ids, foot) => {
      const sl = pres.addSlide({ masterName: "CONTEUDO" }); title(sl, kicker, heading)
      const fiscals = [...new Set(ids.flatMap((id) => (by(id).byFiscal.rows).map((r) => r[0])).filter((f) => !String(f).startsWith("Total")))]
      const head = [hdr("Fiscal"), ...ids.map((id) => hdr("Meta " + id))]
      const body = fiscals.map((f) => [lbl(fiscalShort(f)), ...ids.map((id) => { const r = by(id).byFiscal.rows.find((x) => x[0] === f); return cell(r ? n(r[1]) + " (" + r[2] + ")" : "—") })])
      body.push([lbl("Total", TOT), ...ids.map((id) => { const r = by(id).byFiscal.rows.find((x) => String(x[0]).startsWith("Total")); return cell(r ? n(r[1]) : "—", TOT) })])
      tbl(sl, [head, ...body], 0.5, 1.5, 12.3, [3.6, ...ids.map(() => 8.7 / ids.length)], 0.55)
      if (foot) note(sl, foot)
    }
    fiscalSlide("POR FISCAL", "Metas 1 a 3 — aberturas por fiscal", [1, 2, 3], "Entre parênteses, a participação de cada fiscal no total realizado." + (IA_NAME === "Projeto IA" ? "" : " " + IA_NAME + " responde pelo Projeto IA.") + "")
    const g4 = by(4); { const sl = pres.addSlide({ masterName: "CONTEUDO" }); title(sl, "POR FISCAL", "Meta 4 — abertos até 30/09 por fiscal")
      const head = g4.byFiscal.columns.map(hdr); const body = g4.byFiscal.rows.map((r) => r.map((v, i) => { const tot = String(r[0]).startsWith("Total"); return i ? cell(n(v), tot ? TOT : {}) : lbl(fiscalShort(v), tot ? TOT : {}) }))
      tbl(sl, [head, ...body], 0.5, 1.5, 12.3, [3.3, 1.7, 2.0, 1.8, 1.5, 2.0], 0.6)
      note(sl, "Feitos = processos abertos no ano até 30/09 que chegaram a fase final desde 01/01. Abertos em janeiro ficam na linha do Projeto IA, que aparece só para acompanhamento.") }
    fiscalSlide("POR FISCAL", "Metas 7 e 8 — autuações por fiscal", [7, 8], "Autuações criadas em " + opts.year + ", por fiscal e participação no total. Sem o Projeto IA." + (IA_NAME === "Projeto IA" ? "" : " " + IA_NAME + " responde pelo Projeto IA.") + "")
  }

  if (!merging()) addTeamSlide(pres) // equipe do setor antes da última lâmina (no arquivo único, uma vez no fim)
  s = pres.addSlide({ masterName: "CAPA" })
  s.addText("Obrigado", { x: 0.7, y: 2.8, w: 12, h: 1.2, fontFace: "Cambria", fontSize: 54, bold: true, color: K.white, margin: 0 })
  s.addText(REGIONAL.sigla + " • Coordenação de Fiscalização", { x: 0.7, y: 4.1, w: 12, h: 0.5, fontFace: "Calibri", fontSize: 18, color: K.gold, margin: 0 })
  s.addText(sourceNote(opts.asOf), { x: 0.7, y: 6.6, w: 11.9, h: 0.4, fontFace: "Calibri", fontSize: 12, color: "C9D6E3", margin: 0 })
  return await pres.write({ outputType: "arraybuffer" })
}

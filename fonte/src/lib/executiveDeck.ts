// @ts-nocheck — montagem do PPTX com pptxgenjs (opções de estilo são objetos literais extensos)
import { merging, newPres } from "./deckHost"
import { addTeamSlide } from "./teamSlide"
import { REGIONAL, deckFooter, sourceNote } from "./config"
import type { ExecutiveData } from "./executiveReport"

/** Gera o relatório executivo (PPTX, 6 slides) a partir dos dados já calculados. Carregado só sob demanda. */
export async function buildExecutiveDeck(D: ExecutiveData, opts: { consolidated?: boolean } = {}): Promise<ArrayBuffer> {
  const { default: pptxgen } = await import("pptxgenjs")
const K = { navy: "0B2545", blue: "13315C", teal: "1B998B", gold: "C8963E", ice: "EEF3F8", line: "C9D6E3", mute: "5C6B7A", white: "FFFFFF" };
const n = (v) => Number(v).toLocaleString("pt-BR");
const p1 = (v) => v.toFixed(1).replace(".", ",") + "%";
const pct = (vals, tot) => { const raw = vals.map((v) => v / tot * 1000), fl = raw.map(Math.floor); let r = 1000 - fl.reduce((a, b) => a + b, 0);
  raw.map((x, i) => [x - fl[i], i]).sort((a, b) => b[0] - a[0]).slice(0, r).forEach(([, i]) => fl[i]++); return fl.map((x) => x / 10); };
const pres = newPres(pptxgen); pres.layout = "LAYOUT_WIDE"; pres.theme = { headFontFace: "Cambria", bodyFontFace: "Calibri" };
pres.title = "Relatório Executivo • Exercício " + D.year; pres.author = REGIONAL.sigla + " — Coordenação de Fiscalização";
pres.defineSlideMaster({ title: "CAPA", background: { color: K.navy } });
pres.defineSlideMaster({ title: "CONTEUDO", background: { color: K.white }, slideNumber: { x: 12.3, y: 7.05, w: 0.6, h: 0.3, fontFace: "Calibri", fontSize: 10, color: K.mute },
  objects: [{ text: { text: deckFooter(), options: { x: 0.5, y: 7.05, w: 8, h: 0.3, fontFace: "Calibri", fontSize: 10, color: K.mute, margin: 0 } } }],
  slideNumber: { x: 12.3, y: 7.05, w: 0.6, h: 0.3, fontFace: "Calibri", fontSize: 10, color: K.mute } });
const hdr = (t) => ({ text: t, options: { bold: true, color: K.white, fill: { color: K.blue }, align: "center", valign: "middle", fontFace: "Calibri", fontSize: 10 } });
const cell = (t, o = {}) => ({ text: String(t), options: Object.assign({ fontFace: "Calibri", fontSize: 10, color: K.navy, align: "right", valign: "middle" }, o) });
const lbl = (t, o = {}) => cell(t, Object.assign({ align: "left" }, o));
const SUB = { bold: true, fill: { color: K.ice } }, TOT = { bold: true, color: K.white, fill: { color: K.navy } };
const tbl = (s, rows, x, y, w, colW, rh) => s.addTable(rows, { x, y, w, colW, rowH: rh, margin: [0, 0.06, 0, 0.06], border: { type: "solid", pt: 0.5, color: K.line }, autoPage: false });
// No arquivo único (Consolidada/"Todas"), o número segue a posição da lâmina no arquivo inteiro (pedido de 10/12/2026).
let slideNo = 0; const nx = () => String(merging() && pres.slides?.length ? (++slideNo, pres.slides.length) : ++slideNo).padStart(2, "0");
const title = (s, kicker, t) => { s.addText(kicker, { x: 0.5, y: 0.3, w: 12.3, h: 0.3, fontFace: "Calibri", fontSize: 12, bold: true, color: K.teal, margin: 0, isTextBox: true, charSpacing: 2 });
  s.addText(t, { x: 0.5, y: 0.6, w: 12.3, h: 0.6, fontFace: "Cambria", fontSize: 28, bold: true, color: K.navy, margin: 0, isTextBox: true }); };
const note = (s, t) => s.addText(t, { x: 0.5, y: 6.72, w: 12.3, h: 0.3, fontFace: "Calibri", fontSize: 10, color: K.mute, margin: 0, isTextBox: true });
const T = D.total, top = D.top, rowsN = top.length;
const pp = pct(top.map((r) => r[1]).concat([D.outros]), T), subP = Math.round(pp.slice(0, rowsN).reduce((a, b) => a + b, 0) * 10) / 10;

// CAPA (fora da Apresentação Consolidada, pedido de 10/12/2026)
let s;
if (!opts.consolidated) {
s = pres.addSlide({ masterName: "CAPA" });
s.addText("RELATÓRIO EXECUTIVO • EXERCÍCIO " + D.year, { x: 0.7, y: 1.0, w: 11.9, h: 0.5, fontFace: "Calibri", fontSize: 18, bold: true, color: K.gold, charSpacing: 3, margin: 0, isTextBox: true });
s.addText("Análise de Processos de Fiscalização por Município", { x: 0.7, y: 1.6, w: 11.9, h: 1.5, fontFace: "Cambria", fontSize: 44, bold: true, color: K.white, margin: 0, isTextBox: true });
s.addText(REGIONAL.nome + " • Coordenação de Fiscalização • Posição em " + new Date().toLocaleDateString("pt-BR"), { x: 0.7, y: 3.3, w: 11.9, h: 0.4, fontFace: "Calibri", fontSize: 16, color: "CADCFC", margin: 0, isTextBox: true });
const kp = [[n(T), "Processos da base analisada", "Processos de " + D.year], [n(D.municipios), "Municípios mapeados", n(D.semMunicipio) + " processos sem município informado"], [p1(D.top20 / T * 100), "Cobertura dos Top 20", n(D.top20) + " de " + n(T) + " processos"]];
kp.forEach((k, i) => { const x = 0.7 + i * 4.0;
  s.addShape(pres.ShapeType.roundRect, { x, y: 4.3, w: 3.7, h: 2.1, rectRadius: 0.12, fill: { color: K.blue }, line: { color: K.blue }, objectName: "Card KPI " + (i + 1) });
  s.addText(k[0], { x: x + 0.25, y: 4.45, w: 3.2, h: 0.9, fontFace: "Cambria", fontSize: 44, bold: true, color: K.white, margin: 0, isTextBox: true });
  s.addText(k[1], { x: x + 0.25, y: 5.3, w: 3.2, h: 0.4, fontFace: "Calibri", fontSize: 16, bold: true, color: K.gold, margin: 0, isTextBox: true });
  s.addText(k[2], { x: x + 0.25, y: 5.7, w: 3.2, h: 0.5, fontFace: "Calibri", fontSize: 12, color: "CADCFC", margin: 0, isTextBox: true }); });
}

// 01 PANORAMA
const interior = T - D.rms - D.semMunicipio, sp = pct([D.rms, interior, D.semMunicipio], T);
s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "SLIDE " + nx() + " • PANORAMA TERRITORIAL", "Salvador e região metropolitana concentram " + p1(sp[0]) + " dos processos");
[[n(D.salvador), "Salvador", p1(D.salvador / T * 100) + " do total"], [n(D.rms), "Região Metropolitana (inclui Salvador)", p1(sp[0]) + " do total"], [n(interior), "Interior da Bahia", p1(sp[1]) + " do total • " + n(D.semMunicipio) + " sem município (" + p1(sp[2]) + ")"]].forEach((c, i) => { const x = 0.5 + i * 4.15;
  s.addShape(pres.ShapeType.roundRect, { x, y: 1.45, w: 3.95, h: 1.55, rectRadius: 0.1, fill: { color: K.ice }, line: { color: K.line }, objectName: "Card " + c[1] });
  s.addText(c[0], { x: x + 0.2, y: 1.5, w: 3.5, h: 0.75, fontFace: "Cambria", fontSize: 40, bold: true, color: K.blue, margin: 0, isTextBox: true });
  s.addText(c[1], { x: x + 0.2, y: 2.25, w: 3.6, h: 0.3, fontFace: "Calibri", fontSize: 14, bold: true, color: K.navy, margin: 0, isTextBox: true });
  s.addText(c[2], { x: x + 0.2, y: 2.55, w: 3.6, h: 0.35, fontFace: "Calibri", fontSize: 11, color: K.mute, margin: 0, isTextBox: true }); });
s.addText("Ranking dos Top 5 municípios", { x: 0.5, y: 3.3, w: 6, h: 0.35, fontFace: "Cambria", fontSize: 18, bold: true, color: K.navy, margin: 0, isTextBox: true });
const r5 = [[hdr("#"), hdr("Município"), hdr("Processos"), hdr("% Part.")]].concat(top.slice(0, 5).map((r, i) => [cell(i + 1, { align: "center" }), lbl(r[0]), cell(n(r[1])), cell(p1(pp[i]))]));
const top5 = top.slice(0, 5).reduce((a, r) => a + r[1], 0), top5p = Math.round(pp.slice(0, 5).reduce((a, b) => a + b, 0) * 10) / 10;
r5.push([cell("", TOT), lbl("Top 5", TOT), cell(n(top5), TOT), cell(p1(top5p), TOT)]);
tbl(s, r5, 0.5, 3.75, 6.2, [0.6, 2.8, 1.5, 1.3], 0.38);
s.addText("Destaques do interior (processos)", { x: 7.2, y: 3.3, w: 5.6, h: 0.35, fontFace: "Cambria", fontSize: 18, bold: true, color: K.navy, margin: 0, isTextBox: true });
s.addChart(pres.charts.BAR, [{ name: "Processos", labels: D.interior.map((r) => r[0]), values: D.interior.map((r) => r[1]) }], { x: 7.2, y: 3.7, w: 5.6, h: 2.9, barDir: "bar", chartColors: [K.teal], showValue: true, dataLabelPosition: "outEnd", dataLabelColor: K.navy, dataLabelFontSize: 11, dataLabelFontFace: "Calibri", catAxisLabelColor: K.navy, catAxisLabelFontSize: 11, catAxisLabelFontFace: "Calibri", catAxisOrientation: "maxMin", valAxisHidden: true, valGridLine: { style: "none" }, showLegend: false, barGapWidthPct: 50 });
note(s, "Região Metropolitana: Salvador e os demais municípios da RMS. Interior: demais municípios da Bahia com município informado.");

// 02 TIPOLOGIA
s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "SLIDE " + nx() + " • TIPOLOGIA DA FISCALIZAÇÃO", "Processos por motivo e município — Top 20");
const tp = D.tipologia, G = ["Registro PJ", "Resp. Técnica", "Registro PF", "Inadimplência PJ", "Outros"];
let rows = [[hdr("Município")].concat(G.map(hdr), [hdr("Total"), hdr("% Part.")])];
tp.rows.forEach((r, i) => rows.push([lbl(r[0])].concat(r.slice(1).map((v) => cell(n(v))), [cell(n(r.slice(1).reduce((a, b) => a + b, 0)), { bold: true }), cell(p1(pp[i]))])));
const sumT = (a) => a.reduce((x, y) => x + y, 0);
rows.push([lbl("Subtotal Top 20", SUB)].concat(tp.subtotal.map((v) => cell(n(v), SUB)), [cell(n(sumT(tp.subtotal)), SUB), cell(p1(subP), SUB)]));
rows.push([lbl("Outros municípios / Não informado")].concat(tp.outros.map((v) => cell(n(v))), [cell(n(sumT(tp.outros)), { bold: true }), cell(p1(pp[rowsN]))]));
rows.push([lbl("TOTAL GERAL ESTADO", TOT)].concat(tp.estado.map((v) => cell(n(v), TOT)), [cell(n(sumT(tp.estado)), TOT), cell("100,0%", TOT)]));
tbl(s, rows, 0.5, 1.35, 12.3, [3.4, 1.3, 1.4, 1.3, 1.5, 1.1, 1.3, 1.0], 0.215);
note(s, "Motivo conforme campo MotivoFiscalizacao; sem motivo (" + n(D.semMotivo.total) + "): " + n(D.semMotivo.inferidos) + " classificados pelo Auto de Infração e " + n(D.semMotivo.semSinal) + " em Outros. Soma confere com " + n(T) + " processos.");

const pjSlide = (pj, kicker, headline) => {
s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "SLIDE " + nx() + " • " + kicker, headline + " — " + n(pj.estado[0]) + " processos");
const  pjp = pct(pj.rows.map((r) => r[1]).concat([pj.estado[0] - pj.subtotal[0]]), pj.estado[0]), pjSub = Math.round(pjp.slice(0, rowsN).reduce((a, b) => a + b, 0) * 10) / 10;
rows = [[hdr("Município"), hdr("Processos PJ"), hdr("% do total PJ"), hdr("Concluídos"), hdr("Em andamento")]];
pj.rows.forEach((r, i) => rows.push([lbl(r[0]), cell(n(r[1]), { bold: true }), cell(p1(pjp[i])), cell(n(r[2])), cell(n(r[1] - r[2]))]));
rows.push([lbl("Subtotal Top 20", SUB), cell(n(pj.subtotal[0]), SUB), cell(p1(pjSub), SUB), cell(n(pj.subtotal[1]), SUB), cell(n(pj.subtotal[0] - pj.subtotal[1]), SUB)]);
rows.push([lbl("Outros municípios / Não informado"), cell(n(pj.estado[0] - pj.subtotal[0]), { bold: true }), cell(p1(pjp[rowsN])), cell(n(pj.estado[1] - pj.subtotal[1])), cell(n((pj.estado[0] - pj.subtotal[0]) - (pj.estado[1] - pj.subtotal[1])))]);
rows.push([lbl("TOTAL GERAL ESTADO", TOT), cell(n(pj.estado[0]), TOT), cell("100,0%", TOT), cell(n(pj.estado[1]), TOT), cell(n(pj.estado[0] - pj.estado[1]), TOT)]);
tbl(s, rows, 0.5, 1.35, 8.9, [3.5, 1.4, 1.5, 1.3, 1.2], 0.215);
s.addShape(pres.ShapeType.roundRect, { x: 9.8, y: 1.35, w: 3.0, h: 2.3, rectRadius: 0.1, fill: { color: K.ice }, line: { color: K.line }, objectName: "Card concluídos" });
s.addText(p1(pj.estado[1] / pj.estado[0] * 100), { x: 10.0, y: 1.5, w: 2.6, h: 0.8, fontFace: "Cambria", fontSize: 40, bold: true, color: K.teal, margin: 0, isTextBox: true });
s.addText("dos processos PJ já concluídos (" + n(pj.estado[1]) + " de " + n(pj.estado[0]) + ")", { x: 10.0, y: 2.3, w: 2.6, h: 0.9, fontFace: "Calibri", fontSize: 14, color: K.navy, margin: 0, isTextBox: true });
note(s, "Concluído: processo com arquivamento ou notificação de débito no histórico. Municípios do Top 20 definidos pelo total de processos.");
};

// Motivos mais frequentes do exercício
s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "SLIDE " + nx() + " • MOTIVOS MAIS FREQUENTES", "Motivos mais frequentes — " + D.year);
const mv = D.motivos, mTop = mv.rows.slice(0, 10), mSub = mTop.reduce((a, r) => a + r.total, 0);
const mp = pct(mTop.map((r) => r.total).concat([mv.total - mSub]), mv.total), mpSub = Math.round(mp.slice(0, mTop.length).reduce((a, b) => a + b, 0) * 10) / 10;
rows = [[hdr("Motivo"), hdr("Processos"), hdr("% do total"), hdr("PF"), hdr("PJ")]];
mTop.forEach((r, i) => rows.push([lbl(r.motive), cell(n(r.total), { bold: true }), cell(p1(mp[i])), cell(n(r.pf)), cell(n(r.pj))]));
rows.push([lbl("Subtotal " + mTop.length + " motivos", SUB), cell(n(mSub), SUB), cell(p1(mpSub), SUB), cell(n(mTop.reduce((a, r) => a + r.pf, 0)), SUB), cell(n(mTop.reduce((a, r) => a + r.pj, 0)), SUB)]);
const mRestPf = mv.rows.slice(10).reduce((a, r) => a + r.pf, 0), mRestPj = mv.rows.slice(10).reduce((a, r) => a + r.pj, 0);
rows.push([lbl("Demais motivos (" + Math.max(0, mv.rows.length - 10) + ")"), cell(n(mv.total - mSub), { bold: true }), cell(p1(mp[mTop.length])), cell(n(mRestPf)), cell(n(mRestPj))]);
rows.push([lbl("TOTAL DO EXERCÍCIO", TOT), cell(n(mv.total), TOT), cell("100,0%", TOT), cell(n(mv.rows.reduce((a, r) => a + r.pf, 0)), TOT), cell(n(mv.rows.reduce((a, r) => a + r.pj, 0)), TOT)]);
tbl(s, rows, 0.5, 1.45, 12.3, [6.5, 1.4, 1.5, 1.45, 1.45], 0.34);
note(s, "Motivo informado na planilha; sem motivo, CPF = Falta de Registro Profissional, depois Auto de Infração e ofício de falta de registro. Inclui processos arquivados. Não identificados: " + n(mv.naoIdentificados) + ".");

// 03 PJ e 04 Inadimplência PJ (só quando há processos no ano)
pjSlide(D.pj, "PESSOA JURÍDICA", "Prospecta PJ");
if (D.inad.estado[0] > 0) pjSlide(D.inad, "INADIMPLÊNCIA PJ", "Inadimplência PJ");

// 04 PF e RT
s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "SLIDE " + nx() + " • PESSOAS FÍSICAS E RESPONSABILIDADE TÉCNICA", "Prospecta PF (" + n(D.pf.estado) + ") e Falta de RT (" + n(D.rt.estado) + ") por município");
[["Fiscalização Prospecta PF", D.pf, 0.5], ["Falta de Responsabilidade Técnica", D.rt, 6.85]].forEach(([nm, o, x]) => {
  s.addText(nm, { x, y: 1.35, w: 5.9, h: 0.35, fontFace: "Cambria", fontSize: 18, bold: true, color: K.navy, margin: 0, isTextBox: true });
  const sub = o.rows.reduce((a, r) => a + r[1], 0), pc = pct(o.rows.map((r) => r[1]).concat([o.estado - sub]), o.estado), ps = Math.round(pc.slice(0, o.rows.length).reduce((a, b) => a + b, 0) * 10) / 10;
  const rr = [[hdr("Município"), hdr("Processos"), hdr("% Part.")]];
  o.rows.forEach((r, i) => rr.push([lbl(r[0]), cell(n(r[1])), cell(p1(pc[i]))]));
  rr.push([lbl("Subtotal " + o.rows.length + " municípios", SUB), cell(n(sub), SUB), cell(p1(ps), SUB)]);
  rr.push([lbl("Demais municípios / Não informado"), cell(n(o.estado - sub)), cell(p1(pc[o.rows.length]))]);
  rr.push([lbl("TOTAL GERAL ESTADO", TOT), cell(n(o.estado), TOT), cell("100,0%", TOT)]);
  tbl(s, rr, x, 1.8, 5.95, [3.45, 1.4, 1.1], 0.33); });
note(s, "Fiscalização Prospecta PF inclui exercício ilegal/leigo. Municípios com mais processos em cada modalidade" + (D.pf.rows.length < 10 ? " (PF: apenas " + D.pf.rows.length + " municípios têm processos com município informado)." : "."));

// 05 TRAMITAÇÃO (fora da Consolidada: pedido de 10/12/2026)
if (!opts.consolidated) {
s = pres.addSlide({ masterName: "CONTEUDO" }); title(s, "SLIDE " + nx() + " • TRAMITAÇÃO OPERACIONAL", "Etapas formais do fluxo administrativo — Top 20");
const tr = D.tram, sums = [1, 2, 3, 4, 5, 6, 7].map((j) => tr.rows.reduce((a, r) => a + r[j], 0));
rows = [["Município", "Total", "Intimações", "Autos de Infração", "Defesas", "Parecer do Relator", "Recurso ao CFA", "Concluídos / Débito"].map(hdr)];
tr.rows.forEach((r) => rows.push([lbl(r[0]), cell(n(r[1]), { bold: true })].concat(r.slice(2).map((v) => cell(n(v))))));
rows.push([lbl("Subtotal Top 20", SUB)].concat(sums.map((v) => cell(n(v), SUB))));
rows.push([lbl("Outros municípios / Não informado")].concat(sums.map((v, j) => cell(n(tr.estado[j] - v)))));
rows.push([lbl("TOTAL GERAL ESTADO", TOT)].concat(tr.estado.map((v) => cell(n(v), TOT))));
tbl(s, rows, 0.5, 1.3, 12.3, [2.9, 1.0, 1.2, 1.4, 1.2, 1.5, 1.5, 1.6], 0.2);
note(s, "Etapas não excludentes. Defesas: defesa prévia e ao auto de infração. Parecer: Parecer do Conselheiro Relator. Recurso ao CFA: ofício de recurso, recurso apresentado, grau de recurso/remessa ou decisão do CFA. Concluídos: arquivamento ou notificação de débito.");
}

// ENCERRAMENTO
if (!merging()) addTeamSlide(pres) // equipe do setor antes da última lâmina (no arquivo único, uma vez no fim)
s = pres.addSlide({ masterName: "CAPA" });
s.addText("Obrigado", { x: 0.7, y: 2.6, w: 11.9, h: 1.5, fontFace: "Cambria", fontSize: 66, bold: true, color: K.white, margin: 0, isTextBox: true });
s.addText(REGIONAL.nome + " • Coordenação de Fiscalização", { x: 0.7, y: 4.2, w: 11.9, h: 0.5, fontFace: "Calibri", fontSize: 18, color: "CADCFC", margin: 0, isTextBox: true });
  s.addText(sourceNote(new Date()), { x: 0.7, y: 6.6, w: 11.9, h: 0.4, fontFace: "Calibri", fontSize: 12, color: "C9D6E3", margin: 0 })

  // Remove entradas de pasta do ZIP: alguns serviços em nuvem recusam PPTX com elas.
  const { default: JSZip } = await import("jszip")
  const source = await JSZip.loadAsync((await pres.write({ outputType: "arraybuffer" })) as ArrayBuffer)
  const zip = new JSZip()
  for (const name of Object.keys(source.files)) if (!source.files[name].dir) zip.file(name, await source.files[name].async("uint8array"), { createFolders: false })
  return zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" })
}

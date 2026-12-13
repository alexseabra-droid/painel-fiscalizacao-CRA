import { REGIONAL } from './config'
import { slideSeconds, type Storyboard, type VSlide } from './storyboard'

const W = 1280, H = 720
const C = { navy: '#13315C', blue: '#1F4E9C', gold: '#E2B93B', ice: '#EAF1FB', white: '#FFFFFF', teal: '#1B998B', soft: '#CADCFC' }

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = []; let line = ''
  for (const word of text.split(/\s+/)) { const test = line ? line + ' ' + word : word; if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word } else line = test }
  if (line) lines.push(line)
  return lines
}

export function drawSlide(ctx: CanvasRenderingContext2D, s: VSlide, index: number, total: number, progress = 0) {
  ctx.fillStyle = C.navy; ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = C.gold; ctx.fillRect(0, 0, W, 8)
  ctx.textBaseline = 'top'
  ctx.fillStyle = C.gold; ctx.font = 'bold 20px Calibri, Arial, sans-serif'; ctx.fillText(s.kicker.toUpperCase().slice(0, 80), 56, 34)
  ctx.fillStyle = C.white; ctx.font = 'bold 40px Cambria, Georgia, serif'
  const tl = wrap(ctx, s.title, W - 112).slice(0, 2); tl.forEach((l, i) => ctx.fillText(l, 56, 68 + i * 48))
  let y = 68 + tl.length * 48 + 22
  const bodyBottom = 550
  if (s.kpis?.length) {
    const k = s.kpis, gap = 20, w = (W - 112 - gap * (k.length - 1)) / k.length, h = 150
    k.forEach((c, i) => { const x = 56 + i * (w + gap)
      ctx.fillStyle = C.blue; ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill()
      ctx.fillStyle = C.white; ctx.font = `bold ${c.value.length > 9 ? 34 : 48}px Cambria, Georgia, serif`; ctx.fillText(c.value, x + 20, y + 16, w - 40)
      ctx.fillStyle = C.gold; ctx.font = 'bold 19px Calibri, Arial, sans-serif'; ctx.fillText(c.label, x + 20, y + 84, w - 40)
      if (c.sub) { ctx.fillStyle = C.soft; ctx.font = '15px Calibri, Arial, sans-serif'; ctx.fillText(c.sub, x + 20, y + 112, w - 40) } })
    y += h + 18
  }
  const tableH = s.table ? Math.min(s.table.length, 7) * 30 + 6 : 0
  if (s.bars?.length) {
    const area = bodyBottom - y - (s.table && !s.kpis ? 0 : 0), bars = s.bars.slice(0, 8)
    // Lado a lado com a tabela: barras ocupam 40% da largura e a tabela começa depois de um respiro (nada se sobrepõe).
    const side = Boolean(s.table && !s.kpis), barsW = side ? (W - 112) * 0.40 : W - 112, max = Math.max(...bars.map((b) => b.value), 1), rowH = Math.min(46, area / bars.length)
    ctx.font = '17px Calibri, Arial, sans-serif'; const labW = side ? Math.min(150, Math.max(...bars.map((b) => ctx.measureText(b.label).width)) + 14) : 230
    ctx.font = 'bold 17px Calibri, Arial, sans-serif'; const txtW = Math.max(...bars.map((b) => ctx.measureText(b.text).width)) + 12
    bars.forEach((b, i) => { const yy = y + i * rowH
      ctx.fillStyle = C.soft; ctx.font = '17px Calibri, Arial, sans-serif'; ctx.fillText(b.label, 56, yy + 8, labW - 10)
      const bw = Math.max(4, ((barsW - labW - txtW) * b.value) / max)
      ctx.fillStyle = C.teal; ctx.fillRect(56 + labW, yy + 6, bw, rowH - 14)
      ctx.fillStyle = C.white; ctx.font = 'bold 17px Calibri, Arial, sans-serif'; ctx.fillText(b.text, 56 + labW + bw + 8, yy + 8) })
    if (!s.table) y += bars.length * rowH
  }
  if (s.table) {
    const rows = s.table.slice(0, 14), cols = rows[0].length
    const side = Boolean(s.bars && !s.kpis)
    const x0 = side ? 56 + (W - 112) * 0.44 : 56, tw = side ? (W - 112) * 0.56 : W - 112
    const rh = Math.max(20, Math.min(30, Math.floor((bodyBottom - y) / rows.length))), fs = rh < 26 ? 13 : 15
    const first = cols > 3 ? tw * 0.28 : tw * 0.4, other = (tw - first) / (cols - 1)
    rows.forEach((r, i) => { const yy = y + i * rh, last = i === rows.length - 1 && /TOTAL/i.test(String(r[0]))
      ctx.fillStyle = i === 0 ? C.blue : last ? 'rgba(226,185,59,0.28)' : i % 2 ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.02)'; ctx.fillRect(x0, yy, tw, rh - 2)
      ctx.fillStyle = C.white; ctx.font = `${i === 0 || last ? 'bold ' : ''}${fs}px Calibri, Arial, sans-serif`
      r.forEach((cell, j) => { const cx = x0 + 8 + (j === 0 ? 0 : first + (j - 1) * other); const w = (j === 0 ? first : other) - 12; ctx.textAlign = 'left'; ctx.fillText(String(cell), cx, yy + (rh - fs) / 2 - 1, w) }) })
  }
  if (s.source) { ctx.fillStyle = C.soft; ctx.font = '16px Calibri, Arial, sans-serif'; ctx.textAlign = 'left'; ctx.fillText(s.source, 56, 552) }
  // legenda (roteiro)
  ctx.fillStyle = 'rgba(0,0,0,0.38)'; ctx.fillRect(0, 568, W, 124)
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 692, W, 28)
  ctx.fillStyle = C.white; ctx.font = '20px Calibri, Arial, sans-serif'
  // Legenda em páginas de 4 linhas: textos longos não são cortados, a legenda avança ao longo do quadro.
  const cap = wrap(ctx, s.narration, W - 112), pages = Math.max(1, Math.ceil(cap.length / 4)), page = Math.min(pages - 1, Math.floor(progress * pages))
  cap.slice(page * 4, page * 4 + 4).forEach((l, i) => ctx.fillText(l, 56, 578 + i * 27))
  if (pages > 1) { ctx.fillStyle = C.gold; ctx.font = '13px Calibri, Arial, sans-serif'; ctx.fillText(`legenda ${page + 1}/${pages}`, 56, 698) }
  ctx.fillStyle = C.soft; ctx.font = '13px Calibri, Arial, sans-serif'; const foot = `Painel da Fiscalização • ${REGIONAL.sigla}`; ctx.fillText(foot, (W - ctx.measureText(foot).width) / 2, 698)
  // Número do quadro bem visível, no canto (pedido de 10/12/2026)
  ctx.fillStyle = C.gold; ctx.font = 'bold 20px Calibri, Arial, sans-serif'; const num = `${index + 1} / ${total}`; ctx.fillText(num, W - 56 - ctx.measureText(num).width, 695)
}

export type VideoResult = { blob: Blob; ext: 'webm' | 'mp4'; seconds: number }

/** Grava o vídeo no próprio navegador (canvas + MediaRecorder), sem enviar nada para fora. Sem áudio. */
export async function makeVideo(sb: Storyboard, fixed: number | 'auto', onProgress: (done: number, total: number) => void, signal?: { cancelled: boolean }): Promise<VideoResult> {
  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) throw new Error('Este navegador não grava vídeo. Use o Chrome ou o Edge no computador.')
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H
  const ctx = canvas.getContext('2d')!
  const types = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
  const mime = types.find((t) => MediaRecorder.isTypeSupported(t)) || ''
  const stream = canvas.captureStream(15)
  const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: 2_500_000 })
  const chunks: BlobPart[] = []
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }
  const done = new Promise<void>((resolve) => { rec.onstop = () => resolve() })
  drawSlide(ctx, sb.slides[0], 0, sb.slides.length)
  rec.start(500)
  let seconds = 0
  for (let i = 0; i < sb.slides.length; i += 1) {
    if (signal?.cancelled) break
    const dur = slideSeconds(sb.slides[i], fixed); seconds += dur
    drawSlide(ctx, sb.slides[i], i, sb.slides.length); onProgress(i, sb.slides.length)
    // redesenha a cada 200 ms para o fluxo continuar gerando quadros
    const start = performance.now(), end = start + dur * 1000
    while (performance.now() < end && !signal?.cancelled) { await new Promise((r) => setTimeout(r, 200)); drawSlide(ctx, sb.slides[i], i, sb.slides.length, (performance.now() - start) / (dur * 1000)) }
  }
  rec.stop(); await done
  if (signal?.cancelled) throw new Error('Gravação cancelada.')
  onProgress(sb.slides.length, sb.slides.length)
  const type = rec.mimeType || mime || 'video/webm'
  return { blob: new Blob(chunks, { type }), ext: type.includes('mp4') ? 'mp4' : 'webm', seconds }
}

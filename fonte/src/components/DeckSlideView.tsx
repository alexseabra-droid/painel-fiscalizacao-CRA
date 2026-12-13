// Desenha na tela uma lâmina gravada do PPTX (deckHost.captureDecks): mesmas posições, cores, tabelas e gráficos do arquivo baixado.
import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import type { DeckItem, DeckModel, DeckSlideModel } from '../lib/deckHost'

/* eslint-disable @typescript-eslint/no-explicit-any */
const PX = 100 // pixels por polegada (lâmina 13,333 × 7,5 pol. = 1333 × 750)
export const SLIDE_W = 1333.3, SLIDE_H = 750
const pt = (v: number) => (v * PX) / 72
const col = (c?: string) => (c ? (c.startsWith('#') ? c : `#${c}`) : undefined)
const font = (f?: string) => (f ? `${f.includes('Cambria') ? 'Cambria, Georgia, "Times New Roman", serif' : 'Calibri, Carlito, "Segoe UI", Arial, sans-serif'}` : 'Calibri, Carlito, "Segoe UI", Arial, sans-serif')
const box = (o: any): CSSProperties => ({ position: 'absolute', left: (o.x || 0) * PX, top: (o.y || 0) * PX, width: (o.w || 0) * PX, height: (o.h || 0) * PX })
const fillOf = (f: any) => (f?.color ? (f.transparency ? `${col(f.color)}${Math.round((1 - f.transparency / 100) * 255).toString(16).padStart(2, '0')}` : col(f.color)) : undefined)

/** Texto do pptxgenjs: string (com \n) ou lista de trechos com opções próprias. */
function runs(t: any, base: any): ReactNode {
  if (t == null) return null
  if (!Array.isArray(t)) return String(t).split('\n').map((l, i, a) => <span key={i}>{l}{i < a.length - 1 && <br />}</span>)
  return t.map((r: any, i: number) => {
    const o = { ...base, ...(r.options || {}) }
    return <span key={i} style={{ fontWeight: o.bold ? 700 : undefined, color: col(o.color), fontSize: o.fontSize ? pt(o.fontSize) : undefined, fontFamily: o.fontFace ? font(o.fontFace) : undefined }}>{String(r.text ?? '')}{(r.options?.breakLine) && <br />}</span>
  })
}

function TextItem({ t, o }: { t: any; o: any }) {
  const m = o.margin === undefined ? 0.1 * PX : Array.isArray(o.margin) ? undefined : pt(o.margin)
  const pad = Array.isArray(o.margin) ? o.margin.map((v: number) => `${pt(v)}px`).join(' ') : `${m}px`
  const style: CSSProperties = {
    ...box(o), display: 'flex', flexDirection: 'column', justifyContent: o.valign === 'middle' || o.valign === 'ctr' ? 'center' : o.valign === 'bottom' ? 'flex-end' : (o.valign ? 'flex-start' : 'center'),
    padding: pad, boxSizing: 'border-box', overflow: 'hidden', background: fillOf(o.fill), border: o.line?.color ? `${(o.line.width || 0.75) * PX / 72}px solid ${col(o.line.color)}` : undefined,
    fontFamily: font(o.fontFace), fontSize: pt(o.fontSize || 18), fontWeight: o.bold ? 700 : 400, color: col(o.color) || '#000', textAlign: (o.align === 'ctr' ? 'center' : o.align) || 'left',
    letterSpacing: o.charSpacing ? pt(o.charSpacing) : undefined, lineHeight: 1.15, whiteSpace: 'normal', wordBreak: 'break-word',
  }
  return <div style={style} data-fit={o.fit === 'shrink' ? '1' : undefined}><div>{runs(t, {})}</div></div>
}

function ShapeItem({ shape, o }: { shape: string; o: any }) {
  const st: CSSProperties = { ...box(o), background: fillOf(o.fill), boxSizing: 'border-box', border: o.line?.color && o.line.type !== 'none' && (o.line.width ?? 1) > 0 ? `${Math.max(0.5, ((o.line.width || 0.75) * PX) / 72)}px solid ${col(o.line.color)}` : undefined }
  if (shape === 'roundRect') st.borderRadius = Math.min((o.rectRadius ?? 0.1) * PX, ((o.h || 0) * PX) / 2)
  if (shape === 'ellipse') st.borderRadius = '50%'
  if (shape === 'line') { st.height = 0; st.background = undefined; st.borderTop = `${Math.max(1, ((o.line?.width || 1) * PX) / 72)}px solid ${col(o.line?.color) || '#000'}`; st.border = undefined }
  return <div style={st} />
}

function TableItem({ rows, o }: { rows: any[][]; o: any }) {
  const colW: number[] = Array.isArray(o.colW) ? o.colW : rows[0] ? rows[0].map(() => (o.w || 1) / rows[0].length) : []
  const rowH = (i: number) => (Array.isArray(o.rowH) ? o.rowH[i] : o.rowH) || 0.3
  const mg = Array.isArray(o.margin) ? o.margin : [o.margin ?? 0.05, o.margin ?? 0.05, o.margin ?? 0.05, o.margin ?? 0.05]
  const pad = mg.map((v: number) => `${v > 1 ? pt(v) : v * PX}px`)
  const bd = o.border, edge = (b: any) => (b && b.type !== 'none' ? `${Math.max(0.5, ((b.pt || 0.5) * PX) / 72)}px solid ${col(b.color) || '#999'}` : 'none')
  return <table style={{ position: 'absolute', left: (o.x || 0) * PX, top: (o.y || 0) * PX, width: colW.reduce((a, b) => a + b, 0) * PX, borderCollapse: 'collapse', tableLayout: 'fixed', fontFamily: font(o.fontFace), fontSize: pt(o.fontSize || 12), color: col(o.color) || '#000' }}>
    <colgroup>{colW.map((w, i) => <col key={i} style={{ width: w * PX }} />)}</colgroup>
    <tbody>{rows.map((r, i) => <tr key={i} style={{ height: rowH(i) * PX }}>{r.map((c: any, j: number) => {
      const co = typeof c === 'object' && c !== null ? c.options || {} : {}, text = typeof c === 'object' && c !== null ? c.text : c
      const b = co.border || bd, bs = Array.isArray(b) ? b.map(edge) : [edge(b), edge(b), edge(b), edge(b)]
      return <td key={j} colSpan={co.colspan} rowSpan={co.rowspan} style={{ padding: `${pad[0]} ${pad[1]} ${pad[2]} ${pad[3]}`, background: fillOf(co.fill || o.fill), color: col(co.color || o.color), fontWeight: co.bold || o.bold ? 700 : 400, fontSize: co.fontSize ? pt(co.fontSize) : undefined, fontFamily: co.fontFace ? font(co.fontFace) : undefined,
        textAlign: (co.align || o.align || 'left') === 'ctr' ? 'center' : co.align || o.align || 'left', verticalAlign: (co.valign || o.valign) === 'middle' ? 'middle' : (co.valign || o.valign) === 'bottom' ? 'bottom' : (co.valign || o.valign ? 'top' : 'middle'),
        borderTop: bs[0], borderRight: bs[1], borderBottom: bs[2], borderLeft: bs[3], overflow: 'hidden', lineHeight: 1.1, wordBreak: 'break-word' }}>{runs(text, {})}</td>
    })}</tr>)}</tbody>
  </table>
}

/** Número com o formato do rótulo do gráfico ('"R$" #,##0', '#,##0', '0"%"'...). */
function fmt(v: number, code?: string) {
  const dec = code && /0\.(0+)/.exec(code)?.[1].length || 0
  const num = v.toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec })
  if (!code) return v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
  const pre = /^"([^"]*)"/.exec(code)?.[1], suf = /"([^"]*)"$/.exec(code)?.[1]
  return `${pre ? `${pre} ` : ''}${num}${suf && !pre ? suf : ''}`.replace(/\s+/g, ' ')
}

function ChartItem({ type, data, o }: { type: string; data: any[]; o: any }) {
  const W = (o.w || 5) * PX, H = (o.h || 3) * PX, colors = (o.chartColors || ['1B998B', '0B2545', 'C8963E', '6C8EBF', 'B42318', '7A5195']).map(col)
  const labels: string[] = data[0]?.labels || [], series = data.filter((s) => s.values?.length)
  const legend = o.showLegend === true || (o.showLegend !== false && series.length > 1 && type === 'line')
  const fs = pt(o.catAxisLabelFontSize || 11), dfs = pt(o.dataLabelFontSize || 10)
  const out: ReactNode[] = []
  const titleH = o.showTitle && o.title ? pt(o.titleFontSize || 12) + 8 : 0
  if (titleH) out.push(<text key="t" x={W / 2} y={pt(o.titleFontSize || 12)} textAnchor="middle" fontSize={pt(o.titleFontSize || 12)} fill="#0B2545" fontWeight={700}>{o.title}</text>)
  const legH = legend ? pt(o.legendFontSize || 11) + 14 : 0
  const all = series.flatMap((s) => s.values.map(Number)), maxV = o.valAxisMaxVal ?? Math.max(1, ...all) * (o.showValue ? 1.15 : 1.05), minV = o.valAxisMinVal ?? 0
  if (type === 'bar' && o.barDir === 'bar') {
    // barras horizontais: rótulos à esquerda
    const labW = Math.min(W * 0.4, Math.max(...labels.map((l) => l.length)) * fs * 0.55 + 10), top = titleH + 4, ph = H - top - legH - 4
    const order = o.catAxisOrientation === 'maxMin' ? labels.map((_, i) => i) : labels.map((_, i) => labels.length - 1 - i)
    const band = ph / Math.max(1, labels.length), bw = band * (1 - (o.barGapWidthPct ?? 50) / 200)
    order.forEach((li, pos) => {
      const y = top + pos * band
      out.push(<text key={`l${li}`} x={labW - 6} y={y + band / 2} textAnchor="end" dominantBaseline="middle" fontSize={fs} fill={col(o.catAxisLabelColor) || '#0B2545'}>{labels[li]}</text>)
      series.forEach((s, si) => { const v = Number(s.values[li]) || 0, w = ((v - minV) / (maxV - minV)) * (W - labW - 60), h = bw / series.length, yy = y + (band - bw) / 2 + si * h
        out.push(<rect key={`b${li}-${si}`} x={labW} y={yy} width={Math.max(0, w)} height={h} fill={colors[si % colors.length]} />)
        if (o.showValue) out.push(<text key={`v${li}-${si}`} x={labW + w + 5} y={yy + h / 2} dominantBaseline="middle" fontSize={dfs} fill={col(o.dataLabelColor) || '#0B2545'}>{fmt(v, o.dataLabelFormatCode)}</text>) })
    })
  } else {
    const valAxis = !o.valAxisHidden, axW = valAxis ? Math.max(...[maxV, minV].map((v) => fmt(v, o.valAxisLabelFormatCode).length)) * fs * 0.55 + 12 : 4
    const top = titleH + (o.showValue ? dfs + 6 : 8), bottom = H - legH - fs - 10, left = axW, right = W - 8, ph = bottom - top, pw = right - left
    const yOf = (v: number) => bottom - ((v - minV) / (maxV - minV)) * ph
    const grid = o.valGridLine?.style === 'none' ? null : o.valGridLine?.color || 'E3E9F2', step = o.valAxisMajorUnit || niceStep(maxV - minV)
    if (valAxis || grid) for (let v = minV; v <= maxV + 1e-9; v += step) {
      if (grid) out.push(<line key={`g${v}`} x1={left} x2={right} y1={yOf(v)} y2={yOf(v)} stroke={col(grid)} strokeWidth={0.7} />)
      if (valAxis) out.push(<text key={`a${v}`} x={left - 6} y={yOf(v)} textAnchor="end" dominantBaseline="middle" fontSize={pt(o.valAxisLabelFontSize || 10)} fill="#5C6B7A">{fmt(v, o.valAxisLabelFormatCode)}</text>)
    }
    out.push(<line key="base" x1={left} x2={right} y1={bottom} y2={bottom} stroke="#9AA8B8" strokeWidth={0.8} />)
    const band = pw / Math.max(1, labels.length)
    labels.forEach((l, i) => out.push(<text key={`c${i}`} x={left + band * (i + 0.5)} y={bottom + fs + 2} textAnchor="middle" fontSize={fs} fill={col(o.catAxisLabelColor) || '#333'}>{l}</text>))
    if (type === 'line') series.forEach((s, si) => {
      const c = (o.chartColors && colors[si % colors.length]) || colors[si % colors.length], pts = s.values.map((v: any, i: number) => (v === null || v === '' || v === undefined ? null : [left + band * (i + 0.5), yOf(Number(v))]))
      const d = pts.reduce((acc: string, p: any, i: number) => (p ? acc + `${acc && pts[i - 1] ? 'L' : 'M'}${p[0]},${p[1]}` : acc), '')
      out.push(<path key={`s${si}`} d={d} fill="none" stroke={c} strokeWidth={((o.lineSize || 2) * PX) / 72} />)
      if (o.lineDataSymbol !== 'none') pts.forEach((p: any, i: number) => p && out.push(<circle key={`p${si}-${i}`} cx={p[0]} cy={p[1]} r={((o.lineDataSymbolSize || 6) * PX) / 72 / 2} fill={c} />))
    })
    else {
      const gw = band * (1 - Math.min(0.9, (o.barGapWidthPct ?? 150) / 300)), bw = gw / series.length
      series.forEach((s, si) => s.values.forEach((v: any, i: number) => { const val = Number(v) || 0, x = left + band * i + (band - gw) / 2 + si * bw, y = yOf(val)
        out.push(<rect key={`r${si}-${i}`} x={x} y={y} width={bw} height={Math.max(0, bottom - y)} fill={colors[si % colors.length]} />)
        if (o.showValue) out.push(<text key={`t${si}-${i}`} x={x + bw / 2} y={y - 4} textAnchor="middle" fontSize={dfs} fill={col(o.dataLabelColor) || '#0B2545'}>{fmt(val, o.dataLabelFormatCode)}</text>) }))
    }
  }
  if (legend) { let x = 0; const items = series.map((s, si) => { const w = String(s.name).length * pt(o.legendFontSize || 11) * 0.55 + 26; const g = <g key={`lg${si}`} transform={`translate(${x},0)`}><rect y={-5} width={14} height={10} fill={colors[si % colors.length]} /><text x={18} dominantBaseline="middle" fontSize={pt(o.legendFontSize || 11)} fill="#333">{s.name}</text></g>; x += w; return g })
    out.push(<g key="leg" transform={`translate(${Math.max(0, (W - x) / 2)},${H - legH / 2})`}>{items}</g>) }
  return <svg style={{ ...box(o), overflow: 'visible', fontFamily: font('Calibri') }} width={W} height={H} viewBox={`0 0 ${W} ${H}`}>{out}</svg>
}
function niceStep(range: number) { const raw = range / 5, p = Math.pow(10, Math.floor(Math.log10(raw || 1))), n = raw / p; return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * p }

function Item({ it }: { it: DeckItem }) {
  if (it.k === 'text') return <TextItem t={it.t} o={it.o} />
  if (it.k === 'shape') return <ShapeItem shape={it.shape} o={it.o} />
  if (it.k === 'table') return <TableItem rows={it.rows} o={it.o} />
  if (it.k === 'chart') return <ChartItem type={it.type} data={it.data} o={it.o} />
  const src = it.o.data ? (String(it.o.data).startsWith('data:') ? it.o.data : `data:${it.o.data}`) : it.o.path
  return <img src={src} alt={it.o.altText || ''} style={{ ...box(it.o), objectFit: 'contain' }} />
}

/** Itens do mestre (fundo, rodapé, faixa) no formato dos itens da lâmina. */
function masterItems(m: any): DeckItem[] {
  return (m?.objects || []).map((ob: any) => ob.text ? { k: 'text', t: ob.text.text, o: ob.text.options || {} } : ob.rect ? { k: 'shape', shape: 'rect', o: ob.rect } : ob.line ? { k: 'shape', shape: 'line', o: ob.line } : ob.image ? { k: 'image', o: ob.image } : null).filter(Boolean)
}

/** Uma lâmina do PPTX na tela (1333 × 750), ajustada ao tamanho disponível. */
export function DeckSlideView({ model, slide, index, width }: { model: DeckModel; slide: DeckSlideModel; index: number; width: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const m = slide.master ? model.masters[slide.master] : null, bg = slide.bg || m?.background
  // textos com "fit: shrink" (títulos longos): diminui a fonte até caber, como o PowerPoint
  useLayoutEffect(() => {
    ref.current?.querySelectorAll<HTMLDivElement>('[data-fit]').forEach((el) => {
      let size = parseFloat(el.style.fontSize), n = 0
      while (el.scrollHeight > el.clientHeight + 1 && size > 8 && n++ < 40) { size *= 0.94; el.style.fontSize = `${size}px` }
    })
  }, [slide])
  // Número em todas as lâminas (pedido de 10/12/2026): sem número no mestre (capas e encerramento), no mesmo lugar, em cor clara.
  const num = m?.slideNumber || { x: 12.3, y: 7.05, w: 0.6, h: 0.3, fontFace: 'Calibri', fontSize: 10, color: 'C9D6E3' }
  return <div style={{ width, height: (width * SLIDE_H) / SLIDE_W, overflow: 'hidden', position: 'relative' }}>
    <div ref={ref} style={{ position: 'absolute', left: 0, top: 0, width: SLIDE_W, height: SLIDE_H, transform: `scale(${width / SLIDE_W})`, transformOrigin: '0 0', background: fillOf(bg) || '#fff', overflow: 'hidden' }}>
      {masterItems(m).map((it, i) => <Item key={`m${i}`} it={it} />)}
      {slide.items.map((it, i) => <Item key={i} it={it} />)}
      {<div style={{ ...box(num), fontFamily: font(num.fontFace), fontSize: pt(num.fontSize || 10), color: col(num.color) || '#666', textAlign: 'right', display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>{index + 1}</div>}
    </div>
  </div>
}

/** Texto para a voz do Claude numa lâmina do PPTX: as notas, se houver; senão, o título e os destaques. */
/** Todo o texto escrito na lâmina (textos e tabelas), para o tempo de leitura. */
export function deckSlideText(slide: DeckSlideModel): string {
  const cell = (c: any) => (c && typeof c === 'object' ? String(c.text ?? '') : String(c ?? ''))
  return slide.items.map((i: any) => i.k === 'text' ? (Array.isArray(i.t) ? i.t.map((r: any) => r.text).join(' ') : String(i.t ?? '')) : i.k === 'table' ? i.rows.flat().map(cell).join(' ') : i.k === 'chart' ? (i.data || []).flatMap((d: any) => d.labels || []).join(' ') : '').join(' ')
}
export function slideNarration(slide: DeckSlideModel): string {
  if (slide.notes) return slide.notes
  const texts = slide.items.filter((i): i is Extract<DeckItem, { k: 'text' }> => i.k === 'text').map((i) => ({ s: Array.isArray(i.t) ? i.t.map((r: any) => r.text).join(' ') : String(i.t ?? ''), size: i.o.fontSize || 18 }))
    .filter((x) => x.s.trim() && !/^(SLIDE \d+|.*•.*COORDENA)/i.test(x.s))
  const title = [...texts].sort((a, b) => b.size - a.size)[0]?.s || ''
  return title.replace(/\s+/g, ' ').trim() + '.'
}

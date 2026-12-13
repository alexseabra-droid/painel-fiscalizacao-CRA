/** Gráficos como imagem (PNG): aparecem em qualquer visualizador de PPTX, ao contrário dos gráficos nativos. */
export type LineSeries = { name: string; color: string; values: number[] }

const FONT = "Calibri, Carlito, 'Liberation Sans', Arial, sans-serif"
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Linhas de evolução (valores em % de 0 a 100) com uma linha tracejada de meta. Largura fixa de 1200 px. */
export function lineChartSvg(opts: { labels: string[]; series: LineSeries[]; meta: { name: string; value: number; color: string } | null; height: number }) {
  const W = 1200, H = opts.height, L = 90, R = 64, T = 24, B = 110
  const n = opts.labels.length
  const x = (i: number) => L + (n === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (n - 1))
  const y = (v: number) => T + (1 - Math.max(0, Math.min(100, v)) / 100) * (H - T - B)
  const grid = [0, 25, 50, 75, 100].map((g) => `<line x1="${L}" x2="${W - R}" y1="${y(g)}" y2="${y(g)}" stroke="#e3e9f2" stroke-width="2"/><text x="${L - 14}" y="${y(g) + 9}" font-size="26" text-anchor="end" fill="#5c6b7a" font-family="${FONT}">${g}%</text>`).join('')
  const step = Math.ceil(n / 12)
  const xl = opts.labels.map((l, i) => (i % step === 0 || i === n - 1 ? `<text x="${x(i)}" y="${H - B + 34}" font-size="24" text-anchor="middle" fill="#5c6b7a" font-family="${FONT}">${esc(l)}</text>` : '')).join('')
  const lines = opts.series.map((s) => `<polyline points="${s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')}" fill="none" stroke="#${s.color}" stroke-width="5" stroke-linejoin="round"/>` + s.values.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="7" fill="#${s.color}"/>`).join('')).join('')
  const m = opts.meta
  const meta = m ? `<line x1="${L}" x2="${W - R}" y1="${y(m.value)}" y2="${y(m.value)}" stroke="#${m.color}" stroke-width="4" stroke-dasharray="14 10"/>` : ''
  const items = [...opts.series.map((s) => ({ name: s.name, color: s.color, dash: false })), ...(m ? [{ name: m.name, color: m.color, dash: true }] : [])]
  const itemW = (W - L - R) / items.length
  const legend = items.map((it, i) => { const lx = L + i * itemW; return `<line x1="${lx}" x2="${lx + 46}" y1="${H - 30}" y2="${H - 30}" stroke="#${it.color}" stroke-width="${it.dash ? 4 : 5}"${it.dash ? ' stroke-dasharray="10 7"' : ''}/><text x="${lx + 58}" y="${H - 21}" font-size="24" fill="#0b2545" font-family="${FONT}">${esc(it.name.length > 28 ? it.name.slice(0, 27) + '…' : it.name)}</text>` }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#ffffff"/>${grid}${meta}${lines}${xl}${legend}</svg>`
}

/** Barras (contagens) com o valor sobre cada barra e título. Largura fixa de 1200 px. */
export function barChartSvg(opts: { labels: string[]; values: number[]; color: string; title: string; height: number }) {
  const W = 1200, H = opts.height, L = 30, R = 30, T = 100, B = 80
  const n = opts.values.length, max = Math.max(1, ...opts.values)
  const slot = (W - L - R) / n, bw = Math.min(slot * 0.62, 90)
  const bars = opts.values.map((v, i) => { const h = (v / max) * (H - T - B), cx = L + slot * i + slot / 2
    return `<rect x="${cx - bw / 2}" y="${H - B - h}" width="${bw}" height="${h}" fill="#${opts.color}" rx="4"/><text x="${cx}" y="${H - B - h - 12}" font-size="36" font-weight="700" text-anchor="middle" fill="#0b2545" font-family="${FONT}">${v}</text><text x="${cx}" y="${H - B + 42}" font-size="30" text-anchor="middle" fill="#5c6b7a" font-family="${FONT}">${esc(opts.labels[i])}</text>` }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#ffffff"/><text x="${W / 2}" y="52" font-size="42" font-weight="700" text-anchor="middle" fill="#0b2545" font-family="${FONT}">${esc(opts.title)}</text><line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="#c9d6e3" stroke-width="2"/>${bars}</svg>`
}

/**
 * Converte SVG em PNG (data URL sem o prefixo "data:"). No navegador usa canvas; em Node, o @resvg/resvg-js se estiver instalado
 * (só nos testes). Devolve null se não houver conversor: o chamador usa o gráfico nativo do PowerPoint.
 */
export async function svgToPng(svg: string, width: number, height: number): Promise<string | null> {
  try {
    if (typeof document !== 'undefined') {
      const img = new Image()
      await new Promise<void>((resolve, reject) => { img.onload = () => resolve(); img.onerror = () => reject(new Error('svg')); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) })
      const canvas = document.createElement('canvas')
      canvas.width = width; canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) return null
      ctx.drawImage(img, 0, 0, width, height)
      return canvas.toDataURL('image/png').replace(/^data:/, '')
    }
    const name = '@resvg/resvg-js'
    const { Resvg } = await import(/* @vite-ignore */ name)
    const png: Uint8Array = new Resvg(svg, { fitTo: { mode: 'width', value: width }, font: { loadSystemFonts: true } }).render().asPng()
    return 'image/png;base64,' + Buffer.from(png).toString('base64')
  } catch { return null }
}

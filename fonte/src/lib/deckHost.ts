// @ts-nocheck — pptxgenjs sem tipos completos
/**
 * Junta várias apresentações num único PPTX ("Todas as apresentações", para escolher as lâminas).
 * Cada construtor de apresentação cria o arquivo com `newPres(pptxgen)`; durante `mergeDecks` ele recebe uma
 * fachada que desenha no arquivo comum (mestres renomeados por apresentação para não se misturarem).
 */
import { addTeamSlide } from './teamSlide'

let sink: null | { real: any; n: number; empty: ArrayBuffer; masters: Record<string, any>; bare: { slide: any; master?: string }[] } = null

/** Modelo de uma lâmina, gravado com as mesmas chamadas do pptxgenjs (para mostrar na reunião exatamente o que vai no PPTX). */
export type DeckItem = { k: 'text'; t: any; o: any } | { k: 'shape'; shape: string; o: any } | { k: 'table'; rows: any[][]; o: any } | { k: 'chart'; type: string; data: any[]; o: any } | { k: 'image'; o: any }
export type DeckSlideModel = { master?: string; bg?: any; items: DeckItem[]; notes: string }
export type DeckModel = { masters: Record<string, any>; slides: DeckSlideModel[] }
let capturing: null | { model: DeckModel; n: number; real: any; empty: ArrayBuffer; merged: boolean } = null

function recorder(Ctor: any) {
  const cap = capturing!, prefix = `D${++cap.n}_`, consts = cap.real || (cap.real = new Ctor())
  return new Proxy({}, {
    get(_, k) {
      if (k === 'defineSlideMaster') return (o) => { cap.model.masters[prefix + o.title] = o }
      if (k === 'addSlide') return (o: any = {}) => {
        const sl: DeckSlideModel = { master: o.masterName ? prefix + o.masterName : undefined, items: [], notes: '' }; cap.model.slides.push(sl)
        const api: any = {
          addText: (t, o) => { sl.items.push({ k: 'text', t, o: o || {} }); return api },
          addShape: (shape, o) => { sl.items.push({ k: 'shape', shape, o: o || {} }); return api },
          addTable: (rows, o) => { sl.items.push({ k: 'table', rows, o: o || {} }); return api },
          addChart: (type, data, o) => { sl.items.push({ k: 'chart', type, data, o: o || {} }); return api },
          addImage: (o) => { sl.items.push({ k: 'image', o: o || {} }); return api },
          addNotes: (n) => { sl.notes = String(n || ''); return api },
        }
        return new Proxy(api, { set(t, key, v) { if (key === 'background') sl.bg = v; else t[key] = v; return true } })
      }
      if (k === 'write') return async () => cap.empty.slice(0)
      if (k === 'slides') return cap.model.slides
      const v = consts[k]; return typeof v === 'function' ? v.bind(consts) : v
    },
    set() { return true }
  })
}

/** Grava as lâminas de uma ou mais apresentações sem gerar o arquivo (reunião). */
export async function captureDecks(parts: DeckPart[], opts: { dropEndings?: boolean } = {}): Promise<{ model: DeckModel; failed: string[] }> {
  const model: DeckModel = { masters: {}, slides: [] }, failed: string[] = []
  const { default: JSZip } = await import('jszip')
  capturing = { model, n: 0, real: null, empty: await new JSZip().generateAsync({ type: 'arraybuffer' }), merged: !!opts.dropEndings }
  try {
    for (const p of parts) {
      const before = model.slides.length
      try {
        await p.build()
        const last = model.slides[model.slides.length - 1]
        if (opts.dropEndings && model.slides.length > before + 1 && last && JSON.stringify(last.items.filter((i) => i.k === 'text').map((i: any) => i.t)).includes('"Obrigado"')) model.slides.pop()
      } catch (e) { model.slides.length = before; failed.push(`${p.name}: ${e instanceof Error ? e.message : 'não foi possível gerar'}`) }
    }
  } finally { capturing = null }
  return { model, failed }
}

export function newPres(Ctor: any) {
  if (capturing) return recorder(Ctor)
  if (!sink) return new Ctor()
  const { real, empty } = sink, prefix = `D${++sink.n}_`
  return new Proxy({}, {
    get(_, k) {
      if (k === 'defineSlideMaster') return (o) => { sink!.masters[prefix + o.title] = o; return real.defineSlideMaster({ ...o, title: prefix + o.title }) }
      if (k === 'addSlide') return (o: any = {}) => {
        const master = o.masterName ? prefix + o.masterName : undefined, slide = real.addSlide({ ...o, ...(master ? { masterName: master } : {}) })
        if (!master || !sink!.masters[master]?.slideNumber) sink!.bare.push({ slide, master }) // lâmina sem número no mestre: numerada no fim
        return slide
      }
      if (k === 'write') return async () => empty.slice(0)
      const v = real[k]; return typeof v === 'function' ? v.bind(real) : v
    },
    set() { return true } // layout, tema, título: valem os do arquivo comum
  })
}

/** Tira a lâmina final "Obrigado" de uma parte (é a última e não tem imagem nem gráfico): o arquivo único termina com um só. */
function dropEnding(real: any, before: number) {
  const last = real.slides[real.slides.length - 1]
  if (real.slides.length > before + 1 && last && JSON.stringify(last._slideObjects || []).includes('"Obrigado"')) real.slides.splice(real.slides.length - 1, 1)
}
/** Montando o arquivo único? (a fonte vai só na última lâmina dele) */
export const merging = () => sink !== null || !!capturing?.merged
export type DeckPart = { name: string; build: () => Promise<unknown> }

/** Gera um PPTX com todas as partes, na ordem, depois de um índice com a lâmina inicial de cada uma. */
export async function mergeDecks(parts: DeckPart[], opts: { title: string; subtitle: string; index?: boolean; closing?: string; source?: string }): Promise<{ data: ArrayBuffer; done: string[]; failed: string[] }> {
  const { default: pptxgen } = await import('pptxgenjs')
  const { default: JSZip } = await import('jszip')
  const real = new pptxgen(); real.layout = 'LAYOUT_WIDE'; real.theme = { headFontFace: 'Cambria', bodyFontFace: 'Calibri' }; real.title = opts.title
  const withIndex = opts.index !== false
  const cover = withIndex ? real.addSlide() : null; if (cover) cover.background = { color: '0B2545' }
  const rows: { name: string; first: number; last: number }[] = [], done: string[] = [], failed: string[] = []
  const masters: Record<string, any> = {}, bare: { slide: any; master?: string }[] = cover ? [{ slide: cover }] : []
  sink = { real, n: 0, empty: await new JSZip().generateAsync({ type: 'arraybuffer' }), masters, bare }
  try {
    for (const p of parts) {
      const before = real.slides.length
      try { await p.build(); dropEnding(real, before); if (real.slides.length > before) { rows.push({ name: p.name, first: before + 1, last: real.slides.length }); done.push(p.name) } }
      catch (e) { failed.push(`${p.name}: ${e instanceof Error ? e.message : 'não foi possível gerar'}`) }
    }
  } finally { sink = null }
  if (cover) {
  cover.addText(opts.title, { x: 0.7, y: 0.6, w: 12, h: 0.9, fontFace: 'Cambria', fontSize: 36, bold: true, color: 'FFFFFF', margin: 0 })
  cover.addText(opts.subtitle, { x: 0.7, y: 1.5, w: 12, h: 0.5, fontFace: 'Calibri', fontSize: 16, color: 'C9D6E3', margin: 0 })
  cover.addTable([[{ text: 'Apresentação', options: { bold: true, color: 'FFFFFF', fill: { color: '13315C' } } }, { text: 'Lâminas', options: { bold: true, color: 'FFFFFF', fill: { color: '13315C' }, align: 'center' } }],
    ...rows.map((r) => [{ text: r.name, options: { color: 'FFFFFF' } }, { text: `${r.first} a ${r.last}`, options: { color: 'E2B93B', bold: true, align: 'center' } }])],
    { x: 0.7, y: 2.3, w: 8, colW: [6, 2], rowH: 0.42, fontFace: 'Calibri', fontSize: 14, border: { type: 'solid', pt: 0.5, color: '2E4A6F' }, margin: [0, 0.1, 0, 0.1] })
  if (failed.length) cover.addText('Não entraram: ' + failed.join(' • '), { x: 0.7, y: 6.4, w: 12, h: 0.6, fontFace: 'Calibri', fontSize: 11, color: 'F2B8B5', margin: 0 })
  cover.addText('Use este arquivo para escolher as lâminas do relatório resumido: apague as que não quiser.', { x: 0.7, y: 7.0, w: 12, h: 0.3, fontFace: 'Calibri', fontSize: 11, color: 'C9D6E3', margin: 0 })
  }
  // Um só "Obrigado", no fim do arquivo.
  if (done.length) { const team = addTeamSlide(real); if (team) bare.push({ slide: team })
    const end = real.addSlide(); end.background = { color: '0B2545' }
    end.addText('Obrigado', { x: 0.7, y: 2.6, w: 11.9, h: 1.5, fontFace: 'Cambria', fontSize: 66, bold: true, color: 'FFFFFF', margin: 0 })
    end.addText(opts.closing || '', { x: 0.7, y: 4.1, w: 11.9, h: 0.5, fontFace: 'Calibri', fontSize: 16, color: 'C9D6E3', margin: 0 })
    if (opts.source) end.addText(opts.source, { x: 0.7, y: 6.6, w: 11.9, h: 0.4, fontFace: 'Calibri', fontSize: 12, color: 'C9D6E3', margin: 0 })
    bare.push({ slide: end }) }
  // Número em todas as lâminas (pedido de 10/12/2026): as que não têm número no mestre (capas, encerramento) ganham o número
  // da posição no arquivo, no mesmo lugar do número dos mestres; cor clara em fundo escuro.
  for (const b of bare) {
    const pos = real.slides.indexOf(b.slide) + 1; if (pos < 1) continue
    const bg = String(b.slide.background?.color || b.slide.background?.fill || masters[b.master || '']?.background?.color || 'FFFFFF').replace('#', '')
    const lum = bg.length === 6 ? (0.299 * parseInt(bg.slice(0, 2), 16) + 0.587 * parseInt(bg.slice(2, 4), 16) + 0.114 * parseInt(bg.slice(4, 6), 16)) / 255 : 1
    b.slide.addText(String(pos), { x: 12.3, y: 7.05, w: 0.6, h: 0.3, fontFace: 'Calibri', fontSize: 10, color: lum < 0.5 ? 'C9D6E3' : '7F8C9B', align: 'right', margin: 0 })
  }
  // Mesmas correções das apresentações: numeração das séries dos gráficos e ZIP sem entradas de pasta.
  const source = await JSZip.loadAsync((await real.write({ outputType: 'arraybuffer' })) as ArrayBuffer)
  const zip = new JSZip()
  for (const name of Object.keys(source.files)) {
    if (source.files[name].dir) continue
    if (/^ppt\/charts\/chart\d+\.xml$/.test(name)) {
      let i = 0
      zip.file(name, (await source.files[name].async('string')).replace(/<c:ser>\s*<c:idx val="\d+"\/>\s*<c:order val="\d+"\/>/g, () => { const k = i++; return `<c:ser><c:idx val="${k}"/><c:order val="${k}"/>` }), { createFolders: false })
    } else zip.file(name, await source.files[name].async('uint8array'), { createFolders: false })
  }
  return { data: await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' }), done, failed }
}

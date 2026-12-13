import * as XLSX from 'xlsx'
import { cleanGoal, GOAL_KINDS, type CustomGoal } from './customGoals'

/** Arquivos de metas aceitos em "Meu regional" (outros regionais). */
export const GOAL_FILE_ACCEPT = '.xlsx,.xls,.xlsm,.csv,.ods,.txt,.md,.pdf,.pptx,.docx'

const xmlText = (xml: string, tag: string) => [...xml.matchAll(new RegExp(`<${tag}[^>]*>([^<]*)</${tag}>`, 'g'))].map((m) => m[1]).join(' ')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')

/** Texto do arquivo de metas, lido no navegador. Lança um erro em português quando não consegue ler. */
export async function goalFileText(file: File): Promise<string> {
  const ext = (file.name.split('.').pop() || '').toLowerCase()
  const buffer = await file.arrayBuffer()
  if (['xlsx', 'xls', 'xlsm', 'csv', 'ods'].includes(ext)) {
    const wb = XLSX.read(buffer, { type: 'array', cellDates: true })
    return wb.SheetNames.map((name) => `## Aba ${name}\n${XLSX.utils.sheet_to_csv(wb.Sheets[name], { FS: ';', blankrows: false })}`).join('\n\n')
  }
  if (ext === 'txt' || ext === 'md') return new TextDecoder().decode(buffer)
  if (ext === 'pptx' || ext === 'docx') {
    const { default: JSZip } = await import('jszip')
    const zip = await JSZip.loadAsync(buffer)
    const names = Object.keys(zip.files).filter((n) => (ext === 'pptx' ? /^ppt\/slides\/slide\d+\.xml$/ : /^word\/document\.xml$/).test(n))
      .sort((a, b) => Number(a.match(/(\d+)\.xml$/)?.[1] || 0) - Number(b.match(/(\d+)\.xml$/)?.[1] || 0))
    const parts = await Promise.all(names.map(async (n, i) => {
      const xml = (await zip.file(n)!.async('string')).replace(/<\/(a:p|w:p)>/g, '\n</$1>')
      const text = xmlText(xml, ext === 'pptx' ? 'a:t' : 'w:t').replace(/ ?\n ?/g, '\n')
      return ext === 'pptx' ? `## Slide ${i + 1}\n${text}` : text
    }))
    return parts.join('\n\n')
  }
  if (ext === 'pdf') return pdfText(new Uint8Array(buffer))
  throw new Error('Formato não aceito. Use Excel, CSV, PDF, PowerPoint, Word ou texto.')
}

/** Descompacta um fluxo Flate; bytes sobrando no fim (comuns em PDF) não descartam o que já saiu. */
async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream('deflate'), writer = ds.writable.getWriter(), reader = ds.readable.getReader()
  writer.write(data as Uint8Array<ArrayBuffer>).catch(() => {}); writer.close().catch(() => {})
  const parts: Uint8Array[] = []
  try { for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value) } } catch { /* fim com sobra */ }
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}

/** Leitura simples de PDF (texto dos conteúdos, com ou sem compressão). PDFs escaneados não têm texto. */
async function pdfText(bytes: Uint8Array): Promise<string> {
  const raw = new TextDecoder('latin1').decode(bytes)
  const streams: string[] = []
  const re = /\d+\s+\d+\s+obj([\s\S]*?)stream\r?\n/g
  let m: RegExpExecArray | null
  while ((m = re.exec(raw))) {
    const start = m.index + m[0].length, end = raw.indexOf('endstream', start)
    if (end < 0) break
    const dict = m[1], chunk = bytes.slice(start, end)
    try {
      if (/FlateDecode/.test(dict)) {
        streams.push(new TextDecoder('latin1').decode(await inflate(chunk)))
      } else if (!/Filter/.test(dict)) streams.push(new TextDecoder('latin1').decode(chunk))
    } catch { /* fluxo que não é texto */ }
    re.lastIndex = end
  }
  // Tabelas ToUnicode (fontes com códigos de glifo): junta todas num mapa só.
  const cmap = new Map<string, string>()
  const hexToStr = (h: string) => { if (h.length < 4) return String.fromCharCode(parseInt(h, 16)); let s = ''; for (let i = 0; i + 4 <= h.length; i += 4) s += String.fromCharCode(parseInt(h.slice(i, i + 4), 16)); return s }
  for (const s of streams.filter((x) => /begincmap/.test(x))) {
    for (const b of s.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) for (const p of b[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) cmap.set(p[1].toLowerCase(), hexToStr(p[2]))
    for (const b of s.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) for (const p of b[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) {
      const lo = parseInt(p[1], 16), hi = parseInt(p[2], 16), dst = parseInt(p[3], 16), w = p[1].length
      for (let c = lo; c <= hi && c - lo < 5000; c += 1) cmap.set(c.toString(16).padStart(w, '0'), String.fromCharCode(dst + c - lo))
    }
  }
  const lit = (s: string) => s.replace(/\\([nrtbf()\\]|[0-7]{1,3})/g, (_, e: string) => (/^[0-7]/.test(e) ? String.fromCharCode(parseInt(e, 8)) : ({ n: '\n', r: '', t: ' ', b: '', f: '' } as Record<string, string>)[e] ?? e))
  const hex = (h: string) => { const w = cmap.size ? ([...cmap.keys()][0].length) : 2; let s = ''; for (let i = 0; i < h.length; i += w) { const k = h.slice(i, i + w).toLowerCase(); s += cmap.get(k) ?? (w === 2 ? String.fromCharCode(parseInt(k, 16)) : '') } return s }
  const out: string[] = []
  for (const s of streams.filter((x) => /\bT[jJ]\b/.test(x))) {
    for (const block of s.matchAll(/BT([\s\S]*?)ET/g)) {
      let line = ''
      for (const op of block[1].matchAll(/\[((?:\\.|[^\]])*)\]\s*TJ|\(((?:\\.|[^)])*)\)\s*Tj|<([0-9a-fA-F]+)>\s*Tj|(T\*|Td|TD|'|")/g)) {
        if (op[4]) { if (line.trim()) out.push(line.trim()); line = ''; continue }
        if (op[2] !== undefined) line += lit(op[2])
        else if (op[3]) line += hex(op[3])
        else for (const part of op[1].matchAll(/\(((?:\\.|[^)])*)\)|<([0-9a-fA-F]+)>|(-?\d+(?:\.\d+)?)/g)) {
          if (part[1] !== undefined) line += lit(part[1]); else if (part[2]) line += hex(part[2]); else if (Number(part[3]) < -200) line += ' '
        }
      }
      if (line.trim()) out.push(line.trim())
    }
  }
  const text = out.join('\n')
  if ((text.match(/[A-Za-zÀ-ú]/g) || []).length < 40) throw new Error('Não consegui ler o texto deste PDF (pode ser digitalizado). Salve as metas em Excel ou Word, ou copie o texto para um arquivo .txt.')
  return text
}

type Sample = { json: <T>(input: string, opts?: { modelTier?: 'quick' | 'default' | 'complex'; signal?: AbortSignal }) => Promise<T> }

/** Pede ao Claude (na conta de quem usa) a lista de metas do arquivo, no formato que o painel calcula. */
export async function interpretGoals(text: string, sample: Sample, year: number, signal?: AbortSignal): Promise<CustomGoal[]> {
  const kinds = GOAL_KINDS.map((k) => `- "${k.kind}": ${k.label} — ${k.help}`).join('\n')
  const prompt = `Você recebe o documento de metas da fiscalização de um Conselho Regional de Administração (CRA). Extraia TODAS as metas do setor de fiscalização.

Para cada meta, escolha o tipo que o painel sabe medir com a planilha de processos:
${kinds}

Regras:
- "planned" é a quantidade prevista de processos (número inteiro). Se a meta for percentual sobre um total informado no documento, calcule a quantidade. Se não houver número, use 0.
- "motive": um trecho curto do motivo/enquadramento a que a meta se restringe (ex.: "registro", "responsavel tecnico", "anuidade", "pessoa fisica"); vazio se valer para todos.
- "year": ano da meta (use ${year} se o documento não disser).
- "deadline": data limite no formato AAAA-MM-DD, se houver; senão "".
- "done": realizado só se o documento trouxer o número já alcançado; senão null.
- Metas que não são contagem de processos (treinamentos, eventos, valores em reais, prazos médios) ficam com kind "manual".
- "title": o texto da meta como está no documento, resumido em até 120 caracteres.

Responda só com um JSON: um array de objetos {"title","kind","planned","year","motive","deadline","done"}. Exemplo:
[{"title":"Abrir 300 processos de falta de registro PJ","kind":"abertura","planned":300,"year":${year},"motive":"registro","deadline":"","done":null}]

Documento:
"""
${text.slice(0, 120000)}
"""`
  const list = await sample.json<unknown>(prompt, { modelTier: 'default', signal })
  if (!Array.isArray(list)) throw new Error('O Claude não devolveu uma lista de metas.')
  return list.filter((g) => g && typeof g === 'object').map((g) => cleanGoal(g as Partial<CustomGoal>, year))
}

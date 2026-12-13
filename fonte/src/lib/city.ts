/** Normalização de município (Bahia): sem prefixo de UF, sem acento, com variações de grafia unificadas. */
export const normText = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x00-\x7f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
const smallWords = new Set(['de', 'da', 'do', 'dos', 'das'])

/** Município da Bahia, sem prefixo de UF; null para vazio, "Não informado" e outras UF. */
export function parseCity(value: string | undefined): string | null {
  if (!value) return null
  const text = value.trim()
  const m = text.match(/^([A-Za-z-]{2})\s*-\s*(.+)$/)
  const uf = m ? m[1].toUpperCase() : ''
  const name = (m ? m[2] : text).replace(/\s*-\s*BA$/i, '').trim()
  if (uf !== 'BA' || !name || normText(name).includes('nao informado')) return null
  return name
}

/** Nome de exibição por município: a grafia mais frequente; se estiver toda em maiúsculas/minúsculas, capitaliza. */
export function cityLabeler(rawValues: (string | undefined)[]) {
  const variants = new Map<string, Map<string, number>>()
  for (const raw of rawValues) {
    const city = parseCity(raw)
    if (!city) continue
    const key = normText(city)
    const v = variants.get(key) || new Map<string, number>()
    v.set(city, (v.get(city) || 0) + 1)
    variants.set(key, v)
  }
  const label = (key: string) => {
    const v = variants.get(key)
    if (!v) return ''
    let best = [...v.entries()].sort((a, b) => b[1] - a[1] || Number(b[0] !== b[0].toUpperCase()) - Number(a[0] !== a[0].toUpperCase()))[0][0]
    if (best === best.toUpperCase() || best === best.toLowerCase()) best = best.toLowerCase().split(' ').map((w) => (smallWords.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ')
    return best
  }
  return { key: (raw: string | undefined) => { const c = parseCity(raw); return c ? normText(c) : null }, label }
}

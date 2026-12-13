/** Em tela estreita (celular) a página abre direto no resumo; no computador, no sistema completo. */
export const NARROW_QUERY = '(max-width: 700px)'

/** Página só do Diário de bordo (dono), pensada para o celular: o link da página com #diario no final. */
export const wantsDiary = (hash: string) => hash === '#diario'

export function wantsSummary(hash: string, narrow: boolean): boolean {
  if (hash === '#diario' || hash === '#demo') return false
  if (hash === '#resumo') return true
  if (hash === '#completo' || hash.startsWith('#codigo=')) return false
  return narrow
}

export const isNarrow = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(NARROW_QUERY).matches

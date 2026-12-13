// @ts-nocheck — pptxgenjs sem tipos completos
import { REGIONAL } from './config'
import type { DeckSlideModel } from './deckHost'
import type { VSlide } from './storyboard'

/** Lâmina "SETOR DE FISCALIZAÇÃO" com nome e cargo da equipe (pedido de 11/12/2026): entra antes da última lâmina de cada
 *  apresentação (PPTX, reunião, HTML, vídeo); no arquivo único (Consolidada), uma só vez, antes do "Obrigado".
 *  A equipe vem de `REGIONAL.equipe` (sem equipe, sem lâmina). */
export const equipe = () => (REGIONAL.equipe || []).filter((m) => m.nome || m.cargo)

function items() {
  const eq = equipe(); if (!eq.length) return []
  const out: { t: string; o: any }[] = [
    { t: 'SETOR DE FISCALIZAÇÃO', o: { x: 0.7, y: 0.5, w: 12, h: 0.5, fontFace: 'Calibri', fontSize: 16, bold: true, color: 'E2B93B', charSpacing: 3, margin: 0 } },
    { t: REGIONAL.nome, o: { x: 0.7, y: 1.0, w: 12, h: 0.4, fontFace: 'Calibri', fontSize: 13, color: 'C9D6E3', margin: 0 } }
  ]
  const h = Math.min(0.72, 5.4 / eq.length)
  eq.forEach((m, i) => {
    const y = 1.6 + i * h
    out.push({ t: m.nome || m.cargo, o: { x: 0.7, y, w: 12, h: h * 0.55, fontFace: 'Cambria', fontSize: 18, bold: true, color: 'FFFFFF', margin: 0, valign: 'bottom', fit: 'shrink' } })
    if (m.nome) out.push({ t: m.cargo, o: { x: 0.7, y: y + h * 0.55, w: 12, h: h * 0.4, fontFace: 'Calibri', fontSize: 13, color: 'C9D6E3', margin: 0, valign: 'top' } })
  })
  return out
}

/** Acrescenta a lâmina da equipe ao pptx (antes de criar a última). Devolve a lâmina (ou null, sem equipe). */
export function addTeamSlide(pres: any) {
  const it = items(); if (!it.length) return null
  const s = pres.addSlide(); s.background = { color: '0B2545' }
  for (const x of it) s.addText(x.t, x.o)
  return s
}
/** A mesma lâmina no modelo da reunião (Consolidada). */
export function teamSlideModel(): DeckSlideModel | null {
  const it = items(); if (!it.length) return null
  return { bg: { color: '0B2545' }, notes: 'Setor de Fiscalização: ' + equipe().map((m) => m.nome ? `${m.nome}, ${m.cargo}` : m.cargo).join('; ') + '.', items: it.map((x) => ({ k: 'text', t: x.t, o: x.o })) }
}
/** Quadro do roteiro/vídeo/HTML. */
export function teamFrame(): VSlide | null {
  const eq = equipe(); if (!eq.length) return null
  return { kicker: 'SETOR DE FISCALIZAÇÃO', title: 'Equipe', table: [['Nome', 'Cargo'], ...eq.map((m) => [m.nome || '—', m.cargo])],
    narration: 'Setor de Fiscalização: ' + eq.map((m) => m.nome ? `${m.nome.replace(/^Adm\. /, '')}, ${m.cargo}` : m.cargo).join('; ') + '.' }
}
/** Põe o quadro da equipe antes do último quadro (uma vez). */
export function withTeamFrame(slides: VSlide[]): VSlide[] {
  const f = teamFrame(); if (!f || slides.length < 2 || slides.some((q) => q.kicker === f.kicker)) return slides
  return [...slides.slice(0, -1), f, slides[slides.length - 1]]
}

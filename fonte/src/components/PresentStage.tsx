import { useEffect, useRef, useState } from 'react'
import { drawSlide } from '../lib/videoMaker'
import { slideSeconds, type Storyboard } from '../lib/storyboard'
import type { DeckModel } from '../lib/deckHost'
import { DeckSlideView, deckSlideText, slideNarration } from './DeckSlideView'
import { falar, pararVoz, tempoLeitura, vozDisponivel } from '../lib/voz'

/** Apresentação em tela cheia para reuniões online: o apresentador avança os quadros (setas) ou liga a voz do Claude. */
export function PresentStage({ sb, deck, onClose }: { sb: Storyboard; deck?: DeckModel | null; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [i, setI] = useState(0)
  const [voice, setVoice] = useState(false)
  const [note, setNote] = useState('')
  const run = useRef(0)
  // Com `deck`, mostra as mesmas lâminas do PPTX baixado; sem ele, os quadros do roteiro.
  const n = deck ? deck.slides.length : sb.slides.length
  const narration = (k: number) => (deck ? slideNarration(deck.slides[k]) : sb.slides[k].narration)
  const fitW = () => Math.max(320, Math.min(window.innerWidth - 24, ((window.innerHeight - 70) * 16) / 9))
  const [w, setW] = useState(fitW)
  useEffect(() => { const f = () => setW(fitW()); window.addEventListener('resize', f); document.addEventListener('fullscreenchange', f); return () => { window.removeEventListener('resize', f); document.removeEventListener('fullscreenchange', f) } }, [])

  useEffect(() => { void box.current?.requestFullscreen?.().catch(() => undefined) }, [])
  useEffect(() => () => { run.current++; void pararVoz(); if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined) }, [])

  // desenha o quadro; com voz, narra e avança sozinho
  useEffect(() => {
    const ctx = deck ? null : canvas.current?.getContext('2d'); if (!deck && !ctx) return
    const q = deck ? null : sb.slides[i], my = ++run.current, t0 = performance.now(), est = q ? slideSeconds(q, 'auto') : tempoLeitura(deckSlideText(deck!.slides[i]))
    if (ctx && q) drawSlide(ctx, q, i, n, voice ? 0 : 1)
    if (!voice) return
    const timer = window.setInterval(() => { if (ctx && q) drawSlide(ctx, q, i, n, Math.min(0.99, (performance.now() - t0) / 1000 / est)) }, 400)
    void (async () => {
      try {
        if (!(await vozDisponivel())) { setNote('Voz indisponível neste navegador: avance com as setas e fale você mesmo.'); setVoice(false); return }
        await falar(narration(i))
        // Tempo para ler: o slide fica na tela até completar o tempo de leitura do que está escrito.
        const rest = est * 1000 - (performance.now() - t0); if (rest > 0) await new Promise((r) => setTimeout(r, rest))
        if (my === run.current) { if (i < n - 1) setI(i + 1); else { setVoice(false); setNote('Fim da apresentação.') } }
      } catch (error) {
        if (my !== run.current) return
        const code = (error as { code?: string })?.code
        setVoice(false); setNote(code === 'not_granted' ? 'A leitura em voz alta está desligada para esta página.' : code === 'no_gesture' ? 'Clique em "Ligar voz" de novo.' : 'Voz interrompida.')
      } finally { window.clearInterval(timer) }
    })()
    return () => window.clearInterval(timer)
  }, [i, voice, sb, deck, n])

  function go(to: number) { const next = Math.max(0, Math.min(n - 1, to)); if (next === i) return; run.current++; void pararVoz(); setNote(''); setI(next) }
  function toggleVoice() { run.current++; setNote(''); if (voice) { void pararVoz(); setVoice(false) } else setVoice(true) }

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); go(i + 1) }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); go(i - 1) }
      else if (e.key === 'Escape' && !document.fullscreenElement) onClose()
    }
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key)
  })

  return <div ref={box} className="present-stage" role="dialog" aria-label={`Apresentação: ${sb.name}`}>
    {deck ? <div className="present-deck" onClick={() => go(i + 1)}><DeckSlideView model={deck} slide={deck.slides[i]} index={i} width={w} /></div> : <canvas ref={canvas} width={1280} height={720} onClick={() => go(i + 1)} />}
    <div className="present-bar">
      <button onClick={() => go(i - 1)} disabled={i === 0} aria-label="Quadro anterior">◀</button>
      <span>{i + 1} / {n}</span>
      <button onClick={() => go(i + 1)} disabled={i === n - 1} aria-label="Próximo quadro">▶</button>
      <button onClick={toggleVoice}>{voice ? 'Desligar voz' : 'Ligar voz'}</button>
      <button onClick={() => void box.current?.requestFullscreen?.().catch(() => setNote('Tela cheia bloqueada aqui: use F11.'))}>Tela cheia</button>
      <button onClick={onClose}>Sair</button>
      {note && <em>{note}</em>}
    </div>
  </div>
}

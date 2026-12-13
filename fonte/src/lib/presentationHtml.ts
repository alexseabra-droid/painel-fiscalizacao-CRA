import { drawSlide } from './videoMaker'
import type { Storyboard } from './storyboard'

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

/** Apresentação em um único arquivo HTML (abre offline em qualquer navegador): quadros como imagens, setas e tela cheia. */
export function presentationHtml(sb: Storyboard): Blob {
  const canvas = document.createElement('canvas'); canvas.width = 1280; canvas.height = 720
  const ctx = canvas.getContext('2d')!
  const imgs = sb.slides.map((q, i) => { drawSlide(ctx, q, i, sb.slides.length, 1); return canvas.toDataURL('image/jpeg', 0.9) })
  const notes = sb.slides.map((q) => q.narration)
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(sb.name)}</title>
<style>html,body{margin:0;height:100%;background:#0b1a33;color:#cadcfc;font-family:Arial,sans-serif}#s{display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;gap:10px}img{max-width:100%;max-height:calc(100vh - 60px);cursor:pointer}nav{display:flex;gap:8px;align-items:center}button{background:#1f4e9c;color:#fff;border:0;border-radius:8px;padding:7px 14px;font-size:14px;cursor:pointer}</style></head>
<body><div id="s"><img id="i" alt=""><nav><button id="p">◀</button><span id="n"></span><button id="x">▶</button><button id="f">Tela cheia</button></nav></div>
<script>const I=${JSON.stringify(imgs)},N=${JSON.stringify(notes).replace(/</g, '\\u003c')};let k=0;const im=document.getElementById('i');function show(j){k=Math.max(0,Math.min(I.length-1,j));im.src=I[k];im.title=N[k];document.getElementById('n').textContent=(k+1)+' / '+I.length}
document.getElementById('p').onclick=()=>show(k-1);document.getElementById('x').onclick=()=>show(k+1);im.onclick=()=>show(k+1);document.getElementById('f').onclick=()=>document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen();
addEventListener('keydown',e=>{if(['ArrowRight','PageDown',' '].includes(e.key)){e.preventDefault();show(k+1)}else if(['ArrowLeft','PageUp'].includes(e.key)){e.preventDefault();show(k-1)}});show(0)</script></body></html>`
  return new Blob([html], { type: 'text/html;charset=utf-8' })
}

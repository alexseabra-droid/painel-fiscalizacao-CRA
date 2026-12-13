/**
 * Voz das apresentações (reunião e "Apresentar com voz"): sempre em português do Brasil (pedido de 10/12/2026).
 * Usa a voz do Claude (capability tts) com cada linha marcada pt-BR; sem ela, a voz pt-BR do navegador.
 */
type Line = { text: string; language?: string; rate?: number }
export type Tts = { speak: (what: string | Line[], o?: { language?: string; rate?: number }) => Promise<unknown>; stop: () => Promise<void> }

const chunks = (text: string) => { const out: string[] = []; let cur = ''; for (const part of text.split(/(?<=[.!?])\s+/)) { if ((cur + ' ' + part).length > 1500 && cur) { out.push(cur); cur = part } else cur = cur ? cur + ' ' + part : part } if (cur) out.push(cur); return out }

/** Ajusta siglas e símbolos para a leitura em português. */
export function falaPtBR(text: string): string {
  return text
    .replace(/\bR\$\s*/g, '')
    .replace(/(\d)\s*%/g, '$1 por cento')
    .replace(/\bnº\.?\s*/gi, 'número ')
    .replace(/\bCRA-([A-Z]{2})\b/g, 'CRA $1')
    .replace(/\s*[×x]\s+(?=[A-ZÁ-Úa-zá-ú])/g, ' versus ')
    .replace(/•/g, ',')
}

async function claudeTts(): Promise<Tts | null> {
  const api = (window as unknown as { claude?: { use?: (n: string) => Promise<Tts | null> } }).claude
  try { return api?.use ? await api.use('tts') : null } catch { return null }
}
function browserVoice(): SpeechSynthesisVoice | null {
  const vs = typeof speechSynthesis === 'undefined' ? [] : speechSynthesis.getVoices()
  return vs.find((v) => /pt[-_]BR/i.test(v.lang)) || vs.find((v) => /^pt/i.test(v.lang)) || null
}
function speakBrowser(text: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const u = new SpeechSynthesisUtterance(text); u.lang = 'pt-BR'; u.rate = 0.95
    const v = browserVoice(); if (v) u.voice = v
    u.onend = () => resolve(); u.onerror = (e) => (e.error === 'interrupted' || e.error === 'canceled' ? reject({ code: 'stopped' }) : reject(e))
    speechSynthesis.speak(u)
  })
}

/** Há voz disponível? 'claude', 'browser' ou null. */
export async function vozDisponivel(): Promise<'claude' | 'browser' | null> {
  if (await claudeTts()) return 'claude'
  return typeof speechSynthesis !== 'undefined' ? 'browser' : null
}

/** Fala o texto em português do Brasil; resolve ao terminar. */
export async function falar(text: string): Promise<void> {
  const fala = falaPtBR(text)
  const tts = await claudeTts()
  if (tts) { await tts.speak(chunks(fala).map((t) => ({ text: t, language: 'pt-BR', rate: 0.95 })), { language: 'pt-BR' }); return }
  if (typeof speechSynthesis === 'undefined') throw { code: 'unavailable' }
  for (const t of chunks(fala)) await speakBrowser(t)
}
export async function pararVoz(): Promise<void> {
  try { (await claudeTts())?.stop() } catch { /* sem voz */ }
  try { if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel() } catch { /* sem voz */ }
}

/** Segundos para ler um slide: ~2,5 palavras por segundo do que está escrito, mais 3 s; entre 10 e 60 s. */
export function tempoLeitura(texto: string): number {
  const palavras = (texto.match(/[\p{L}\p{N}]+[\p{L}\p{N}.,/%$-]*/gu) || []).length
  return Math.min(60, Math.max(10, Math.round(palavras / 2.5 + 3)))
}

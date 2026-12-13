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
/** Pontuação das vozes do navegador: só português do Brasil (nunca a de Portugal); as "naturais"/Google/Microsoft e as femininas e masculinas conhecidas do Brasil primeiro. */
const PT_PT = /portugal|pt[-_]PT|joana|helia|hélia|duarte|raquel|fernanda/i
function scoreVoice(v: SpeechSynthesisVoice): number {
  if (!/pt[-_]BR/i.test(v.lang) || PT_PT.test(v.name)) return -1
  let s = 1
  if (/natural|online/i.test(v.name)) s += 6
  if (/google/i.test(v.name)) s += 4
  if (/francisca|antonio|antônio|thalita|brenda|donato|luciana|felipe|giovanna|leila/i.test(v.name)) s += 3
  if (/microsoft|apple/i.test(v.name)) s += 1
  return s
}
export const pickBrazilianVoice = (vs: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null => vs.map((v) => [v, scoreVoice(v)] as const).filter(([, sc]) => sc > 0).sort((x, y) => y[1] - x[1])[0]?.[0] ?? null
/** As vozes do navegador carregam depois da página: espera até 1,5 s por elas. */
async function voices(): Promise<SpeechSynthesisVoice[]> {
  if (typeof speechSynthesis === 'undefined') return []
  const now = speechSynthesis.getVoices(); if (now.length) return now
  return new Promise((resolve) => { const done = () => resolve(speechSynthesis.getVoices()); speechSynthesis.addEventListener?.('voiceschanged', done, { once: true }); setTimeout(done, 1500) })
}
async function speakBrowser(text: string): Promise<void> {
  const v = pickBrazilianVoice(await voices())
  return new Promise((resolve, reject) => {
    const u = new SpeechSynthesisUtterance(text); u.lang = 'pt-BR'; u.rate = 0.95
    if (v) u.voice = v
    u.onend = () => resolve(); u.onerror = (e) => (e.error === 'interrupted' || e.error === 'canceled' ? reject({ code: 'stopped' }) : reject(e))
    speechSynthesis.speak(u)
  })
}

/** A voz do Claude só vale se declarar português; senão usa a voz pt-BR do navegador (evita ler com sotaque de outro idioma). */
async function suportaPt(tts: Tts): Promise<boolean> {
  try { const l = await (tts as unknown as { languages?: () => Promise<string[]> }).languages?.(); return !l || l.some((x) => /^pt/i.test(x)) } catch { return true }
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
  if (tts && await suportaPt(tts)) { await tts.speak(chunks(fala).map((t) => ({ text: t, language: 'pt-BR', rate: 0.95 })), { language: 'pt-BR' }); return }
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

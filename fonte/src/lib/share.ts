import { SHARE_URL } from './config'

/** Separa e valida os e-mails digitados (vírgula, ponto e vírgula, espaço ou quebra de linha). */
export function parseEmails(text: string): { valid: string[]; invalid: string[] } {
  const parts = text.split(/[\s,;]+/).map((p) => p.trim()).filter(Boolean)
  const valid: string[] = []; const invalid: string[] = []
  for (const p of parts) {
    const email = p.toLowerCase()
    if (/^[^\s@<>()]+@[^\s@<>()]+\.[a-z]{2,}$/i.test(email)) { if (!valid.includes(email)) valid.push(email) } else invalid.push(p)
  }
  return { valid, invalid }
}

/** Link da página: completo (computador) ou direto no resumo do celular. */
export const shareLink = (view: 'completo' | 'resumo' = 'completo') => `${SHARE_URL}#${view}`
/** Link pessoal: abre o sistema completo já com o código de acesso da pessoa (lido e apagado do endereço em `acesso.ts`). */
export const accessLink = (code: string) => `${SHARE_URL}#codigo=${code.toUpperCase().replace(/[^A-Z0-9]/g, '')}`

export function inviteText(view: 'completo' | 'resumo' = 'completo') {
  return [
    'Olá,',
    '',
    view === 'resumo'
      ? 'Segue o link do resumo do Painel da Fiscalização CRA (acompanhamento dos processos de fiscalização) para abrir no celular:'
      : 'Segue o link do Painel da Fiscalização CRA, o sistema de acompanhamento dos processos de fiscalização:',
    shareLink(view),
    '',
    'Abra o link com o e-mail que recebeu este convite (entre no claude.ai com ele). Se aparecer "sem acesso", me avise.',
    view === 'completo' ? 'As planilhas que você carregar ficam só no seu navegador.' : '',
  ].filter((line, i, all) => line !== '' || all[i - 1] !== '').join('\n').trim()
}

export function mailtoHref(emails: string[], view: 'completo' | 'resumo' = 'completo') {
  const subject = 'Convite: Painel da Fiscalização CRA — acompanhamento de processos de fiscalização'
  return `mailto:${emails.join(',')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(inviteText(view))}`
}

/** Copia com link clicável (HTML) e texto simples juntos: e-mail e Word colam o hiperlink; WhatsApp usa o texto. */
export async function copyRich(text: string, html: string): Promise<boolean> {
  try {
    const C = (window as unknown as { ClipboardItem?: new (items: Record<string, Blob>) => unknown }).ClipboardItem
    if (C && navigator.clipboard?.write) {
      await navigator.clipboard.write([new C({ 'text/plain': new Blob([text], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) }) as ClipboardItem])
      return true
    }
  } catch { /* cai no texto simples */ }
  return copyText(text)
}

/** Copia texto para a área de transferência; devolve false se o navegador recusar. */
export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true } catch { /* recusado */ }
  try {
    const area = document.createElement('textarea'); area.value = text; area.setAttribute('readonly', ''); area.style.position = 'fixed'; area.style.opacity = '0'
    document.body.appendChild(area); area.select(); const ok = document.execCommand('copy'); area.remove(); return ok
  } catch { return false }
}

const STORE = 'fiscflux:convidados'
export type Invite = { email: string; at: string }
export const loadInvites = (): Invite[] => { try { const v = JSON.parse(localStorage.getItem(STORE) || '[]'); return Array.isArray(v) ? v : [] } catch { return [] } }
export function rememberInvites(emails: string[]): Invite[] {
  const now = new Date().toISOString()
  const next = [...emails.map((email) => ({ email, at: now })), ...loadInvites().filter((i) => !emails.includes(i.email))].slice(0, 50)
  try { localStorage.setItem(STORE, JSON.stringify(next)) } catch { /* sem armazenamento */ }
  return next
}
export function forgetInvite(email: string): Invite[] {
  const next = loadInvites().filter((i) => i.email !== email)
  try { localStorage.setItem(STORE, JSON.stringify(next)) } catch { /* sem armazenamento */ }
  return next
}

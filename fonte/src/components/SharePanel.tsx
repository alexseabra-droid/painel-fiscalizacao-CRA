import { useEffect, useRef, useState } from 'react'
import { copyText, forgetInvite, Invite, inviteText, loadInvites, mailtoHref, parseEmails, rememberInvites, shareLink } from '../lib/share'

type View = 'completo' | 'resumo'

/** Painel "Compartilhar": link clicável, cópia do link e convite por e-mail do convidado. */
export function SharePanel({ onClose }: { onClose: () => void }) {
  const [view, setView] = useState<View>('completo')
  const [emailText, setEmailText] = useState('')
  const [invites, setInvites] = useState<Invite[]>(loadInvites)
  const [note, setNote] = useState('')
  const [ready, setReady] = useState<string[]>([])
  const inputRef = useRef<HTMLInputElement>(null)
  const link = shareLink(view)
  const { valid, invalid } = parseEmails(emailText)

  useEffect(() => {
    inputRef.current?.focus()
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function copy(text: string, what: string) { setNote((await copyText(text)) ? `${what} copiado.` : `Não foi possível copiar: selecione o texto e use Ctrl+C.`) }

  function prepare(event: React.FormEvent) {
    event.preventDefault()
    if (!valid.length) { setNote(invalid.length ? `E-mail inválido: ${invalid.join(', ')}` : 'Digite o e-mail do convidado.'); return }
    setInvites(rememberInvites(valid)); setReady(valid); setEmailText('')
    setNote(invalid.length ? `Ignorado (inválido): ${invalid.join(', ')}` : '')
  }

  return <div className="share-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <div className="share-panel" role="dialog" aria-modal="true" aria-labelledby="share-title">
      <div className="share-head"><h3 id="share-title">Compartilhar o Painel da Fiscalização CRA</h3><button type="button" className="share-close" onClick={onClose} aria-label="Fechar">×</button></div>

      <div className="share-views" role="radiogroup" aria-label="O que compartilhar">
        <button type="button" role="radio" aria-checked={view === 'completo'} className={view === 'completo' ? 'on' : ''} onClick={() => setView('completo')}>Sistema completo</button>
        <button type="button" role="radio" aria-checked={view === 'resumo'} className={view === 'resumo' ? 'on' : ''} onClick={() => setView('resumo')}>Resumo do celular</button>
      </div>

      <label className="share-label">Link da página</label>
      <div className="share-link"><a href={link} target="_blank" rel="noreferrer">{link}</a><button type="button" className="secondary-button" onClick={() => void copy(link, 'Link')}>Copiar link</button></div>

      <form onSubmit={prepare}>
        <label className="share-label" htmlFor="share-email">E-mail do convidado</label>
        <div className="share-email"><input id="share-email" ref={inputRef} type="text" inputMode="email" autoComplete="email" placeholder="nome@cra-ba.org.br (vários: separe por vírgula)" value={emailText} onChange={(event) => setEmailText(event.target.value)} /><button type="submit" className="primary-button">Preparar convite</button></div>
      </form>

      {ready.length > 0 && <div className="share-ready">
        <p><strong>Convite para:</strong> {ready.join(', ')}</p>
        <ol>
          <li><strong>Libere o acesso:</strong> na página do Painel da Fiscalização CRA no claude.ai, clique em <em>Compartilhar</em> (canto superior direito) e adicione {ready.length > 1 ? 'estes e-mails' : 'este e-mail'}. Sem isso o convidado vê “sem acesso”.</li>
          <li><strong>Envie o link:</strong> <a href={mailtoHref(ready, view)}>abrir no seu programa de e-mail</a> ou copie o convite abaixo e cole no e-mail/WhatsApp.</li>
        </ol>
        <pre className="share-text">{inviteText(view)}</pre>
        <button type="button" className="secondary-button" onClick={() => void copy(inviteText(view), 'Convite')}>Copiar convite</button>
      </div>}

      {note && <p className={`share-note${/inválido|Não foi|Digite/.test(note) ? ' bad' : ''}`} role="status">{note}</p>}

      {invites.length > 0 && <details className="share-list"><summary>Convidados por este navegador ({invites.length})</summary>
        <ul>{invites.map((i) => <li key={i.email}><a href={mailtoHref([i.email], view)}>{i.email}</a><small>{new Date(i.at).toLocaleDateString('pt-BR')}</small><button type="button" className="ghost-button" onClick={() => setInvites(forgetInvite(i.email))} aria-label={`Tirar ${i.email} da lista`}>remover</button></li>)}</ul>
        <p className="share-hint">Lista só para lembrete, guardada neste navegador. Tirar alguém daqui não remove o acesso: isso se faz no <em>Compartilhar</em> do claude.ai.</p>
      </details>}

      <p className="share-hint">Só o dono da página libera ou retira o acesso, pelo botão <em>Compartilhar</em> do claude.ai. Cada convidado carrega as próprias planilhas; nada do que você carregou é enviado.</p>
    </div>
  </div>
}

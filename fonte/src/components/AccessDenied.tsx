import { useEffect, useState } from 'react'
import { AccessState, myName, tryCode } from '../lib/acesso'

/** Tela "Acesso não autorizado": explica e deixa digitar o código de acesso recebido do responsável. */
export function AccessDenied({ state, onGranted }: { state: AccessState; onGranted: (s: AccessState) => void }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [name, setName] = useState('')
  useEffect(() => { void myName().then(setName) }, [])
  const reason = state.status === 'denied' ? state.reason : 'not_listed'

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true); setMsg('')
    const granted = await tryCode(code)
    setBusy(false)
    if (granted) onGranted(granted)
    else setMsg('Código não reconhecido. Confira com o responsável pelo painel.')
  }

  return <div className="access-gate"><div>
    <h1>Acesso não autorizado</h1>
    {reason === 'blocked' ? <p>O acesso ao Painel da Fiscalização está suspenso pelo responsável. Aguarde a liberação.</p> : reason === 'unavailable' ? <p>Não foi possível verificar o seu acesso agora. Atualize a página em instantes.</p> : <>
      <p>{name ? <><strong>{name}</strong>, seu</> : 'Seu'} acesso ao Painel da Fiscalização ainda não foi liberado. Peça o cadastro ao responsável pelo painel informando nome, CPF, e-mail e CRA.</p>
      <form className="access-code" onSubmit={submit}>
        <label>Já recebeu um código de acesso?<input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="XXXXX-XXXXX" autoComplete="off" spellCheck={false} /></label>
        <button type="submit" className="primary-button" disabled={busy || code.replace(/[^A-Za-z0-9]/g, '').length < 8}>{busy ? 'Conferindo…' : 'Entrar'}</button>
      </form>
      {msg && <p className="access-gate-msg" role="alert">{msg}</p>}
    </>}
  </div></div>
}

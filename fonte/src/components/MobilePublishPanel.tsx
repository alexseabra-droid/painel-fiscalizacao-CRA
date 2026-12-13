import { useState } from 'react'
import { buildSummaryNow, publishSummary } from '../lib/summary'
import type { ProcessingResult, RawRow } from '../lib/processData'

type Props = { result: ProcessingResult; rows: RawRow[]; extras: Record<string, string[]>; files: string[]; auto: boolean; onAutoChange: (value: boolean) => void; status: string }

/** Publica o resumo da carga atual para a visão de celular; só grava quando o operador clica. */
export function MobilePublishPanel({ result, rows, extras, files, auto, onAutoChange, status }: Props) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function publish() {
    setBusy(true); setMessage('')
    const problem = await publishSummary(await buildSummaryNow(result, files, rows, extras))
    setMessage(problem ?? 'Resumo publicado. O celular atualiza sozinho.')
    setBusy(false)
  }
  return <div className="fiscal-dashboard"><div className="section-heading compact"><div><p className="eyebrow">ACOMPANHAMENTO NO CELULAR</p><h3>Resumo para o celular</h3>
    <p>Envia só os resumos da Visão geral (Principais resultados), sem número de processo nem nome de fiscalizado. No celular, abra esta página pelo app do Claude: ela já abre no resumo e atualiza sozinha, sem recarregar a planilha.</p></div></div>
    <p style={{ margin: '0 0 10px' }}><label><input type="checkbox" checked={auto} onChange={(event) => onAutoChange(event.target.checked)} /> Publicar o resumo automaticamente a cada processamento</label></p>
    <p style={{ display: 'flex', gap: 12, flexWrap: 'wrap', margin: 0 }}>
      <button className="primary-button" disabled={busy} onClick={() => void publish()}>{busy ? 'Publicando…' : 'Publicar resumo para o celular'}</button>
      <button className="secondary-button" onClick={() => { window.location.hash = 'resumo' }}>Ver a tela do celular</button></p>
    {(message || status) && <p role="status" style={{ margin: '10px 0 0' }}>{message || status}</p>}
  </div>
}

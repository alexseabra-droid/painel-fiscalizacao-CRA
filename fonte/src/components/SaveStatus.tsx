import { useEffect, useState } from 'react'
import { onSaveResult, type SaveResult } from '../lib/saveFile'

/** Faixa que mostra o resultado de qualquer download (sucesso ou motivo da falha). */
export function SaveStatus() {
  const [result, setResult] = useState<SaveResult | null>(null)
  useEffect(() => onSaveResult((r) => { setResult(r); if (r.ok) setTimeout(() => setResult((cur) => (cur === r ? null : cur)), 12000) }), [])
  if (!result) return null
  return <div role={result.ok ? 'status' : 'alert'} style={{ margin: '0 0 14px', padding: '10px 14px', borderRadius: 10, fontSize: 13, border: `1px solid ${result.ok ? '#9bd5cd' : '#e8a5a0'}`, background: result.ok ? '#e8f7f4' : '#fdeceb', color: result.ok ? '#0f5e55' : '#8f2a22', display: 'flex', justifyContent: 'space-between', gap: 10 }}>
    <span>{result.message}</span><button type="button" onClick={() => setResult(null)} aria-label="Fechar aviso" style={{ border: 0, background: 'transparent', cursor: 'pointer', color: 'inherit', fontWeight: 700 }}>×</button></div>
}

import { useRef, useState } from 'react'
import { craOf, META_YEAR, REGIONAL, REGIONAL_DEFAULT, REGIONAL_KEY, UFS, type Regional } from '../lib/config'
import { cleanGoal, GOAL_KINDS, type CustomGoal, type GoalKind } from '../lib/customGoals'
import { GOAL_FILE_ACCEPT, goalFileText, interpretGoals } from '../lib/goalFile'

type Props = { onClose: () => void }
type NumKey = Exclude<{ [K in keyof Regional]-?: Regional[K] extends number | null ? K : never }[keyof Regional], undefined>

const NUMBERS: { key: NumKey; label: string; optional?: boolean; suffix?: string }[] = [
  { key: 'metaPercent', label: 'Meta do estoque de 30/09', suffix: '%' },
  { key: 'openPJ', label: 'Meta 1 — abrir processos Prospecta PJ' },
  { key: 'openRT', label: 'Meta 2 — abrir processos Falta de RT' },
  { key: 'openPF', label: 'Meta 3 — abrir processos Prospecta PF' },
  { key: 'oldStockUntil2024', label: 'Meta 5 — estoque antigo (abertos até 2024)' },
  { key: 'oldStockUntil2024Done', label: 'Meta 5 — realizado informado (vazio = calcular pela base)', optional: true },
  { key: 'stock2025', label: 'Meta 6 — estoque de 2025' },
  { key: 'stock2025Done', label: 'Meta 6 — realizado informado (vazio = calcular pela base)', optional: true },
  { key: 'oldStockPercent', label: 'Metas 5 e 6 — percentual a arquivar', suffix: '%' },
  { key: 'finePercent', label: 'Metas 7 e 8 — percentual da meta de abertura', suffix: '%' },
  { key: 'plenaryReferrals', label: 'Meta 9 — processos a encaminhar à Plenária' }
]

/** Metas zeradas: ao sair do CRA-BA, as metas dele não passam para outro regional. */
const BLANK_GOALS: Partial<Regional> = { openPJ: 0, openRT: 0, openPF: 0, plenaryReferrals: 0, oldStockUntil2024: 0, oldStockUntil2024Done: null, stock2025: 0, stock2025Done: null }

/** "Meu regional": sigla, nome e metas do CRA. Fica neste navegador; ao salvar, a página recarrega e as bases voltam sozinhas. */
export function RegionalPanel({ onClose }: Props) {
  const [form, setForm] = useState<Regional>({ ...REGIONAL })
  const [error, setError] = useState('')
  const set = <K extends keyof Regional>(key: K, value: Regional[K]) => setForm((f) => ({ ...f, [key]: value }))

  function save(event: React.FormEvent) {
    event.preventDefault()
    if (!form.sigla.trim() || !form.nome.trim()) { setError('Informe a sigla e o nome do regional.'); return }
    const bad = form.uf !== 'BA' ? undefined : NUMBERS.find(({ key, optional }) => { const v = form[key]; return v === null ? !optional : !Number.isFinite(v) || v < 0 })
    if (bad) { setError(`Confira o campo "${bad.label}".`); return }
    try { localStorage.setItem(REGIONAL_KEY, JSON.stringify({ ...form, customGoals: form.uf === 'BA' ? [] : form.customGoals.map((g) => cleanGoal(g, META_YEAR)), sigla: form.sigla.trim(), nome: form.nome.trim(), iaFiscal: form.iaFiscal.trim() })) } catch { setError('Este navegador não deixou salvar.'); return }
    window.location.reload()
  }
  function restore() {
    try { localStorage.removeItem(REGIONAL_KEY) } catch { /* sem armazenamento */ }
    window.location.reload()
  }

  return <div className="share-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <form className="share-panel regional-panel" role="dialog" aria-modal="true" aria-labelledby="regional-title" onSubmit={save}>
      <div className="share-head"><h3 id="regional-title">Meu regional</h3><button type="button" className="share-close" onClick={onClose} aria-label="Fechar">×</button></div>
      <p className="regional-help">Cada regional informa aqui o seu nome e, fora o CRA-BA, carrega o arquivo de metas. Fica salvo só neste navegador e vale para painéis, relatórios e apresentações. As bases carregadas continuam onde estão.</p>
      <div className="regional-grid">
        <label>UF<select value={form.uf} onChange={(e) => { const uf = e.target.value, cra = craOf(uf); setForm((f) => (uf === 'BA' ? { ...REGIONAL_DEFAULT } : { ...f, ...(f.uf === 'BA' ? { ...BLANK_GOALS, customGoals: [] } : {}), uf, ...(cra || {}), iaFiscal: '' })) }}>
          {UFS.map((u) => <option key={u.uf} value={u.uf}>{u.uf} — {u.estado}</option>)}</select></label>
        <label>Sigla<input value={form.sigla} onChange={(e) => set('sigla', e.target.value)} placeholder="CRA-SP" maxLength={20} /></label>
        <label className="wide">Nome completo<input value={form.nome} onChange={(e) => set('nome', e.target.value)} placeholder="Conselho Regional de Administração de São Paulo" /></label>
        {form.uf === 'BA' && <label className="wide">Fiscal do Projeto IA, sem meta (nome ou parte dele; vazio = não há)<input value={form.iaFiscal} onChange={(e) => set('iaFiscal', e.target.value)} placeholder="Deixe vazio se não houver" /></label>}
        {form.uf === 'BA' && <>
        {NUMBERS.map(({ key, label, optional, suffix }) => <label key={key}>{label}
          <span className="regional-num"><input type="number" min={0} step="any" inputMode="decimal" value={form[key] ?? ''} onChange={(e) => set(key, (e.target.value === '' ? (optional ? null : NaN) : Number(e.target.value)) as Regional[typeof key])} />{suffix && <small>{suffix}</small>}</span></label>)}
        <label>Metas 5 e 6 — data limite<input type="date" value={form.oldStockDeadline} onChange={(e) => set('oldStockDeadline', e.target.value)} /></label>
        </>}
      </div>
      {form.uf !== 'BA' && <GoalsEditor goals={form.customGoals || []} onChange={(goals) => set('customGoals', goals)} />}
      {error && <p role="alert" className="regional-error">{error}</p>}
      <div className="regional-actions">
        <button type="submit" className="primary-button">Salvar e atualizar</button>
        <button type="button" className="secondary-button" onClick={onClose}>Cancelar</button>
        {REGIONAL !== REGIONAL_DEFAULT && <button type="button" className="link-button" onClick={restore}>Voltar aos valores do {REGIONAL_DEFAULT.sigla}</button>}
      </div>
    </form>
  </div>
}

type Runtime = { use?: (name: string) => Promise<unknown> }
const ERRORS: Record<string, string> = {
  not_granted: 'Para ler o arquivo, é preciso permitir que o painel use o Claude (janela de permissão).',
  sampling_disabled: 'O Claude não está disponível nesta conta.',
  rate_limited: 'Muitas leituras seguidas ou limite de uso atingido. Tente de novo mais tarde.',
  session_expired: 'Entre de novo na sua conta Claude e tente outra vez.',
  prompt_too_large: 'O arquivo é grande demais. Envie só a parte das metas da fiscalização.',
  invalid_json: 'O Claude não devolveu as metas no formato esperado. Tente de novo.'
}
const blankGoal = (): CustomGoal => ({ title: '', kind: 'abertura', planned: 0, year: META_YEAR, motive: '', deadline: '', done: null })

/** Metas de outro regional: carregar o arquivo (o Claude interpreta) e revisar numa tabela. */
function GoalsEditor({ goals, onChange }: { goals: CustomGoal[]; onChange: (goals: CustomGoal[]) => void }) {
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const ctl = useRef<AbortController | null>(null)
  const edit = (i: number, patch: Partial<CustomGoal>) => onChange(goals.map((g, j) => (j === i ? { ...g, ...patch } : g)))

  async function load(file: File) {
    setBusy(true); setStatus(`Lendo ${file.name}…`)
    try {
      const text = await goalFileText(file)
      const runtime = (window as unknown as { claude?: Runtime }).claude
      const sample = runtime?.use ? await runtime.use('sample').catch(() => null) : null
      if (!sample) throw new Error('A leitura automática do arquivo só funciona com o painel aberto no claude.ai. Você pode digitar as metas abaixo.')
      setStatus('O Claude está lendo as metas (pode levar até um minuto)…')
      ctl.current = new AbortController()
      const found = await interpretGoals(text, sample as Parameters<typeof interpretGoals>[1], META_YEAR, ctl.current.signal)
      onChange(found)
      setStatus(found.length ? `${found.length} metas encontradas em ${file.name}. Confira cada uma antes de salvar.` : 'Nenhuma meta encontrada no arquivo. Você pode digitar as metas abaixo.')
    } catch (e) {
      const code = (e as { code?: string })?.code
      setStatus(code === 'cancelled' ? 'Leitura interrompida.' : (code && ERRORS[code]) || (e instanceof Error ? e.message : 'Não consegui ler as metas deste arquivo.'))
    } finally { setBusy(false); ctl.current = null }
  }

  return <section className="goals-editor">
    <h4>Metas do regional</h4>
    <p className="regional-help">Carregue o arquivo de metas da fiscalização (Excel, PDF, PowerPoint, Word ou texto). O Claude lê o arquivo e monta a lista; revise cada meta antes de salvar. Metas que a planilha de processos não mede ficam como "Informada manualmente".</p>
    <div className="goals-load">
      <label className={`secondary-button${busy ? ' disabled' : ''}`}>Carregar arquivo de metas<input type="file" accept={GOAL_FILE_ACCEPT} hidden disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void load(f) }} /></label>
      {busy && <button type="button" className="link-button" onClick={() => ctl.current?.abort()}>Parar</button>}
      {status && <span role="status" className="goals-status">{busy && <span className="spinner dark" />}{status}</span>}
    </div>
    {goals.length > 0 && <div className="goals-table-wrap"><table className="goals-table"><thead><tr><th>Meta</th><th>Como medir</th><th>Previsto</th><th>Motivo (trecho)</th><th>Prazo</th><th>Realizado informado</th><th /></tr></thead><tbody>
      {goals.map((g, i) => <tr key={i}>
        <td><input value={g.title} onChange={(e) => edit(i, { title: e.target.value })} aria-label={`Meta ${i + 1}`} /></td>
        <td><select value={g.kind} onChange={(e) => edit(i, { kind: e.target.value as GoalKind })} title={GOAL_KINDS.find((k) => k.kind === g.kind)?.help}>{GOAL_KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}</select></td>
        <td><input type="number" min={0} value={g.planned} onChange={(e) => edit(i, { planned: Number(e.target.value) || 0 })} /></td>
        <td><input value={g.motive} onChange={(e) => edit(i, { motive: e.target.value })} placeholder="todos" /></td>
        <td><input type="date" value={g.deadline} onChange={(e) => edit(i, { deadline: e.target.value })} /></td>
        <td><input type="number" min={0} value={g.done ?? ''} placeholder={g.kind === 'manual' ? 'digite' : 'pela base'} onChange={(e) => edit(i, { done: e.target.value === '' ? null : Number(e.target.value) })} /></td>
        <td><button type="button" className="share-close" aria-label={`Excluir meta ${i + 1}`} onClick={() => onChange(goals.filter((_, j) => j !== i))}>×</button></td>
      </tr>)}</tbody></table></div>}
    <button type="button" className="link-button" onClick={() => onChange([...goals, blankGoal()])}>+ Incluir meta</button>
  </section>
}

import { SHEET_ACCEPT } from '../lib/processData'
import { DragEvent, useEffect, useRef, useState } from 'react'
import { formatBytes } from '../lib/format'
import type { ParsePreview } from '../lib/processData'
import { clearRegistros, loadRegistros, parseRegistros, saveRegistros, type SavedRegistros } from '../lib/registroPJ'
import { addReceiptFiles, clearReceipts, loadReceipts, receiptSources, removeReceiptSource, type SavedReceipts } from '../lib/recebimentos'
import { Icon } from './Icon'
import { freshnessWarnings, parseBR } from '../lib/basesFreshness'

type Props = {
  files: File[]
  /** Linhas lidas (para achar o último andamento de cada planilha). */
  rows?: { sourceFile: string; dataAndamento: Date | null }[]
  previews: ParsePreview[]
  /** Quantos processos têm "PROJETO IA" no assunto; null = nenhuma base trouxe a coluna Assunto. */
  iaSubjectCount: number | null
  busy: boolean
  message: string
  onAdd: (files: File[]) => void
  onRemove: (name: string) => void
  onReset: () => void
  /** Avisa as outras abas que a planilha de recebimentos mudou. */
  onReceiptsChange: () => void
  reloadKey?: number
  /** Avisa as outras abas que a relação de PJ registradas mudou. */
  onRegistrosChange?: () => void
  registrosKey?: number
}

const stamp = (s: string) => (s ? new Date(s).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '')

/** Aba "Bases": planilhas em uso, com incluir, remover e substituir, sem perder as demais. */
export function BasesTab({ files, rows = [], previews, iaSubjectCount, busy, message, onAdd, onRemove, onReset, onReceiptsChange, reloadKey, onRegistrosChange, registrosKey }: Props) {
  const regInput = useRef<HTMLInputElement>(null)
  const [registros, setRegistros] = useState<SavedRegistros | null>(null)
  const [regNote, setRegNote] = useState('')
  useEffect(() => { void loadRegistros().then(setRegistros) }, [registrosKey])
  async function loadRegistrosFile(list: FileList | null) {
    const f = list?.[0]; if (!f) return
    try {
      const v = parseRegistros(await f.arrayBuffer(), f.name); const stored = await saveRegistros(v)
      setRegistros(v); onRegistrosChange?.()
      setRegNote(`${v.registros.length.toLocaleString('pt-BR')} PJ registradas lidas de ${f.name}.${stored ? '' : ' Este navegador não deixou guardar: carregue de novo na próxima vez.'}`)
    } catch (e) { setRegNote(e instanceof Error ? e.message : 'Não consegui ler a planilha.') }
    if (regInput.current) regInput.current.value = ''
  }
  const input = useRef<HTMLInputElement>(null)
  const receiptsInput = useRef<HTMLInputElement>(null)
  const auxInput = useRef<HTMLInputElement>(null)
  const mainInput = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [receipts, setReceipts] = useState<SavedReceipts | null>(null)
  const [receiptsNote, setReceiptsNote] = useState('')
  useEffect(() => { void loadReceipts().then(setReceipts) }, [reloadKey])

  const LK = 'fiscflux:basesLoaded'
  const loadedMap = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(LK) || '{}') } catch { return {} } }
  const addTracked = (list: File[]) => { try { const m = loadedMap(); const now = new Date().toISOString(); for (const f of list) m[f.name] = now; localStorage.setItem(LK, JSON.stringify(m)) } catch { /* sem armazenamento */ } onAdd(list) }
  const lastOf = (name: string): Date | null => { let t = 0; for (const r of rows) if (r.sourceFile === name && r.dataAndamento) t = Math.max(t, r.dataAndamento.getTime()); return t ? new Date(t) : null }
  const loadedOf = (f: File) => loadedMap()[f.name] || (f.lastModified ? new Date(f.lastModified).toISOString() : '')
  const previewOf = (name: string) => previews.find((p) => p.fileName === name)
  const main = files.filter((f) => (previewOf(f.name)?.rowCount || 0) > 0)
  const complementary = files.filter((f) => !(previewOf(f.name)?.rowCount || 0))

  function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault(); setDragging(false)
    if (event.dataTransfer.files?.length) addTracked(Array.from(event.dataTransfer.files))
  }
  async function loadReceiptsFiles(list: FileList | null) {
    if (!list?.length) return
    const r = await addReceiptFiles(Array.from(list))
    if (r.added) { setReceipts(r.data); onReceiptsChange() }
    setReceiptsNote([r.added ? `${r.added} relatório(s) incluído(s). Total sem repetição: ${(r.data?.payments.length || 0).toLocaleString('pt-BR')} pagamentos.${r.stored ? '' : ' Este navegador não deixou guardar: carregue de novo na próxima vez.'}` : '', ...r.errors].filter(Boolean).join(' '))
    if (receiptsInput.current) receiptsInput.current.value = ''
  }
  async function removeOne(name: string) { const d = await removeReceiptSource(name); setReceipts(d); onReceiptsChange(); setReceiptsNote(`${name} removido.`) }
  async function removeReceipts() { await clearReceipts(); setReceipts(null); onReceiptsChange(); setReceiptsNote('Relatórios de recebimentos removidos.') }
  const sources = receiptSources(receipts)
  const warns = freshnessWarnings({
    andamentos: main.map((f) => ({ name: f.name, last: lastOf(f.name), loadedAt: loadedOf(f) })),
    receipts: sources.map((x) => ({ name: x.fileName, ref: parseBR(x.generatedAt) || (x.loadedAt ? new Date(x.loadedAt) : null) })),
    registro: registros ? { name: registros.fileName, ref: registros.loadedAt ? new Date(registros.loadedAt) : null } : null,
  })

  const row = (file: File, kind: 'main' | 'aux') => {
    const p = previewOf(file.name)
    return <div className="base-row" key={file.name}>
      <div className="file-icon"><Icon name="file" /></div>
      <div className="base-meta"><strong>{file.name}</strong>
        <span>{formatBytes(file.size)} · {kind === 'main' ? `${(p?.rowCount || 0).toLocaleString('pt-BR')} andamentos` : 'cruzada pelo número do processo'}{p?.recognizedSheets.length ? ` · aba ${p.recognizedSheets.join(', ')}` : ''}</span>
        <span>{loadedOf(file) ? `carregada em ${stamp(loadedOf(file))}` : ''}{kind === 'main' && lastOf(file.name) ? ` · último andamento em ${lastOf(file.name)!.toLocaleDateString('pt-BR')}` : ''}</span>
        {p?.warnings.map((w) => <small key={w} className={w.startsWith('Base complementar') ? 'ok' : ''}>{w}</small>)}
      </div>
      <button type="button" className="ghost-button base-remove" disabled={busy} onClick={() => onRemove(file.name)}>Remover</button>
    </div>
  }

  return <div className="bases-tab">
    <div className="section-heading compact"><div><p className="eyebrow">BASES</p><h3>Planilhas em uso</h3>
      <p>Inclua, troque ou remova planilhas sem apagar as outras: o sistema processa de novo sozinho. Tudo fica guardado só neste navegador e volta quando a página é aberta.</p></div></div>

    <div className={`dropzone bases-drop ${dragging ? 'dragging' : ''}`} onDragOver={(e) => { e.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)} onDrop={drop}>
      <input ref={input} type="file" multiple accept={SHEET_ACCEPT} aria-label="Incluir planilhas" onChange={(e) => { if (e.target.files?.length) addTracked(Array.from(e.target.files)); e.target.value = '' }} />
      <div className="upload-icon"><Icon name="upload" /></div>
      <strong>{busy ? 'Processando…' : 'Arraste planilhas aqui ou clique para incluir'}</strong>
      <span>Planilha com o mesmo nome substitui a anterior. Andamentos e bases complementares (número do processo + Assunto/Motivo).</span>
    </div>
    {warns.length > 0 && <section className="bases-group bases-fresh"><h4>Atenção: bases desatualizadas <b>{warns.length}</b></h4>{warns.map((w) => <p key={w.text} className={w.level === 'alerta' ? 'bases-message' : 'bases-hint'} role="alert">⚠ {w.text}</p>)}<p className="bases-hint">Atualize as planilhas indicadas para que análises e cruzamentos usem o mesmo período.</p></section>}
    {message && <p className="bases-message" role="status">{busy && <span className="spinner dark" />} {message}</p>}

    {/* Lista de conferência (pedido de 14/12/2026): para não esquecer nenhuma base. */}
    {(() => {
      const has = (re: RegExp) => complementary.some((f) => re.test(f.name))
      const items: [string, string, boolean][] = [
        ['Andamentos dos processos', 'Implanta / SisDoc: relatório de andamentos (fase, datas, prazos, estoque e metas)', main.length > 0],
        ['Relação de Processos', 'Implanta: base complementar com Assunto e Motivo da fiscalização', has(/rela[cç][aã]o.*processo/i)],
        ['Informações de Processos', 'Implanta: base complementar com Assunto, fiscal atual e nº do AI', has(/informa[cç][oõ]es.*processo/i)],
        ['Relatório de Recebimentos Analítico', 'SISCAF: multas pagas e Inadimplência PJ', sources.length > 0],
        ['Relação de profissionais e empresas', 'SISCAF: PJ registradas (aba Registro PJ e regularizados)', Boolean(registros)]]
      const falta = items.filter((i) => !i[2]).length
      return <section className="bases-group"><h4>Bases a carregar <b>{items.length - falta} de {items.length}</b></h4>
        <ul style={{ margin: 0, paddingLeft: 0, listStyle: 'none', fontSize: 14, lineHeight: 1.7 }}>{items.map(([name, what, ok]) => <li key={name} style={{ color: ok ? '#0b7d4e' : '#b42318' }}>
          <b>{ok ? '✔' : '✖'} {name}</b> <span style={{ color: '#5c6b7a', fontSize: 13 }}>— {what}{ok ? '' : ' (falta carregar)'}</span></li>)}</ul></section>
    })()}

    <section className="bases-group"><h4>Andamentos dos processos <b>{main.length}</b></h4>
      {main.length ? main.map((f) => row(f, 'main')) : <p className="bases-empty">Nenhuma planilha de andamentos. Sem ela os painéis ficam vazios.</p>}
      <input ref={mainInput} type="file" multiple accept={SHEET_ACCEPT} hidden aria-label="Carregar andamentos" onChange={(e) => { if (e.target.files?.length) addTracked(Array.from(e.target.files)); e.target.value = '' }} />
      <button type="button" className="secondary-button" disabled={busy} onClick={() => mainInput.current?.click()}>{main.length ? 'Incluir ou trocar andamentos' : 'Carregar andamentos'}</button></section>

    <section className="bases-group"><h4>Bases complementares <b>{complementary.length}</b></h4>
      <p className="bases-empty">Planilhas com uma linha por processo (ex.: Relação de Processos, Processo de fiscalização), cruzadas pelo número do processo. A coluna Assunto indica os processos do PROJETO IA.</p>
      {complementary.map((f) => row(f, 'aux'))}
      <input ref={auxInput} type="file" multiple accept={SHEET_ACCEPT} hidden aria-label="Carregar base complementar" onChange={(e) => { if (e.target.files?.length) addTracked(Array.from(e.target.files)); e.target.value = '' }} />
      <button type="button" className="secondary-button" disabled={busy} onClick={() => auxInput.current?.click()}>{complementary.length ? 'Incluir ou trocar base complementar' : 'Carregar base complementar'}</button>
      <p className="bases-hint">{iaSubjectCount === null
        ? 'Nenhuma base com a coluna Assunto: "Criados com a IA" usa os processos do Projeto IA de 2025 em diante.'
        : `Coluna Assunto lida: ${iaSubjectCount.toLocaleString('pt-BR')} processos com "PROJETO IA" (são os "Criados com a IA").`}</p></section>

    <section className="bases-group"><h4>Recebimentos (SISCAF) <b>{sources.length}</b></h4>
      {sources.length ? <>{sources.map((x) => <div className="base-row" key={x.fileName}><div className="file-icon"><Icon name="file" /></div><div className="base-meta"><strong>{x.fileName}</strong><span>{x.payments.length.toLocaleString('pt-BR')} pagamentos · carregada em {stamp(x.loadedAt)}{x.generatedAt ? ` · gerado em ${x.generatedAt}` : ''}</span></div>
        <button type="button" className="ghost-button base-remove" onClick={() => void removeOne(x.fileName)}>Remover</button></div>)}
        {sources.length > 1 && <p className="bases-hint">Em uso: {(receipts?.payments.length || 0).toLocaleString('pt-BR')} pagamentos somando os {sources.length} relatórios (o que se repete entre eles conta uma vez). <button type="button" className="ghost-button" onClick={() => void removeReceipts()}>Remover todos</button></p>}</>
        : <p className="bases-empty">Nenhum relatório de recebimentos. Alimenta as abas Multas pagas e Inadimplência PJ. Pode incluir mais de um (ex.: um por período).</p>}
      <input ref={receiptsInput} type="file" multiple accept={SHEET_ACCEPT} hidden onChange={(e) => void loadReceiptsFiles(e.target.files)} />
      <button type="button" className="secondary-button" onClick={() => receiptsInput.current?.click()}>{sources.length ? 'Incluir mais relatórios de recebimentos' : 'Carregar relatórios de recebimentos'}</button>
      {receiptsNote && <p className="bases-message" role="status">{receiptsNote}</p>}</section>

    <section className="bases-group"><h4>PJ registradas (SISCAF) <b>{registros ? 1 : 0}</b></h4>
      {registros ? <div className="base-row"><div className="file-icon"><Icon name="file" /></div><div className="base-meta"><strong>{registros.fileName}</strong><span>{registros.registros.length.toLocaleString('pt-BR')} PJ · carregada em {stamp(registros.loadedAt)}</span></div>
        <button type="button" className="ghost-button base-remove" onClick={() => { void clearRegistros().then(() => onRegistrosChange?.()); setRegistros(null); setRegNote('Relação de PJ registradas removida.') }}>Remover</button></div>
        : <p className="bases-empty">Nenhuma relação de profissionais e empresas (pessoas jurídicas). Alimenta a aba Registro PJ. Uma planilha nova substitui a anterior.</p>}
      <input ref={regInput} type="file" accept={SHEET_ACCEPT} hidden onChange={(e) => void loadRegistrosFile(e.target.files)} />
      <button type="button" className="secondary-button" onClick={() => regInput.current?.click()}>{registros ? 'Trocar relação de PJ registradas' : 'Carregar relação de PJ registradas'}</button>
      {regNote && <p className="bases-message" role="status">{regNote}</p>}</section>

    <section className="bases-group bases-danger">
      {confirmReset
        ? <p>Apagar todas as planilhas guardadas neste navegador e começar do zero? <button type="button" className="secondary-button" onClick={() => { setConfirmReset(false); onReset() }}>Sim, apagar tudo</button> <button type="button" className="ghost-button" onClick={() => setConfirmReset(false)}>Cancelar</button></p>
        : <button type="button" className="ghost-button" disabled={busy} onClick={() => setConfirmReset(true)}><Icon name="refresh" /> Começar do zero (apagar todas as bases)</button>}
    </section>
  </div>
}

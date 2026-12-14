import { useEffect, useMemo, useRef, useState } from 'react'
import * as XLSX from 'xlsx'
import { CATEGORIAS, GRAVIDADE_LABEL, filterEntries, loadLocal, metaOptions, newId, openByMeta, persistDiario, syncDiario, todayISO, visible, type DiarioEntry, type DiarioFilter, type Gravidade } from '../lib/diario'
import { saveFile } from '../lib/saveFile'
import { isDemo } from '../lib/demo'

type Rec = { start: () => void; stop: () => void; lang: string; continuous: boolean; interimResults: boolean; onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null }
const speechCtor = (): (new () => Rec) | null => { const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec }; return w.SpeechRecognition || w.webkitSpeechRecognition || null }
const MIC_ERRORS: Record<string, string> = {
  'not-allowed': 'O microfone está bloqueado. Libere o microfone para esta página (cadeado ao lado do endereço). Se a página está aberta dentro do aplicativo do Claude, abra-a no navegador do celular (Chrome ou Safari); ou use o microfone do teclado.',
  'service-not-allowed': 'Este navegador não permite o ditado aqui. Use o microfone do teclado do celular.',
  'audio-capture': 'Não encontrei um microfone.', 'network': 'O ditado precisa de internet.'
}
const dBR = (iso: string) => iso.split('-').reverse().join('/')
const GRAV_COLOR: Record<Gravidade, string> = { baixa: '#5c6b7a', media: '#b45309', alta: '#b42318' }
const card: React.CSSProperties = { padding: '12px 14px', border: '1px solid #cfd8e6', borderRadius: 10, background: '#fff' }
const sentence = (t: string) => (t ? t.charAt(0).toLocaleUpperCase('pt-BR') + t.slice(1) : t)

/** Aba "Diário de bordo" (pedido de 12/12/2026, só o dono): relato de problemas operacionais que impactam as metas, digitado ou ditado. */
export function DiarioTab({ standalone = false }: { standalone?: boolean }) {
  const [entries, setEntries] = useState<DiarioEntry[]>(() => loadLocal())
  const [remote, setRemote] = useState<boolean | null>(null)
  const [msg, setMsg] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [text, setText] = useState(''), [date, setDate] = useState(todayISO()), [categoria, setCategoria] = useState(CATEGORIAS[0]), [metas, setMetas] = useState<string[]>([]), [gravidade, setGravidade] = useState<Gravidade>('media')
  const [viaVoz, setViaVoz] = useState(false)
  const [listening, setListening] = useState(false), [interim, setInterim] = useState('')
  const rec = useRef<Rec | null>(null)
  const [filter, setFilter] = useState<DiarioFilter>({ status: 'aberto', meta: '', categoria: '', q: '' })
  const options = useMemo(() => metaOptions(), [])
  const canSpeak = typeof window !== 'undefined' && Boolean(speechCtor())

  useEffect(() => { void syncDiario().then((r) => { setEntries(r.entries); setRemote(r.remote) }) }, [])
  useEffect(() => () => { want.current = false; rec.current?.stop() }, [])

  async function commit(next: DiarioEntry[], okMsg: string) {
    setEntries(next)
    const r = await persistDiario(next); setEntries(r.entries); setRemote(r.remote)
    setMsg(r.remote ? okMsg : `${okMsg} (guardado só neste navegador: não consegui gravar no banco do painel)`)
  }
  function reset() { setText(''); setDate(todayISO()); setMetas([]); setGravidade('media'); setViaVoz(false); setEditing(null); setInterim('') }
  function save() {
    const t = text.trim(); if (!t) { setMsg('Escreva ou dite o relato antes de salvar.'); return }
    const now = new Date().toISOString()
    const prev = entries.find((e) => e.id === editing)
    const e: DiarioEntry = { ...(prev || { id: newId(), criadoEm: now, status: 'aberto' as const }), date, text: t, categoria, metas, gravidade, via: viaVoz ? 'voz' : (prev?.via || 'digitado'), atualizadoEm: now }
    stopListening()
    void commit(prev ? entries.map((x) => (x.id === e.id ? e : x)) : [...entries, e], prev ? 'Registro atualizado.' : 'Registro salvo.'); reset()
  }
  function edit(e: DiarioEntry) { setEditing(e.id); setText(e.text); setDate(e.date); setCategoria(e.categoria); setMetas(e.metas); setGravidade(e.gravidade); setViaVoz(e.via === 'voz'); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  function resolve(e: DiarioEntry) {
    const solucao = window.prompt('Como foi resolvido? (opcional)', e.solucao || '') ?? null
    if (solucao === null) return
    void commit(entries.map((x) => (x.id === e.id ? { ...x, status: 'resolvido' as const, resolvidoEm: todayISO(), solucao: solucao.trim() || undefined, atualizadoEm: new Date().toISOString() } : x)), 'Marcado como resolvido.')
  }
  const reopen = (e: DiarioEntry) => void commit(entries.map((x) => (x.id === e.id ? { ...x, status: 'aberto' as const, resolvidoEm: undefined, atualizadoEm: new Date().toISOString() } : x)), 'Reaberto.')
  function remove(e: DiarioEntry) {
    if (!window.confirm('Apagar este registro?')) return
    void commit(entries.map((x) => (x.id === e.id ? { ...x, removido: true, atualizadoEm: new Date().toISOString() } : x)), 'Registro apagado.')
  }

  /** Ditado. No celular (Android/iOS) o modo contínuo repete ou corta o texto: lê frase a frase e reinicia sozinho até tocar em "Parar". */
  const want = useRef(false)
  const fails = useRef(0)
  const isMobile = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')
  function startListening() {
    const C = speechCtor(); if (!C) { setMsg('Este navegador não tem ditado. No celular, use o microfone do teclado.'); return }
    want.current = true; fails.current = 0
    setViaVoz(true); setMsg(''); setListening(true)
    const begin = () => {
      const r = new C(); r.lang = 'pt-BR'; r.continuous = !isMobile(); r.interimResults = true
      r.onresult = (ev) => {
        fails.current = 0
        let finals = '', tmp = ''
        for (let i = ev.resultIndex; i < ev.results.length; i++) { const res = ev.results[i]; if (res.isFinal) finals += res[0].transcript; else tmp += res[0].transcript }
        if (finals.trim()) setText((cur) => sentence(`${cur}${cur && !/\s$/.test(cur) ? ' ' : ''}${finals.trim()}`))
        setInterim(tmp)
      }
      r.onerror = (ev) => {
        if (ev.error === 'no-speech' || ev.error === 'aborted') return
        want.current = false
        setMsg(MIC_ERRORS[ev.error] || `O ditado parou (${ev.error}).`); setListening(false)
      }
      r.onend = () => {
        setInterim('')
        if (want.current && fails.current < 6) { fails.current += 1; setTimeout(() => { if (want.current) { try { begin() } catch { want.current = false; setListening(false) } } }, 250); return }
        want.current = false; setListening(false)
      }
      rec.current = r
      r.start()
    }
    try { begin() } catch { want.current = false; setListening(false); setMsg('Não consegui iniciar o microfone. Toque em Falar de novo.') }
  }
  function stopListening() { want.current = false; rec.current?.stop(); rec.current = null; setListening(false); setInterim('') }

  const shown = useMemo(() => filterEntries(entries, filter), [entries, filter])
  const all = useMemo(() => visible(entries), [entries])
  const abertos = all.filter((e) => e.status === 'aberto')
  const byMeta = useMemo(() => openByMeta(entries), [entries])
  const groups = useMemo(() => { const g = new Map<string, DiarioEntry[]>(); for (const e of shown) { const k = e.date.slice(0, 7); g.set(k, [...(g.get(k) || []), e]) } return [...g.entries()] }, [shown])
  const monthLabel = (k: string) => new Date(`${k}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

  async function exportXlsx() {
    const aoa = [['Data', 'Situação', 'Gravidade', 'Categoria', 'Metas afetadas', 'Relato', 'Solução', 'Resolvido em', 'Lançado por'],
      ...visible(entries).map((e) => [dBR(e.date), e.status === 'aberto' ? 'Aberto' : 'Resolvido', GRAVIDADE_LABEL[e.gravidade], e.categoria, e.metas.join(', '), e.text, e.solucao || '', e.resolvidoEm ? dBR(e.resolvidoEm) : '', e.via === 'voz' ? 'Voz' : 'Digitado'])]
    const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [{ wch: 11 }, { wch: 11 }, { wch: 10 }, { wch: 28 }, { wch: 22 }, { wch: 80 }, { wch: 40 }, { wch: 12 }, { wch: 11 }]
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Diario de bordo')
    const r = await saveFile(`Diario_de_bordo_${todayISO()}.xlsx`, XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer)
    setMsg(r.ok ? 'Planilha gerada.' : r.message)
  }

  const toggleMeta = (m: string) => setMetas((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m]))
  const chip = (on: boolean): React.CSSProperties => ({ padding: '4px 10px', borderRadius: 14, border: `1px solid ${on ? '#13315c' : '#cfd8e6'}`, background: on ? '#13315c' : '#fff', color: on ? '#fff' : '#13315c', fontSize: 13, cursor: 'pointer' })

  return <div className="fiscal-dashboard">
    <div className="section-heading compact"><div><p className="eyebrow">{isDemo() ? 'DEMONSTRAÇÃO — REGISTROS FICTÍCIOS' : 'SÓ PARA O DONO'}</p><h3>Diário de bordo</h3>
      <p style={{ margin: '4px 0 8px', padding: '10px 12px', borderRadius: 8, background: '#eef3f8', fontSize: 14 }}><b>Para que serve:</b> guardar a memória do que atrapalhou o cumprimento das metas (sistema fora do ar, equipe reduzida, processo parado no Jurídico/CFA, correspondência devolvida). Cada relato fica ligado às metas afetadas, com gravidade e situação (aberto ou resolvido), para justificar atrasos com data e motivo, acompanhar o que ainda está pendente e mostrar como cada problema foi resolvido.</p>
      <p>Registre os problemas operacionais que impactam as metas (sistema fora do ar, falta de pessoal, processo parado no Jurídico/CFA…), digitando ou falando. Fica guardado só para você e <b>nunca entra em relatórios, apresentações nem no resumo do celular</b>.</p></div></div>

    <section style={{ ...card, marginBottom: 14 }}>
      <h4 style={{ margin: '0 0 8px' }}>{editing ? 'Editar registro' : 'Novo registro'}</h4>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} placeholder="Descreva o problema: o que aconteceu, desde quando e o que isso afeta nas metas." style={{ width: '100%', fontFamily: 'inherit', fontSize: 15, padding: 8, boxSizing: 'border-box' }} />
      {interim && <p style={{ margin: '2px 0', fontSize: 13, opacity: .7 }}>Ouvindo: {interim}</p>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', margin: '8px 0' }}>
        {canSpeak ? (listening
          ? <button type="button" className="primary-button" style={{ background: '#b42318' }} onClick={stopListening}>■ Parar de ouvir</button>
          : <button type="button" className="secondary-button" onClick={startListening}>🎤 Falar</button>)
          : <span style={{ fontSize: 13, opacity: .75 }}>Este navegador não tem ditado: use o microfone do teclado do celular.</span>}
        {listening && <span role="status" style={{ fontSize: 13, color: '#b42318', fontWeight: 700 }}>● ouvindo em português…</span>}
        <label style={{ fontSize: 13 }}>Data: <input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value || todayISO())} /></label>
        <label style={{ fontSize: 13 }}>Categoria: <select value={categoria} onChange={(e) => setCategoria(e.target.value)}>{CATEGORIAS.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label style={{ fontSize: 13 }}>Gravidade: <select value={gravidade} onChange={(e) => setGravidade(e.target.value as Gravidade)}>{(Object.keys(GRAVIDADE_LABEL) as Gravidade[]).map((g) => <option key={g} value={g}>{GRAVIDADE_LABEL[g]}</option>)}</select></label>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}><span style={{ fontSize: 13 }}>Metas afetadas:</span>
        {options.map((m) => <button type="button" key={m} style={chip(metas.includes(m))} onClick={() => toggleMeta(m)}>{m}</button>)}</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><button type="button" className="primary-button" onClick={save}>{editing ? 'Salvar alterações' : 'Salvar registro'}</button>
        {(editing || text) && <button type="button" className="ghost-button" onClick={() => { stopListening(); reset() }}>Cancelar</button>}</div>
      {msg && <p role="status" style={{ margin: '8px 0 0', fontSize: 13 }}>{msg}</p>}
      {remote === false && <p style={{ margin: '6px 0 0', fontSize: 12, color: '#8a5a00' }}>Sem conexão com o banco do painel: os registros ficam neste navegador e sobem quando você abrir o painel de novo logado.</p>}
    </section>

    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '0 0 12px' }}>
      <div style={{ ...card, flex: '1 1 140px' }}><small style={{ opacity: .7 }}>ABERTOS</small><div style={{ fontSize: 26, fontWeight: 800, color: abertos.length ? '#b42318' : '#0b7d4e' }}>{abertos.length}</div><small>{abertos.filter((e) => e.gravidade === 'alta').length} de gravidade alta</small></div>
      <div style={{ ...card, flex: '1 1 140px' }}><small style={{ opacity: .7 }}>RESOLVIDOS</small><div style={{ fontSize: 26, fontWeight: 800 }}>{all.length - abertos.length}</div><small>{all.length} no total</small></div>
      <div style={{ ...card, flex: '3 1 260px' }}><small style={{ opacity: .7 }}>METAS MAIS AFETADAS (ABERTOS)</small>
        <div style={{ fontSize: 14, marginTop: 4 }}>{byMeta.length ? byMeta.map((m) => <span key={m.meta} style={{ marginRight: 12 }}><b>{m.meta}</b>: {m.total}{m.altas ? <span style={{ color: '#b42318' }}> ({m.altas} alta{m.altas > 1 ? 's' : ''})</span> : null}</span>) : 'Nenhum problema aberto.'}</div></div>
    </div>

    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', margin: '0 0 8px' }}>
      <label style={{ fontSize: 13 }}>Mostrar: <select value={filter.status} onChange={(e) => setFilter({ ...filter, status: e.target.value as DiarioFilter['status'] })}><option value="aberto">Abertos</option><option value="resolvido">Resolvidos</option><option value="todos">Todos</option></select></label>
      <label style={{ fontSize: 13 }}>Meta: <select value={filter.meta} onChange={(e) => setFilter({ ...filter, meta: e.target.value })}><option value="">Todas</option>{options.map((m) => <option key={m}>{m}</option>)}</select></label>
      <label style={{ fontSize: 13 }}>Categoria: <select value={filter.categoria} onChange={(e) => setFilter({ ...filter, categoria: e.target.value })}><option value="">Todas</option>{CATEGORIAS.map((c) => <option key={c}>{c}</option>)}</select></label>
      <input type="search" placeholder="Buscar no texto" value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} style={{ flex: '1 1 160px', padding: 6 }} />
      {!standalone && <button type="button" className="secondary-button" onClick={() => void exportXlsx()} disabled={!all.length}>Baixar (Excel)</button>}
    </div>

    {!shown.length && <p style={{ fontSize: 14, opacity: .75 }}>{all.length ? 'Nenhum registro com esses filtros.' : 'Nenhum registro ainda. Use "Falar" ou digite o primeiro relato acima.'}</p>}
    {groups.map(([k, list]) => <section key={k} style={{ marginBottom: 14 }}>
      <h4 style={{ margin: '8px 0', textTransform: 'capitalize' }}>{monthLabel(k)} <small style={{ opacity: .6, fontWeight: 400 }}>({list.length})</small></h4>
      {list.map((e) => <article key={e.id} style={{ ...card, marginBottom: 8, borderLeft: `5px solid ${e.status === 'resolvido' ? '#0b7d4e' : GRAV_COLOR[e.gravidade]}`, opacity: e.status === 'resolvido' ? .85 : 1 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'baseline', fontSize: 13 }}>
          <b>{dBR(e.date)}</b><span style={{ color: GRAV_COLOR[e.gravidade], fontWeight: 700 }}>{e.status === 'resolvido' ? '✓ Resolvido' : `Gravidade ${GRAVIDADE_LABEL[e.gravidade].toLowerCase()}`}</span>
          <span style={{ opacity: .75 }}>{e.categoria}</span>{e.metas.map((m) => <span key={m} style={{ background: '#eef3f8', borderRadius: 10, padding: '1px 8px' }}>{m}</span>)}{e.via === 'voz' && <span title="Lançado por voz" style={{ opacity: .6 }}>🎤</span>}</div>
        <p style={{ margin: '6px 0', fontSize: 15, whiteSpace: 'pre-wrap' }}>{e.text}</p>
        {e.solucao && <p style={{ margin: '4px 0', fontSize: 13, color: '#0b7d4e' }}><b>Solução{e.resolvidoEm ? ` (${dBR(e.resolvidoEm)})` : ''}:</b> {e.solucao}</p>}
        {e.status === 'resolvido' && !e.solucao && e.resolvidoEm && <p style={{ margin: '4px 0', fontSize: 13, color: '#0b7d4e' }}>Resolvido em {dBR(e.resolvidoEm)}.</p>}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {e.status === 'aberto' ? <button type="button" className="ghost-button" onClick={() => resolve(e)}>Marcar como resolvido</button> : <button type="button" className="ghost-button" onClick={() => reopen(e)}>Reabrir</button>}
          <button type="button" className="ghost-button" onClick={() => edit(e)}>Editar</button><button type="button" className="ghost-button" style={{ color: '#b42318' }} onClick={() => remove(e)}>Apagar</button></div>
      </article>)}
    </section>)}
  </div>
}

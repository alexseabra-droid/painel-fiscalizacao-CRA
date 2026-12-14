import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { loadCobranca } from '../lib/cobranca'
import { useRegularizados } from './RegularizadosPrazo'
import { REGIONAL } from '../lib/config'
import { computeAbertosPorMes } from '../lib/inicioAno'
import { computeOndeEsta } from '../lib/ondeEsta'
import { computeOverview, type OverviewCard } from '../lib/overview'
import { loadReceipts, type SavedReceipts } from '../lib/recebimentos'
import { loadRegistros, type SavedRegistros } from '../lib/registroPJ'
import type { ProcessingResult, RawRow } from '../lib/processData'
import type { TabId } from './Sidebar'

const n = (v: number) => v.toLocaleString('pt-BR')
const card: React.CSSProperties = { flex: '1 1 300px', boxSizing: 'border-box', width: '100%', padding: '14px 16px', border: '1px solid #cfd8e6', borderRadius: 12, background: '#fff', display: 'flex', flexDirection: 'column', gap: 6 }
const big: React.CSSProperties = { fontSize: 26, fontWeight: 800, color: '#13315c', lineHeight: 1.1 }
const TONE = { good: { fontSize: 13, color: '#0b7d4e', fontWeight: 700 }, bad: { fontSize: 13, color: '#b42318', fontWeight: 700 }, muted: { fontSize: 13, opacity: .8 }, money: { fontSize: 22, fontWeight: 800, color: '#0b7d4e', lineHeight: 1.2 } } as const

/** Quadros que se moldam ao conteúdo (pedido de 14/12/2026): grade em "alvenaria", cada quadro com a altura do que tem dentro
 *  e os que têm gráfico/tabela/metas ocupam duas colunas quando há espaço. Só o layout; a ordem e o arrastar continuam nos quadros. */
const MasonryWide = createContext(false)
const ROW = 8, GAP = 12
export function MasonryGrid({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null), [wide, setWide] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setWide(el.clientWidth >= 640)); ro.observe(el); setWide(el.clientWidth >= 640)
    return () => ro.disconnect()
  }, [])
  return <MasonryWide.Provider value={wide}><div ref={ref} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gridAutoRows: ROW, columnGap: GAP, rowGap: 0 }}>{children}</div></MasonryWide.Provider>
}
export function MasonryItem({ wantsWide, children }: { wantsWide?: boolean; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null), [span, setSpan] = useState(30), wide = useContext(MasonryWide)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const calc = () => { const h = (el.firstElementChild as HTMLElement | null)?.offsetHeight ?? el.offsetHeight; setSpan(Math.max(1, Math.ceil((h + GAP) / ROW))) }
    calc()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(calc); if (el.firstElementChild) ro.observe(el.firstElementChild); return () => ro.disconnect()
  })
  return <div ref={ref} style={{ gridRowEnd: `span ${span}`, gridColumn: wantsWide && wide ? 'span 2' : undefined, minWidth: 0 }}>{children}</div>
}
const wantsWide = (c: OverviewCard) => !!(c.chart || c.table || (c.goals && c.goals.length > 2))

/** Barras empilhadas IA × sem IA; a última (resultado de hoje) em destaque, as demais esmaecidas (pedido de 12/12/2026). */
export function ActivesChart({ bars, links, onOpen }: { bars: NonNullable<OverviewCard['chart']>; links?: Record<string, string[]>; onOpen?: (numbers: string[], label: string) => void }) {
  const max = Math.max(1, ...bars.map((b) => b.total))
  const hasStrong = bars.some((b) => b.strong)
  return <div style={{ display: 'flex', flexDirection: 'column', gap: 5, margin: '4px 0 8px' }}>
    <div style={{ fontSize: 12, display: 'flex', gap: 14 }}><span style={{ color: '#9a6f1f', fontWeight: 700 }}>■ Criados pela IA</span><span style={{ color: '#12776c', fontWeight: 700 }}>■ Sem IA</span></div>
    {bars.map((b) => <div key={b.label} style={{ opacity: hasStrong && !b.strong ? .5 : 1 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: b.strong ? 14 : 12, fontWeight: b.strong ? 800 : 500, color: '#13315c' }}><span>{b.label}</span><span>{n(b.total)} <span style={{ fontWeight: 400, opacity: .75 }}>(IA {n(b.ia)} • sem IA {n(b.semIa)})</span>{b.ativos !== undefined && (onOpen && links?.[b.label]?.length ? <button type="button" onClick={() => onOpen(links[b.label], `abertos em ${b.label} e ainda ativos`)} title="Ver a lista destes processos" style={{ all: 'unset', cursor: 'pointer', fontWeight: 700, color: '#0b57d0', textDecoration: 'underline' }}> • {n(b.ativos)} ainda abertos</button> : <span style={{ fontWeight: 700, color: '#13315c' }}> • {n(b.ativos)} ainda abertos</span>)}</span></div>
      <div style={{ display: 'flex', height: b.strong ? 26 : 14, width: `${Math.max(2, (b.total / max) * 100)}%`, borderRadius: 4, overflow: 'hidden', background: '#e6ecf3', outline: b.strong ? '2px solid #13315c' : undefined }} title={`${n(b.ia)} IA • ${n(b.semIa)} sem IA`}>
        <div style={{ width: `${b.total ? (b.ia / b.total) * 100 : 0}%`, background: '#c8963e' }} /><div style={{ flex: 1, background: '#1b998b' }} /></div>
    </div>)}
  </div>
}

/** Um card de "Principais resultados" (Visão geral e celular usam o mesmo desenho). */
export function HighlightCard({ c, action, links, onOpen, drag }: { c: OverviewCard; action?: React.ReactNode; links?: Record<string, string[]>; onOpen?: (numbers: string[], label: string) => void; drag?: React.HTMLAttributes<HTMLDivElement> & { over?: boolean; dragging?: boolean } }) {
  const { over, dragging, ...dragProps } = drag || {}
  return <div {...dragProps} title={drag ? 'Arraste para mudar a ordem' : undefined} style={{ ...card, ...(drag ? { cursor: 'grab' } : {}), ...(over ? { outline: '3px dashed #1b5fb5', outlineOffset: 2 } : {}), ...(dragging ? { opacity: .45 } : {}) }}><small style={{ opacity: .7 }}>{c.kicker}</small><span style={big}>{c.value}</span>
    {c.goals && <ul style={{ margin: 0, paddingLeft: 0, listStyle: 'none', fontSize: 13, lineHeight: 1.5 }}>{c.goals.map((g) => <li key={g.id} style={{ display: 'flex', gap: 8 }}><span style={{ color: g.reached ? '#0b7d4e' : '#b42318', fontWeight: 700, minWidth: 54, textAlign: 'right' }}>{g.pctText}</span><span title={g.title}>{g.id}. {g.label} <span style={{ opacity: .6 }}>({n(g.done)} de {n(g.planned)})</span></span></li>)}</ul>}
    {c.chart && <ActivesChart bars={c.chart} links={links} onOpen={onOpen} />}
    {c.table && <table style={{ borderCollapse: 'collapse', fontSize: 13, width: '100%' }}><tbody>{c.table.map((r, i) => <tr key={i} style={i === 0 ? { color: '#5c6b7a', fontSize: 12 } : undefined}>{r.map((x, j) => <td key={j} style={{ padding: '3px 6px', borderBottom: '1px solid #e6ecf3', textAlign: j ? 'right' : 'left', fontWeight: c.key === 'inicio' ? (/^= |^Ativos em/.test(r[0]) ? 700 : undefined) : i && j === 1 && x !== 'não informado' ? 700 : undefined, color: x.startsWith('+') ? '#0b7d4e' : x.startsWith('-') ? '#b42318' : undefined }}>{x}</td>)}</tr>)}</tbody></table>}
    {c.lines.map((l, i) => <span key={i} style={l.tone ? TONE[l.tone] : { fontSize: l.strong ? 13 : 14 }}>{l.strong && <strong>{l.strong} </strong>}{l.text}</span>)}
    {action}</div>
}

/** Visão geral (pedido de 10/12/2026): resumo das metas do setor, metas dos fiscais, multas pagas, Inadimplência PJ e Registro PJ, com link para cada aba.
 *  Contas em `computeOverview` (lib/overview.ts), as mesmas das abas e do resumo do celular; só mostra o que existe nas bases carregadas e nas abas que a pessoa pode abrir. */
export function OverviewHighlights({ result, rows, extras, reloadKey, canSee, onTab, onPlace }: { result: ProcessingResult; rows: RawRow[]; extras: Record<string, string[]>; reloadKey: number; canSee: (t: TabId) => boolean; onTab: (t: TabId) => void; onPlace?: (place: string) => void }) {
  const [receipts, setReceipts] = useState<SavedReceipts | null>(null)
  const [registros, setRegistros] = useState<SavedRegistros | null>(null)
  useEffect(() => { void loadReceipts().then(setReceipts); void loadRegistros().then(setRegistros) }, [reloadKey])
  const allowed = (['processos', 'setor', 'fiscais', 'pagas', 'inad', 'registro'] as TabId[]).filter(canSee).join(',')
  const o = useMemo(() => computeOverview(result, rows, extras, receipts?.payments || [], registros?.registros || null, loadCobranca(), (t) => allowed.split(',').includes(t)), [result, rows, extras, receipts, registros, allowed, reloadKey])
  // Jurídico e CFA (pedido de 12/12/2026): só nesta tela, como na aba Outras informações (andamentos do SisDoc podem estar incompletos);
  // fica fora de computeOverview, então não vai para o celular, relatórios nem apresentações.
  const showFora = canSee('outras')
  const asOf = result.generatedAt || new Date()
  const fora = useMemo(() => (showFora ? computeOndeEsta(rows, asOf) : []), [showFora, rows, asOf])
  const foraCards: OverviewCard[] = fora.map((l) => ({ key: l.local, tab: 'outras', tabLabel: 'Outras informações', kicker: `PROCESSOS NO ${l.local === 'juridico' ? 'JURÍDICO' : 'CFA'} (SISDOC)`, value: `${n(l.total)} processos`,
    lines: [
      ...(l.total ? [{ text: `${l.medianDays !== null ? `Tempo típico lá: ${n(l.medianDays)} dias (mediana)` : ''}${l.oldest ? `${l.medianDays !== null ? ' • ' : ''}mais antigo desde ${l.oldest.toLocaleDateString('pt-BR')}` : ''}` }] : []),
      ...(l.byFiscal.length ? [{ tone: 'muted' as const, text: l.byFiscal.map((f) => `${f.fiscal.split(' ')[0]} ${n(f.total)}`).join(' • ') }] : []),
      ...(l.over180 ? [{ tone: 'bad' as const, text: `${n(l.over180)} há mais de 180 dias` }] : []),
      { tone: 'muted' as const, text: 'Pelos andamentos do SisDoc, que podem estar incompletos. Só para acompanhamento interno.' }] }))
  // Sinalização (pedido de 14/12/2026): regularizados dentro do prazo do AI e ainda não arquivados → arquivar o processo e cancelar a multa.
  const reg = useRegularizados(result, rows, reloadKey).all
  const regCard: OverviewCard[] = reg.length && canSee('panorama') ? [{ key: 'arquivar', tab: 'panorama', tabLabel: 'Panorama dos processos', kicker: 'PARA ARQUIVAR', value: `${n(reg.length)} ${reg.length === 1 ? 'processo' : 'processos'}`,
    lines: [{ tone: 'bad' as const, text: 'Regularizaram dentro do prazo do Auto de Infração: fazer a FOLHA DE ARQUIVAMENTO (não deviam seguir para Ofício Recurso ao CFA) e cancelar a multa, se houver.' },
      ...(reg.filter((x) => x.phase === 'Ofício Recurso ao CFA').length ? [{ tone: 'bad' as const, text: `${n(reg.filter((x) => x.phase === 'Ofício Recurso ao CFA').length)} já estão em Ofício Recurso ao CFA` }] : []),
      { tone: 'muted' as const, text: [...reg.reduce((m, x) => m.set(x.fiscal.split(' ')[0], (m.get(x.fiscal.split(' ')[0]) || 0) + 1), new Map<string, number>())].map(([f, c]) => `${f} ${n(c)}`).join(' • ') }] }] : []
  // Ordem dos quadros (pedido de 14/12/2026): arrastar com o mouse; fica guardada neste navegador.
  const orderKey = `fiscflux:ordemVisaoGeral:${REGIONAL.sigla}`
  const [order, setOrder] = useState<string[]>(() => { try { const v = JSON.parse(localStorage.getItem(orderKey) || '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [] } catch { return [] } })
  const [dragKey, setDragKey] = useState<string | null>(null), [overKey, setOverKey] = useState<string | null>(null)
  const cards0 = [...regCard, ...o.cards.filter((c) => !c.detail)].map((c) => c.key !== 'inicio' || !foraCards.length ? c : { ...c, lines: [...c.lines, { text: foraCards.map((f) => `${f.key === 'juridico' ? 'No Jurídico' : 'No CFA'}: ${f.value.split(' ')[0]}`).join(' • ') }, { tone: 'muted' as const, text: 'Detalhes na aba Panorama dos processos.' }] })
  const rank = (k: string, d: number) => { const x = order.indexOf(k); return x < 0 ? 1000 + d : x }
  const cards = cards0.map((c, d) => ({ c, r: rank(c.key, d) })).sort((a, b) => a.r - b.r).map((x) => x.c)
  function moveCard(from: string, to: string) {
    if (from === to) return
    const all: string[] = cards.map((c) => c.key as string), forward = all.indexOf(from) < all.indexOf(to)
    const keys = all.filter((k) => k !== from), at = keys.indexOf(to)
    keys.splice(at < 0 ? keys.length : at + (forward ? 1 : 0), 0, from) // arrastar para a frente coloca depois do quadro alvo; para trás, antes
    setOrder(keys); try { localStorage.setItem(orderKey, JSON.stringify(keys)) } catch { /* sem espaço */ }
  }
  const resetOrder = () => { setOrder([]); try { localStorage.removeItem(orderKey) } catch { /* ok */ } }
  if (!cards.length) return null
  const missing = [!receipts && 'Recebimentos do SISCAF (multas pagas e Inadimplência PJ)', !registros && canSee('registro') && 'relação de PJ registradas (Registro PJ)'].filter(Boolean)
  return <div className="fiscal-dashboard">
    <div className="section-heading compact"><div><p className="eyebrow">RESUMO</p><h3>Principais resultados de {o.year}</h3>
      <p>Os mesmos números das abas. Clique para abrir a aba com os detalhes. <b>Arraste os quadros com o mouse para mudar a ordem</b>{order.length ? <> (<button type="button" className="ghost-button" onClick={resetOrder}>voltar à ordem padrão</button>)</> : null}.{missing.length ? ` Para ver também: carregue na aba Bases ${missing.join(' e ')}.` : ''}</p></div></div>
    <MasonryGrid>{cards.map((c) => <MasonryItem key={c.key} wantsWide={wantsWide(c)}><HighlightCard c={c} drag={{ draggable: true, over: overKey === c.key && dragKey !== c.key, dragging: dragKey === c.key, onDragStart: (e) => { setDragKey(c.key); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.key) }, onDragOver: (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (overKey !== c.key) setOverKey(c.key) }, onDragLeave: () => setOverKey((k) => (k === c.key ? null : k)), onDrop: (e) => { e.preventDefault(); if (dragKey) moveCard(dragKey, c.key); setDragKey(null); setOverKey(null) }, onDragEnd: () => { setDragKey(null); setOverKey(null) } }} action={canSee(c.tab) ? <button type="button" className="ghost-button" style={{ alignSelf: 'flex-start', marginTop: 'auto' }} onClick={() => onTab(c.tab)}>{c.tabLabel} →</button> : null} /></MasonryItem>)}</MasonryGrid>
  </div>
}

/** Seção "Panorama dos processos" (aba Processos): todo o detalhe de processos junto; a Visão geral fica só com o resumo (pedido de 13/12/2026). Só na tela. */
export function ProcessosPanorama({ result, rows, extras, canSeeOutras, onPlace, onTab, onOpenProcesses }: { onOpenProcesses?: (numbers: string[], label: string) => void; result: ProcessingResult; rows: RawRow[]; extras: Record<string, string[]>; canSeeOutras: boolean; onPlace?: (place: string) => void; onTab?: (t: TabId) => void }) {
  const o = useMemo(() => computeOverview(result, rows, extras, [], null, [], (t) => t === 'processos'), [result, rows, extras])
  const asOf = result.generatedAt || new Date()
  const fora = useMemo(() => (canSeeOutras ? computeOndeEsta(rows, asOf) : []), [canSeeOutras, rows, asOf])
  const foraCards: OverviewCard[] = fora.map((l) => ({ key: l.local, tab: 'outras', tabLabel: 'Outras informações', kicker: `PROCESSOS NO ${l.local === 'juridico' ? 'JURÍDICO' : 'CFA'} (SISDOC)`, value: `${n(l.total)} processos`,
    lines: [
      ...(l.total ? [{ text: `${l.medianDays !== null ? `Tempo típico lá: ${n(l.medianDays)} dias (mediana)` : ''}${l.oldest ? `${l.medianDays !== null ? ' • ' : ''}mais antigo desde ${l.oldest.toLocaleDateString('pt-BR')}` : ''}` }] : []),
      ...(l.byFiscal.length ? [{ tone: 'muted' as const, text: l.byFiscal.map((f) => `${f.fiscal.split(' ')[0]} ${n(f.total)}`).join(' • ') }] : []),
      ...(l.over180 ? [{ tone: 'bad' as const, text: `${n(l.over180)} há mais de 180 dias` }] : []),
      { tone: 'muted' as const, text: 'Pelos andamentos do SisDoc, que podem estar incompletos. Só para acompanhamento interno.' }] }))
  const detail = o.cards.filter((c) => c.detail)
  const abertosLinks = useMemo(() => Object.fromEntries(computeAbertosPorMes(result, extras).months.map((m) => [m.label, m.ativosNumeros])), [result, extras])
  if (!detail.length && !foraCards.length) return null
  return <div className="fiscal-dashboard" style={{ marginBottom: 16 }}>
    <div className="section-heading compact"><div><p className="eyebrow">PANORAMA DOS PROCESSOS</p><h3>Aberturas por mês</h3>
      <p>Aberturas por mês e processos para arquivar. Os ativos de 2026 estão no quadro da Visão geral; a lista com filtros está na aba Acompanhamento dos Processos.</p></div></div>
    <MasonryGrid>{[...detail, ...foraCards].map((c) => <MasonryItem key={c.key} wantsWide={wantsWide(c)}><HighlightCard c={c} links={c.key === 'abertos' ? abertosLinks : undefined} onOpen={onOpenProcesses} action={foraCards.includes(c) ? <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
      {onPlace && <button type="button" className="ghost-button" onClick={() => onPlace(c.key === 'juridico' ? 'No Jurídico' : 'No CFA')}>Ver a lista →</button>}
      {onTab && <button type="button" className="ghost-button" onClick={() => onTab('outras')}>Outras informações →</button>}</div> : undefined} /></MasonryItem>)}</MasonryGrid>
  </div>
}

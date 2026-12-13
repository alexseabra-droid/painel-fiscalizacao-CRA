import { teamSlideModel, withTeamFrame } from '../lib/teamSlide'
import { useEffect, useMemo, useRef, useState } from 'react'
import { availableYears, buildExecutiveData, hasCityColumn } from '../lib/executiveReport'
import { buildGoalsData, goalsYears } from '../lib/goalsReport'
import { computeSectorGoals } from '../lib/sectorGoals'
import { META_YEAR, CUSTOM_GOALS, META_RULES, REGIONAL, sourceNote } from '../lib/config'
import { falar, pararVoz, vozDisponivel } from '../lib/voz'
import { roteiroTxt, executiveStoryboard, goalsStoryboard, sectorStoryboard, slideSeconds, type Storyboard } from '../lib/storyboard'
import { saveFile } from '../lib/saveFile'
import type { ProcessingResult, RawRow } from '../lib/processData'
import { PresentStage } from './PresentStage'
import { computeInad, loadReceipts, receiptsConsulted, summarizeInad, type SavedReceipts } from '../lib/recebimentos'
import { computeMultas } from '../lib/multas'
import { sampleYears } from '../lib/multasPagas'
import { inadStoryboard, multasPagasStoryboard, registroPJStoryboard, summaryStoryboard } from '../lib/summaryStoryboard'
import { paidDeckData } from './MultasPagas'
import type { DeckModel } from '../lib/deckHost'
import { computeRegistroPJ, loadRegistros, type SavedRegistros } from '../lib/registroPJ'

type Props = { result: ProcessingResult; rows: RawRow[]; extras?: Record<string, string[]>; reloadKey?: number }
type Kind = 'todas' | 'resumo' | 'metas' | 'setor' | 'executivo' | 'inad' | 'pagas' | 'registro'
const KIND_NAME: Record<Exclude<Kind, 'todas'>, string> = { resumo: 'Apresentação resumida', metas: 'Evolução das metas', setor: 'Metas do setor', executivo: 'Relatório executivo por município', inad: 'Inadimplência PJ', pagas: 'Multas pagas (todos os anos)', registro: 'Registro PJ' }
type Tts = { speak: (what: string | { text: string }[], o?: { language?: string; voice?: string }) => Promise<unknown>; stop: () => Promise<void>; pause: () => Promise<void>; resume: () => Promise<void> }
/** Divide a narração em trechos de até ~1.500 caracteres, sem cortar frases. */

/** Roteiro (txt) e vídeo de cada apresentação: só quando o operador clica. O vídeo é gravado no navegador, sem áudio. */
export function VideoPanel({ result, rows, extras, reloadKey = 0 }: Props) {
  const [receipts, setReceipts] = useState<SavedReceipts | null>(null)
  useEffect(() => { void loadReceipts().then(setReceipts) }, [reloadKey])
  const [registros, setRegistros] = useState<SavedRegistros | null>(null)
  useEffect(() => { void loadRegistros().then(setRegistros) }, [reloadKey])
  const regData = useMemo(() => (registros ? computeRegistroPJ(rows, extras || {}, registros.registros) : null), [rows, extras, registros])
  const multaRecords = useMemo(() => computeMultas(rows, extras).records, [rows, extras])
  const payments = useMemo(() => receipts?.payments || [], [receipts])
  const pYears = useMemo(() => sampleYears(payments, multaRecords), [payments, multaRecords])
  const now = new Date().getFullYear()
  const gYears = useMemo(() => goalsYears(result), [result])
  const eYears = useMemo(() => availableYears(rows), [rows])
  const hasCity = useMemo(() => hasCityColumn(rows), [rows])
  const inadData = useMemo(() => summarizeInad(computeInad(rows, extras || {}, payments).records.filter((r) => r.opened?.getFullYear() === META_YEAR)), [rows, extras, payments])
  /** Apresentações disponíveis com as bases carregadas (toda apresentação criada numa aba entra aqui e em "Todas"). */
  const kinds = useMemo(() => (['resumo', ...(META_RULES ? ['metas'] : []), ...(!CUSTOM_GOALS ? ['setor'] : []), ...(hasCity ? ['executivo'] : []), ...(payments.length ? ['inad', 'pagas'] : []), ...(regData ? ['registro'] : [])] as Exclude<Kind, 'todas'>[]), [hasCity, payments.length, regData])
  const [kind, setKind] = useState<Kind>('todas')
  const [year, setYear] = useState<number | null>(null)
  const [seconds, setSeconds] = useState<string>('auto')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [mailLink, setMailLink] = useState('')
  const cancel = useRef({ cancelled: false })
  const canvas = useRef<HTMLCanvasElement>(null)
  const live = useRef({ stop: false })
  const [playing, setPlaying] = useState(false)
  const [paused, setPaused] = useState(false)
  useEffect(() => () => { live.current.stop = true; void pararVoz() }, [])
  const [withFiscal, setWithFiscal] = useState(true)
  const [stage, setStage] = useState<Storyboard | null>(null)
  const [stageDeck, setStageDeck] = useState<DeckModel | null>(null)
  /** Reunião: as mesmas lâminas do PPTX baixado (gravadas na hora, sem gerar o arquivo). */
  async function openMeeting() {
    setMessage(''); setBusy(true)
    try {
      const sb = storyboard(); if (!sb) return
      const { captureDecks } = await import('../lib/deckHost')
      const consolidated = kind === 'todas'
      const { model, failed } = await captureDecks(consolidated ? todas.map((k) => ({ name: KIND_NAME[k], build: () => deckFor(k, defaultYear(k), true) })) : [{ name: sb.name, build: () => deckFor(kind as Exclude<Kind, 'todas'>, selected as number) }], { dropEndings: consolidated })
      if (consolidated && model.slides.length) { const team = teamSlideModel(); if (team) model.slides.push(team) }
      if (consolidated && model.slides.length) model.slides.push({ bg: { color: '0B2545' }, notes: 'Obrigado.', items: [
        { k: 'text', t: 'Obrigado', o: { x: 0.7, y: 2.6, w: 11.9, h: 1.5, fontFace: 'Cambria', fontSize: 66, bold: true, color: 'FFFFFF', margin: 0 } },
        { k: 'text', t: `${REGIONAL.nome} • Coordenação de Fiscalização`, o: { x: 0.7, y: 4.1, w: 11.9, h: 0.5, fontFace: 'Calibri', fontSize: 16, color: 'C9D6E3', margin: 0 } },
        { k: 'text', t: sourceNote(consulted('todas')), o: { x: 0.7, y: 6.6, w: 11.9, h: 0.4, fontFace: 'Calibri', fontSize: 12, color: 'C9D6E3', margin: 0 } }] })
      if (!model.slides.length) { setMessage(failed.join('; ') || 'Nada a apresentar.'); return }
      if (failed.length) setMessage(`Não entraram: ${failed.join('; ')}.`)
      setStageDeck(model); setStage(sb)
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Não foi possível abrir.') } finally { setBusy(false) }
  }
  const years = kind === 'metas' ? gYears : kind === 'setor' ? [META_YEAR] : kind === 'pagas' ? (pYears.length ? [0, ...pYears] : []) : kind === 'inad' || kind === 'registro' ? [META_YEAR] : kind === 'resumo' || kind === 'todas' ? [now] : eYears
  const selected = year !== null && years.includes(year) ? year : kind === 'pagas' ? years[0] : years.find((y) => y === now) ?? years[0]

  /** Ano padrão de cada apresentação quando entra em "Todas". */
  const defaultYear = (k: Exclude<Kind, 'todas'>) => k === 'metas' ? (gYears.includes(now) ? now : gYears[0]) : k === 'executivo' ? (eYears.includes(now) ? now : eYears[0]) : k === 'pagas' ? 0 : k === 'resumo' ? now : META_YEAR
  function sbFor(k: Exclude<Kind, 'todas'>, y: number): Storyboard {
    if (k === 'resumo') return summaryStoryboard(result, rows, extras || {}, payments)
    if (k === 'pagas') return multasPagasStoryboard(paidDeckData(payments, multaRecords, y, receipts, rows))
    if (k === 'inad') return inadStoryboard(inadData, META_YEAR)
    if (k === 'registro') return registroPJStoryboard(regData!)
    if (k === 'setor') return sectorStoryboard(computeSectorGoals(rows, extras || {}, result), { withFiscal, asOf: result.generatedAt || new Date(), year: META_YEAR })
    if (k === 'metas') {
      const data = buildGoalsData(result, y)
      const failed = data.checks.filter((c) => !c.ok)
      if (failed.length) throw new Error(`Auditoria reprovada (${failed.map((f) => f.name).join('; ')}). Nada foi gerado.`)
      return goalsStoryboard(data)
    }
    const data = buildExecutiveData(rows, y, extras)
    const failed = data.checks.filter((c) => !c.ok)
    if (failed.length) throw new Error(`Auditoria reprovada (${failed.map((f) => f.name).join('; ')}). Nada foi gerado.`)
    return executiveStoryboard(data)
  }
  async function deckFor(k: Exclude<Kind, 'todas'>, y: number, consolidated = false): Promise<ArrayBuffer> {
    if (k === 'resumo') return (await import('../lib/summaryDeck')).buildSummaryDeck((await import('../lib/summaryData')).summaryData(result, rows, extras || {}, payments), { consolidated })
    if (k === 'pagas') return (await import('../lib/multasPagasDeck')).buildMultasPagasDeck(paidDeckData(payments, multaRecords, y, receipts, rows), { consolidated })
    if (k === 'registro') return (await import('../lib/registroPJDeck')).buildRegistroPJDeck(regData!, { asOf: result.generatedAt || new Date(), consolidated })
    if (k === 'inad') return (await import('../lib/inadDeck')).buildInadDeck(inadData, receipts!, { year: META_YEAR })
    if (k === 'setor') return (await import('../lib/sectorDeck')).buildSectorDeck(computeSectorGoals(rows, extras || {}, result), { withFiscal, asOf: result.generatedAt || new Date(), year: META_YEAR })
    if (k === 'metas') return (await import('../lib/goalsDeck')).buildGoalsDeck(buildGoalsData(result, y))
    return (await import('../lib/executiveDeck')).buildExecutiveDeck(buildExecutiveData(rows, y, extras), { consolidated })
  }
  /** Quadros que ficam fora da Consolidada (pedido de 10/12/2026): capa do executivo, comparativo anual de multas pagas, Registro PJ por fiscal e lista de empresas. */
  const consolidatedOut = (k: Exclude<Kind, 'todas'>, kicker = '') => (k === 'resumo' && (kicker.startsWith('META DE') || (kicker.startsWith('ENCAMINHADO PARA COBRANÇA') && payments.length > 0))) || (k === 'executivo' && (kicker.startsWith('RELATÓRIO EXECUTIVO') || kicker.includes('TRAMITAÇÃO OPERACIONAL'))) || (k === 'pagas' && kicker === 'COMPARATIVO ANUAL') || (k === 'registro' && (kicker === 'POR FISCAL' || kicker === 'EMPRESAS' || kicker === 'COMPARATIVO COM O TOTAL'))
  /** "Todas as apresentações": sem evolução das metas, metas do setor e Inadimplência PJ (pedido do Alexandre); continuam disponíveis uma a uma. */
  const todas = useMemo(() => kinds.filter((k) => k !== 'metas' && k !== 'setor' && k !== 'inad'), [kinds])
  /** Data da consulta: base de processos (Sisdoc) ou, nas apresentações só de recebimentos, o relatório do SISCAF. */
  const consulted = (k: Kind) => (k === 'pagas' || k === 'inad' ? receiptsConsulted(receipts) : (result.generatedAt || new Date()).toLocaleDateString('pt-BR'))
  function withSource(sb: Storyboard | null, k: Kind): Storyboard | null {
    if (!sb?.slides.length) return sb
    // Quadro da equipe do setor antes do último (pedido de 11/12/2026), também na Consolidada (uma vez).
    const all = withTeamFrame(sb.slides)
    const slides = all.map((q, i) => (i === all.length - 1 ? { ...q, source: sourceNote(consulted(k)) } : q))
    return { ...sb, slides }
  }
  function storyboard(): Storyboard | null { return withSource(storyboardRaw(), kind) }
  function storyboardRaw(): Storyboard | null {
    if (kind === 'todas') {
      const slides: Storyboard['slides'] = []
      for (const k of todas) { try { slides.push(...sbFor(k, defaultYear(k)).slides.filter((q) => q.kicker !== 'ENCERRAMENTO' && !consolidatedOut(k, q.kicker))) } catch { /* apresentação sem dados ou com auditoria reprovada: fica de fora */ } }
      slides.push({ kicker: 'ENCERRAMENTO', title: 'Obrigado', narration: 'Obrigado.' })
      // "SLIDE N" segue a posição no arquivo inteiro (pedido de 10/12/2026).
      slides.forEach((q, i) => { q.kicker = q.kicker.replace(/^SLIDE \d+ • /, `SLIDE ${String(i + 1).padStart(2, '0')} • `) })
      return { name: 'Apresentação Consolidada', fileBase: `Consolidada_${now}`, slides }
    }
    if (selected === undefined || selected === null || (!selected && kind !== 'pagas')) return null
    return sbFor(kind, selected)
  }

  /** Monta o arquivo da apresentação escolhida (PPTX ou HTML). */
  async function buildFile(fmt: 'pptx' | 'html'): Promise<{ sb: Storyboard; blob: Blob | ArrayBuffer; name: string; extra: string } | null> {
      const sb = storyboard(); if (!sb) return null
      let blob: Blob | ArrayBuffer, extra = ''
      if (fmt === 'html') blob = (await import('../lib/presentationHtml')).presentationHtml(sb)
      else if (kind === 'todas') {
        const { mergeDecks } = await import('../lib/deckHost')
        const out = await mergeDecks(todas.map((k) => ({ name: KIND_NAME[k], build: () => deckFor(k, defaultYear(k), true) })), { title: 'Apresentação Consolidada', subtitle: `${result.generatedAt ? `Posição em ${result.generatedAt.toLocaleDateString('pt-BR')} • ` : ''}resumo, executivo, multas pagas e registro PJ`, index: false, closing: `${REGIONAL.nome} • Coordenação de Fiscalização`, source: sourceNote(consulted('todas')) })
        blob = out.data; if (out.failed.length) extra = ` Não entraram: ${out.failed.join('; ')}.`
      } else blob = await deckFor(kind, selected as number)
      return { sb, blob, name: `Apresentacao_${sb.fileBase}.${fmt}`, extra }
  }
  /** Baixa a apresentação escolhida: PPTX (editável) ou HTML (abre offline em qualquer navegador, com setas). */
  async function download(fmt: 'pptx' | 'html') {
    setBusy(true); setMessage(''); setMailLink('')
    try {
      const f = await buildFile(fmt); if (!f) return
      const { sb, blob, extra } = f
      const saved = await saveFile(f.name, blob)
      setMessage(saved.ok ? `Apresentação de ${sb.name} baixada (${fmt.toUpperCase()}${fmt === 'html' ? ': abre em qualquer navegador, mesmo sem internet; avance com as setas' : ''}).${extra}` : saved.message)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível gerar.')
    } finally { setBusy(false) }
  }

  /** Enviar por e-mail (pedido de 11/12/2026): no celular e nos navegadores que permitem, abre o compartilhamento do sistema com o
   *  arquivo anexado (escolha o app de e-mail); nos demais, baixa o arquivo e abre o e-mail com assunto e texto prontos — anexe o
   *  arquivo baixado (o navegador não deixa anexar sozinho). Nada passa por servidor. */
  async function sendEmail(fmt: 'pptx' | 'html') {
    setBusy(true); setMessage(''); setMailLink('')
    try {
      const f = await buildFile(fmt); if (!f) return
      const type = fmt === 'pptx' ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation' : 'text/html'
      const file = new File([f.blob], f.name, { type })
      const subject = `${f.sb.name} — ${REGIONAL.sigla} - Coordenação de Fiscalização`
      const body = `Prezados,\n\nSegue em anexo a apresentação "${f.sb.name}" (${f.name}).\n\nAtenciosamente,\nCoordenação de Fiscalização - ${REGIONAL.sigla}`
      const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
      if (nav.share && nav.canShare?.({ files: [file] })) {
        try { await nav.share({ files: [file], title: subject, text: body }); setMessage(`Escolha o e-mail no compartilhamento: a apresentação vai anexada.${f.extra}`); return }
        catch (e) { if ((e as { name?: string })?.name === 'AbortError') { setMessage('Envio cancelado.'); return } }
      }
      const saved = await saveFile(f.name, f.blob)
      const link = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace('Segue em anexo', 'Segue em anexo (anexe o arquivo baixado)'))}`
      setMailLink(link)
      try { window.open(link, '_blank') } catch { /* o link fica na tela */ }
      setMessage(saved.ok ? `Arquivo ${f.name} baixado. No e-mail que abriu, anexe esse arquivo (o navegador não deixa anexar sozinho). Se o e-mail não abriu, use o link abaixo.${f.extra}` : saved.message)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível gerar.')
    } finally { setBusy(false) }
  }

  async function run(what: 'txt' | 'video') {
    setBusy(true); setMessage(''); cancel.current = { cancelled: false }
    try {
      const sb = storyboard(); if (!sb) return
      if (what === 'txt') {
        const saved = await saveFile(`Roteiro_${sb.fileBase}.txt`, new Blob([roteiroTxt(sb)], { type: 'text/plain;charset=utf-8' }))
        setMessage(saved.ok ? `Roteiro de ${sb.name} gerado (${sb.slides.length} quadros).` : saved.message)
        return
      }
      const fixed = seconds === 'auto' ? 'auto' : Number(seconds)
      const total = sb.slides.reduce((s, q) => s + slideSeconds(q, fixed), 0)
      setMessage(`Gravando ${sb.slides.length} quadros (cerca de ${total} s). Mantenha esta aba aberta até terminar.`)
      const { makeVideo } = await import('../lib/videoMaker')
      const video = await makeVideo(sb, fixed, (i, n) => setMessage(`Gravando quadro ${Math.min(i + 1, n)} de ${n}… mantenha esta aba aberta.`), cancel.current)
      const saved = await saveFile(`Video_${sb.fileBase}.${video.ext}`, video.blob)
      setMessage(saved.ok ? `Vídeo de ${sb.name} gerado (${video.seconds} s, sem áudio, com legenda do roteiro).` : saved.message)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível gerar.')
    } finally { setBusy(false) }
  }

  /** Apresentação ao vivo com a voz do Claude (disponível no Chrome do computador): cada quadro é narrado e a tela avança sozinha. */
  async function presentWithVoice() {
    setMessage(''); live.current = { stop: false }
    try {
      const sb = storyboard(); if (!sb) return
      if (!(await vozDisponivel())) { setMessage('A voz não está disponível neste navegador. Use o Chrome no computador, ou gere o vídeo sem voz.'); return }
      const { drawSlide } = await import('../lib/videoMaker')
      setPlaying(true); setPaused(false)
      for (let i = 0; i < sb.slides.length && !live.current.stop; i++) {
        const q = sb.slides[i], ctx = canvas.current?.getContext('2d'); if (!ctx) break
        const est = slideSeconds(q, 'auto'), t0 = performance.now()
        drawSlide(ctx, q, i, sb.slides.length, 0)
        const timer = window.setInterval(() => drawSlide(ctx, q, i, sb.slides.length, Math.min(0.99, (performance.now() - t0) / 1000 / est)), 400)
        try {
          await falar(q.narration)
          // Tempo para ler: fica no quadro até completar o tempo de leitura (pedido de 10/12/2026).
          while (!live.current.stop && performance.now() - t0 < est * 1000) await new Promise((r) => setTimeout(r, 200))
        } finally { window.clearInterval(timer) }
        if (live.current.stop) break
        drawSlide(ctx, q, i, sb.slides.length, 1)
      }
      setMessage(live.current.stop ? 'Apresentação interrompida.' : `Apresentação de ${sb.name} concluída.`)
    } catch (error) {
      const code = (error as { code?: string })?.code
      setMessage(code === 'no_gesture' ? 'Clique de novo no botão para iniciar a voz.' : code === 'not_granted' ? 'A leitura em voz alta está desligada para esta página (menu Permissões).' : code === 'stopped' ? 'Apresentação interrompida.' : error instanceof Error ? error.message : 'Não foi possível apresentar com voz.')
    } finally { setPlaying(false); setPaused(false) }
  }
  async function stopVoice() {
    live.current.stop = true
    await pararVoz()
  }
  async function togglePause() {
    const api = (window as unknown as { claude?: { use?: (n: string) => Promise<Tts | null> } }).claude
    try { const t = await api?.use?.('tts'); if (paused) { await t?.resume(); if (typeof speechSynthesis !== 'undefined') speechSynthesis.resume(); setPaused(false) } else { await t?.pause(); if (typeof speechSynthesis !== 'undefined') speechSynthesis.pause(); setPaused(true) } } catch { /* ignora */ }
  }

  const disabled = busy || playing || (kind !== 'todas' && (selected === undefined || (!selected && kind !== 'pagas'))) || (kind === 'executivo' && !hasCity)
  return <div className="fiscal-dashboard"><div className="section-heading compact"><div><p className="eyebrow">APRESENTAÇÃO, ROTEIRO E VÍDEO</p><h3>Gerar e baixar a apresentação</h3>
    <p>Escolha a apresentação (inclusive a <strong>resumida</strong>, com os principais resultados de todas, e a de <strong>multas pagas</strong>) e gere, quando quiser, o roteiro de fala em texto ou um vídeo com os quadros e a legenda do roteiro. O vídeo é gravado neste navegador, sem áudio; "Apresentar com voz" toca os quadros ao vivo com a voz do Claude (Chrome no computador). Os números são os mesmos dos arquivos PPTX.</p></div></div>
    <p style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', margin: 0 }}>
      <label>Apresentação: <select value={kind} onChange={(e) => { setKind(e.target.value as Kind); setYear(null) }}><option value="todas">Apresentação Consolidada</option>{META_RULES && <option value="metas">Evolução das metas</option>}{!CUSTOM_GOALS && <option value="setor">Metas do setor</option>}<option value="executivo">Relatório executivo por município</option>{payments.length > 0 && <option value="inad">Inadimplência PJ</option>}{payments.length > 0 && <option value="pagas">Multas pagas</option>}{regData && <option value="registro">Registro PJ</option>}</select></label>
      {kind !== 'resumo' && kind !== 'todas' && kind !== 'inad' && kind !== 'registro' && <label>Ano: <select value={selected ?? ''} onChange={(e) => setYear(Number(e.target.value))}>{years.map((y) => <option key={y} value={y}>{y === 0 ? 'Todos os anos' : y}</option>)}</select></label>}
      {kind === 'setor' && <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={withFiscal} onChange={(e) => setWithFiscal(e.target.checked)} />Incluir metas por fiscal</label>}
      <label>Duração por quadro: <select value={seconds} onChange={(e) => setSeconds(e.target.value)}><option value="auto">Automática (pelo texto)</option><option value="6">6 s</option><option value="10">10 s</option><option value="15">15 s</option><option value="20">20 s</option></select></label></p>
    {kind === 'executivo' && !hasCity && <p>A base carregada não tem a coluna <strong>Cidade</strong>; o relatório por município precisa dela.</p>}
    <p style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '10px 0 0' }}>
      <button className="primary-button" disabled={disabled} onClick={() => void download('pptx')}>Baixar apresentação (PPTX)</button>
      <button className="primary-button" disabled={disabled} onClick={() => void download('html')}>Baixar apresentação (navegador)</button>
      <button className="secondary-button" disabled={disabled} onClick={() => void sendEmail('pptx')} title="Anexa o PPTX num e-mail (no computador: baixa o arquivo e abre o e-mail para anexar)">Enviar por e-mail (PPTX)</button>
      <button className="secondary-button" disabled={disabled} onClick={() => void run('txt')}>Baixar roteiro (txt)</button>
      <button className="primary-button" disabled={disabled} onClick={() => void run('video')}>{busy ? 'Gravando…' : 'Gerar vídeo (sem voz)'}</button>
      <button className="primary-button" disabled={disabled} onClick={() => void presentWithVoice()}>Apresentar com voz</button>
      <button className="primary-button" disabled={disabled} onClick={() => void openMeeting()}>Apresentar em reunião</button>
      {playing && <><button className="secondary-button" onClick={() => void togglePause()}>{paused ? 'Continuar' : 'Pausar'}</button><button className="ghost-button" onClick={() => void stopVoice()}>Parar</button></>}
      {busy && <button className="ghost-button" onClick={() => { cancel.current.cancelled = true }}>Cancelar</button>}</p>
    <canvas ref={canvas} width={1280} height={720} style={{ display: playing ? 'block' : 'none', width: '100%', maxWidth: 960, marginTop: 12, borderRadius: 8, background: '#12315f' }} />
    <p style={{ margin: '10px 0 0', fontSize: 13, color: 'var(--muted, #5b6b86)' }}>Reunião online (Teams, Meet, Zoom): clique em "Apresentar em reunião", compartilhe <strong>esta aba do Chrome</strong> e marque <strong>"Compartilhar áudio da aba"</strong> para os participantes ouvirem a voz. Avance com as setas ou ligue a voz do Claude.</p>
    {message && <p role="status" style={{ margin: '10px 0 0' }}>{message}</p>}
    {mailLink && <p style={{ margin: '6px 0 0' }}><a href={mailLink} target="_blank" rel="noreferrer">Abrir o e-mail com assunto e texto prontos</a></p>}
    {stage && <PresentStage sb={stage} deck={stageDeck} onClose={() => { setStage(null); setStageDeck(null) }} />}
  </div>
}

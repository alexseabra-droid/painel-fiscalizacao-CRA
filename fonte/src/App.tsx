import { setExportBlocked } from './lib/saveFile'
import { AccessState, canDownload, canExport, canView, initialAccess, landingTab, resolveAccess, tabAllowed as tabAllowedBy } from './lib/acesso'
import { DEMO_HIDDEN, demoBase, isDemo, setDemo } from './lib/demo'
import { AccessPanel } from './components/AccessPanel'
import { AccessDenied } from './components/AccessDenied'
import { clearBases, loadBases, loadParsedCache, saveBases, saveParsedCache } from './lib/savedBases'
const NOT_SAVED = 'Este navegador não deixou guardar as planilhas (modo anônimo ou sem espaço): ao fechar a página será preciso carregá-las de novo.'
import { saveFile } from './lib/saveFile'
import { ChangeEvent, DragEvent, useEffect, useMemo, useRef, useState } from 'react'
import { MobilePublishPanel } from './components/MobilePublishPanel'
import { MobileSummary } from './components/MobileSummary'
import { OutrasInformacoes } from './components/OutrasInformacoes'
import { MelhoriasPanel } from './components/MelhoriasPanel'
import { DiarioTab } from './components/DiarioTab'
import { FiscalSectorGoals } from './components/FiscalSectorGoals'
import { TempoFechamento } from './components/TempoFechamento'
import { MotiveDashboard } from './components/MotiveDashboard'
import { ManagerOverview } from './components/ManagerOverview'
import { OverviewHighlights, ProcessosPanorama } from './components/OverviewHighlights'
import { RegularizadosPrazo, useRegularizados } from './components/RegularizadosPrazo'
import { SummaryStrip } from './components/SummaryStrip'
import { DownloadPanel } from './components/DownloadPanel'
import { Icon } from './components/Icon'
import { MetricGrid } from './components/MetricGrid'
import { MonthlyDashboard } from './components/MonthlyDashboard'
import { OperationalView } from './components/OperationalView'
import { PhaseDashboard } from './components/PhaseDashboard'
import { SaveStatus } from './components/SaveStatus'
import { SharePanel } from './components/SharePanel'
import { META_RULES } from './lib/config'
import { RegionalPanel } from './components/RegionalPanel'
import { BasesTab } from './components/BasesTab'
import { computeMeta, oficioPendentes } from './lib/meta'
import { SectorGoalsTab } from './components/SectorGoalsTab'
import { InadTab } from './components/InadTab'
import { RegistroPJTab } from './components/RegistroPJTab'
import { Sidebar, TABS, TabId } from './components/Sidebar'
import { VideoPanel } from './components/VideoPanel'
import { MultasPagas } from './components/MultasPagas'
import { Criterios, ChecksBanner } from './components/Criterios'
import { StatusDashboard } from './components/StatusDashboard'
import { StatusSummary } from './components/StatusSummary'
import { UploadSection } from './components/UploadSection'
import { isNarrow, wantsDiary, wantsSummary } from './lib/route'
import { buildSummaryNow, publishSummary } from './lib/summary'
import { computeStatusDashboardRows, computeStatusMetrics } from './lib/dashboards'
import { ALL_YEARS, isDueSoon, ProcessFilters, ProcessView } from './lib/filters'
import { emptyParsed, loadFiles, ParsedState } from './lib/loadFiles'
import { goalsYears } from './lib/goalsReport'
import { rowsOfYear } from './lib/yearFilter'
import { buildDataset, isSheetFile, ProcessingResult } from './lib/processData'
import { buildReports, GeneratedFile } from './lib/reportBuilder'
import './styles.css'

function App() {
  const [showSummary, setShowSummary] = useState(() => typeof window !== 'undefined' && wantsSummary(window.location.hash, isNarrow()))
  const [diaryPage, setDiaryPage] = useState(() => typeof window !== 'undefined' && wantsDiary(window.location.hash))
  useEffect(() => { const onHash = () => { setShowSummary(wantsSummary(window.location.hash, isNarrow())); setDiaryPage(wantsDiary(window.location.hash)) }; window.addEventListener('hashchange', onHash); return () => window.removeEventListener('hashchange', onHash) }, [])
  const inputRef = useRef<HTMLInputElement>(null)
  const [files, setFiles] = useState<File[]>([])
  const [parsed, setParsed] = useState<ParsedState>(emptyParsed)
  const [parseErrors, setParseErrors] = useState<string[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [fullResult, setFullResult] = useState<ProcessingResult | null>(null)
  const [yearFilter, setYearFilter] = useState(ALL_YEARS)
  const [tab, setTabRaw] = useState<TabId>('geral')
  const [cobSub, setCobSub] = useState<'enc' | 'pagas' | 'lista'>('enc')
  /** "Multas pagas" agora é subseção de Cobrança: quem pede a aba antiga abre a subseção certa. */
  const setTab = (t: TabId) => { if (t === 'pagas') { setCobSub('pagas'); setTabRaw('cobranca') } else { if (t === 'cobranca') setCobSub('enc'); setTabRaw(t) } }
  // Lista de autorizados (acesso.ts): o criador cadastra quem usa o painel; completo baixa relatórios, consulta só vê.
  // Cada pessoa usa as próprias planilhas, no próprio navegador.
  const accessPromise = useMemo(() => resolveAccess(), [])
  const [accessReal, setAccess] = useState<AccessState>(initialAccess)
  useEffect(() => { void accessPromise.then(setAccess) }, [accessPromise])
  // Link da demonstração (#demo): qualquer pessoa vê só os dados FICTÍCIOS, sem convite e sem recursos do dono (pedido de 13/12/2026).
  const [demoLink] = useState(() => typeof window !== 'undefined' && window.location.hash === '#demo')
  const demoGuest = demoLink && accessReal.status !== 'owner' && accessReal.status !== 'local'
  const access: AccessState = demoGuest ? { status: 'granted', level: 'completo' } : accessReal
  const allowReports = canDownload(access)
  setExportBlocked(!canExport(access) && access.status !== 'loading')
  const isAdmin = access.status === 'owner' || access.status === 'local'
  // Modo demonstração (só o dono; pedido de 11/12/2026): base fictícia, sem as abas que leem relatórios reais guardados.
  const [demo, setDemoState] = useState(false)
  const tabAllowed = (a: AccessState, t: string) => (demo && t === 'diario') || (tabAllowedBy(a, t) && !(demo && DEMO_HIDDEN.includes(t)))
  async function startDemo() {
    if (!isAdmin && !demoGuest) return
    setDemo(true); setDemoState(true)
    const d = demoBase(new Date()), source = { rows: d.rows, extras: d.extras, previews: [] }
    setFiles([]); setParsed(source); setParseErrors([]); setRestoredNote('')
    await runProcess(source, [], false)
    setReceiptsKey((k) => k + 1); setRegistrosKey((k) => k + 1)
    setTab('geral')
  }
  useEffect(() => { if (demoLink && !demo && access.status !== 'loading' && (isAdmin || demoGuest)) void startDemo() }, [demoLink, access.status])
  /** Sair: recarrega a página, que restaura as bases reais guardadas neste navegador. */
  const [linkNote, setLinkNote] = useState('')
  /** Link da demonstração: endereço do GitHub (salvo em Acessos) ou o endereço atual, com #demo no final. */
  async function copyDemoLink() {
    let base = ''
    try { base = await (await import('./lib/acesso')).loadGithubUrl() } catch { /* sem banco */ }
    const link = (base || window.location.href.split('#')[0]).replace(/#.*$/, '') + '#demo'
    try { await navigator.clipboard.writeText(link); setLinkNote('Link copiado: ' + link + (base ? '' : ' (sem endereço do GitHub salvo em Acessos: este link só abre para quem tem acesso a esta página)')) } catch { window.prompt('Copie o link da demonstração:', link) }
  }
  const exitDemo = () => { setDemo(false); window.location.reload() }
  // Nível "Só consulta" sem Visão geral e Metas do setor (pedido de 11/12/2026): aba fora do nível volta para a inicial permitida.
  useEffect(() => { if (access.status !== 'loading' && !tabAllowed(access, tab)) setTab(landingTab(access)) }, [access, tab])
  const [accessOpen, setAccessOpen] = useState(false)
  const [restoring, setRestoring] = useState(false)
  const [buildingReports, setBuildingReports] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [regionalOpen, setRegionalOpen] = useState(false)
  const [basesBusy, setBasesBusy] = useState(false)
  const [basesMessage, setBasesMessage] = useState('')
  const [receiptsKey, setReceiptsKey] = useState(0)
  // Encaminhado para cobrança: traz a lista guardada no banco do painel (só do dono) e atualiza as telas.
  useEffect(() => { if (demoLink) return; void import('./lib/cobranca').then((m) => m.syncCobranca()).then((changed) => { if (changed) setReceiptsKey((k) => k + 1) }) }, [])
  const [registrosKey, setRegistrosKey] = useState(0)
  const [restoredNote, setRestoredNote] = useState('')
  const [generatedFiles, setGeneratedFiles] = useState<GeneratedFile[]>([])
  const [processView, setProcessView] = useState<ProcessView>('Ambos')
  const [autoSummary, setAutoSummary] = useState(() => { try { return typeof window === 'undefined' || window.localStorage.getItem('fiscflux:auto-summary') !== '0' } catch { return true } })
  const [summaryStatus, setSummaryStatus] = useState('')
  const changeAuto = (value: boolean) => { setAutoSummary(value); try { window.localStorage.setItem('fiscflux:auto-summary', value ? '1' : '0') } catch { /* sem armazenamento */ } }
  const [pending, setPending] = useState<{ id: number; patch: Partial<ProcessFilters> } | null>(null)

  // O filtro de ano recalcula os painéis a partir das linhas já carregadas: não é preciso carregar as bases de novo.
  const result = useMemo(() => {
    if (!fullResult) return null
    if (yearFilter === ALL_YEARS) return fullResult
    return buildDataset(rowsOfYear(parsed.rows, yearFilter), parsed.extras, fullResult.generatedAt)
  }, [fullResult, yearFilter, parsed])
  const metaData = useMemo(() => computeMeta(result), [result])
  const yearOptions = useMemo(() => (fullResult ? goalsYears(fullResult).map(String) : []), [fullResult])
  const todayLabel = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' }).format(new Date())
  const hasRows = parsed.rows.length > 0
  const canProcess = hasRows && !processing
  const regAll = useRegularizados(fullResult, parsed.rows, receiptsKey + registrosKey * 1000).all
  const regFlags = useMemo(() => new Map(regAll.map((x) => [x.number, x])), [regAll])
  const oficioNums = useMemo(() => oficioPendentes(fullResult).map((r) => r.number), [fullResult])

  const processStatusMetrics = useMemo(() => computeStatusMetrics(result), [result])
  const statusDashboardRows = useMemo(() => computeStatusDashboardRows(result), [result])
  const iaRow = statusDashboardRows.find((r) => r.tone === 'ai')

  const dueSoonCount = useMemo(() => (result ? result.allProcesses.filter((row) => isDueSoon(row)).length : 0), [result])

  function applyFilter(patch: Partial<ProcessFilters>) {
    setProcessView(patch.view ?? 'Ambos')
    setPending({ id: Date.now(), patch })
    setTab('processos')
    setTimeout(() => document.getElementById('visao-operacional')?.scrollIntoView({ behavior: 'smooth' }), 60)
  }

  async function acceptFiles(fileList: FileList | File[]) {
    const incoming = Array.from(fileList).filter((file) => isSheetFile(file.name))
    if (!incoming.length) {
      setParseErrors(['Selecione planilhas XLSX, XLSM, XLSB, XLS, CSV ou ODS.'])
      return
    }
    const merged = [...files.filter((existing) => !incoming.some((file) => file.name === existing.name)), ...incoming]
    const outcome = await loadFiles(merged)
    setFiles(outcome.files)
    setParsed(outcome.parsed)
    setParseErrors(outcome.errors)
    setFullResult(null)
    setGeneratedFiles([])
    setRestoredNote('')
    if (outcome.files.length) void saveBases(outcome.files).then((ok) => { if (!ok) setParseErrors((e) => [...e, NOT_SAVED]) }); else void clearBases()
  }

  function onInputChange(event: ChangeEvent<HTMLInputElement>) {
    if (event.target.files) void acceptFiles(event.target.files)
    event.target.value = ''
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault(); setIsDragging(false)
    if (event.dataTransfer.files) void acceptFiles(event.dataTransfer.files)
  }

  /** Processa as bases e gera os relatórios. `publish` = publicar o resumo do celular (só quando o operador pede o processamento). */
  async function runProcess(source: ParsedState, sourceFiles: File[], publish: boolean, keepTab = false) {
    setProcessing(true)
    setParseErrors([])
    try {
      await new Promise((resolve) => setTimeout(resolve, 30)) // deixa o indicador "processando…" aparecer antes do cálculo
      const next = buildDataset(source.rows, source.extras, new Date())
      const acc = await accessPromise, allowed = acc.status === 'owner'
      setPending(null)
      setGeneratedFiles([])
      setFullResult(next)
      setYearFilter(ALL_YEARS)
      if (!keepTab) setTab(landingTab(acc))
      setProcessing(false)
      // Os painéis aparecem logo; os arquivos (Excel/PDF/ZIP) são montados em seguida, sem travar a tela.
      setBuildingReports(true)
      await new Promise((resolve) => setTimeout(resolve, 30))
      const reports = await buildReports(next).finally(() => setBuildingReports(false))
      if (publish && autoSummary && allowed) {
        setSummaryStatus('Publicando o resumo para o celular…')
        void buildSummaryNow(next, sourceFiles.map((file) => file.name), source.rows, source.extras).then(publishSummary).then((problem) => setSummaryStatus(problem ?? 'Resumo publicado automaticamente: o celular atualiza sozinho.'))
      }
      setGeneratedFiles(reports)
    } catch (error) {
      setParseErrors([error instanceof Error ? error.message : 'Não foi possível processar as bases.'])
    } finally { setProcessing(false) }
  }

  async function processBases() {
    if (!canProcess) return
    await runProcess(parsed, files, true)
  }

  // Ao abrir ou atualizar a página, restaura as bases salvas, mostra os resultados e (só para o dono) atualiza o resumo do celular.
  useEffect(() => {
    let cancelled = false
    if (demoLink) return
    void (async () => {
      const saved = await loadBases()
      if (cancelled || !saved.files.length) return
      setRestoring(true)
      try {
        const cached = await loadParsedCache<ParsedState>(saved.files)
        const outcome = cached || await loadFiles(saved.files)
        if (!cached && outcome.files.length) void saveParsedCache(saved.files, outcome)
        if (cancelled || !outcome.files.length) return
        setFiles(outcome.files); setParsed(outcome.parsed); setParseErrors(outcome.errors)
        await runProcess(outcome.parsed, outcome.files, true) // ao abrir, o dono também atualiza o resumo do celular (pedido de 13/12/2026: estava parado no último processamento manual)
        setRestoredNote(`Bases restauradas deste navegador (${outcome.files.map((f) => f.name).join(', ')}), salvas em ${new Date(saved.savedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}.`)
      } finally { if (!cancelled) setRestoring(false) }
    })()
    return () => { cancelled = true }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** Aba Bases: troca o conjunto de planilhas e processa de novo, sem sair da aba. */
  async function updateBases(nextFiles: File[], note0: string) {
    let note = note0
    setBasesBusy(true); setBasesMessage(`${note} Processando…`)
    try {
      const outcome = await loadFiles(nextFiles)
      setFiles(outcome.files); setParsed(outcome.parsed); setParseErrors(outcome.errors); setRestoredNote('')
      const stored = outcome.files.length ? await saveBases(outcome.files) : (await clearBases(), true)
      if (outcome.files.length) void saveParsedCache(outcome.files, outcome)
      if (!stored) note = `${note} ${NOT_SAVED}`
      if (outcome.parsed.rows.length) { await runProcess(outcome.parsed, outcome.files, true, true); setBasesMessage(`${note} Painéis atualizados.${outcome.errors.length ? ' Veja o aviso no topo.' : ''}`) }
      else { setFullResult(null); setGeneratedFiles([]); setBasesMessage(`${note} Falta a planilha de andamentos.`) }
    } finally { setBasesBusy(false) }
  }
  function addBases(incoming: File[]) {
    const valid = incoming.filter((file) => isSheetFile(file.name))
    if (!valid.length) { setBasesMessage('Selecione planilhas XLSX, XLSM, XLSB, XLS, CSV ou ODS.'); return }
    const replaced = valid.filter((file) => files.some((f) => f.name === file.name)).length
    void updateBases([...files.filter((f) => !valid.some((file) => file.name === f.name)), ...valid], `${valid.length} planilha${valid.length > 1 ? 's' : ''} incluída${valid.length > 1 ? 's' : ''}${replaced ? ` (${replaced} substituída${replaced > 1 ? 's' : ''})` : ''}.`)
  }
  function removeBase(name: string) { void updateBases(files.filter((f) => f.name !== name), `${name} removida.`) }

  function reset() {
    if (isDemo()) { exitDemo(); return }
    setPending(null); setFiles([]); setParsed(emptyParsed); setParseErrors([]); setFullResult(null); setGeneratedFiles([]); setRestoredNote('')
    void clearBases()
  }

  function download(file: GeneratedFile) {
    void saveFile(file.name, file.blob)
  }

  if (access.status === 'loading') return <div className="access-gate"><div><span className="spinner dark" /><p>Verificando o acesso…</p></div></div>
  if (!canView(access)) return <AccessDenied state={access} onGranted={setAccess} />
  if (diaryPage) return <div className="ms"><div className="ms-wrap">
    <div className="ms-head"><div><h1>Painel da Fiscalização CRA • Diário de bordo</h1></div></div>
    {isAdmin ? <DiarioTab standalone /> : <div className="ms-msg" role="status">O Diário de bordo é só para o dono do painel.</div>}
    <p style={{ textAlign: 'center', marginTop: 22 }}><button className="ms-btn" onClick={() => { window.location.hash = 'resumo' }}>Voltar ao resumo</button></p></div></div>
  if (showSummary) return <MobileSummary owner={isAdmin} onOpenFull={() => { window.location.hash = 'completo' }} />

  return <div className="app-shell">
    <Sidebar hasRows={hasRows} hasResult={Boolean(result)} tab={tab} onTab={(next) => { setTab(next); window.scrollTo({ top: 0 }) }} allowReports={allowReports} tabAllowed={(t) => tabAllowed(access, t)} onRegional={canDownload(access) ? () => setRegionalOpen(true) : undefined} />

    <main className="main-content">
      <header className="topbar"><div><p className="eyebrow">{result ? 'PAINEL DA FISCALIZAÇÃO / ' + (TABS.find((t) => t.id === tab)?.hint || '').toUpperCase() : 'CENTRAL OPERACIONAL'}</p><h1>{result ? TABS.find((t) => t.id === tab)?.label : 'Do upload ao relatório.'}</h1></div><div className="topbar-side"><button type="button" className="share-button" onClick={() => setSharing(true)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 12h8M14 6l6 6-6 6M4 5v14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>Compartilhar</button>{access.status === 'owner' && <button type="button" className="share-button" onClick={() => setAccessOpen(true)} title="Quem pode usar o painel">Acessos</button>}{isAdmin && (demo ? <button type="button" className="share-button" onClick={exitDemo} title="Volta para as suas bases">Sair da demonstração</button> : <button type="button" className="share-button" onClick={() => void startDemo()} title="Mostrar as telas com dados fictícios, sem carregar bases">Demonstração</button>)}{access.status === 'granted' && access.level === 'consulta' && <span className="access-badge" title="Você pode ver os painéis, sem baixar relatórios">Só consulta</span>}<div className="today"><span>DATA-BASE</span><strong>{todayLabel}</strong></div></div></header>
      {demo && <div role="status" style={{ margin: '0 0 14px', padding: '10px 14px', borderRadius: 10, background: '#fff4d6', border: '1px solid #e2b93b', fontSize: 14 }}><strong>MODO DEMONSTRAÇÃO — dados fictícios.</strong> Fiscais, empresas, CNPJ e números são inventados; recebimentos, registros de PJ e cobrança também são fictícios; nada é gravado. O Diário de bordo também é de exemplo. {isAdmin && <><button type="button" className="ghost-button" onClick={() => void copyDemoLink()} title="Copia o link para enviar a quem você quiser: abre só os dados fictícios">Copiar link da demonstração</button> <button type="button" className="ghost-button" onClick={exitDemo}>Sair da demonstração</button></>}{linkNote && <div style={{ marginTop: 6, fontSize: 13 }}>{linkNote}</div>}</div>}
      {sharing && <SharePanel onClose={() => setSharing(false)} />}
      {accessOpen && <AccessPanel onClose={() => setAccessOpen(false)} />}
      {regionalOpen && canDownload(access) && <RegionalPanel onClose={() => setRegionalOpen(false)} />}

      {!result && <section className="hero-strip"><div><p className="eyebrow light">PAINEL DA FISCALIZAÇÃO / PROCESSAMENTO AUTOMÁTICO</p><h2>Carregue as bases. O cruzamento fica por conta do sistema.</h2><p>Identifique as etapas de cada processo e entregue relatórios prontos para baixar.</p></div></section>}
      {result && <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center', margin: '0 0 10px', fontSize: 13 }}>Ano dos processos: <select value={yearFilter} onChange={(event) => setYearFilter(event.target.value)}><option value={ALL_YEARS}>{ALL_YEARS}</option>{yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}</select></label>}
      {result && <SummaryStrip active={processStatusMetrics.active} finalized={processStatusMetrics.finalized} dueSoon={dueSoonCount} activeWithoutAI={iaRow?.total ? statusDashboardRows.find((r) => r.tone === 'without-ai')?.active : undefined} ai={iaRow?.total ? iaRow : undefined} onPick={applyFilter} />}

      {parseErrors.length > 0 && <div className="alert error"><span className="alert-icon">!</span><div><strong>Há algo para revisar</strong>{parseErrors.map((message) => <p key={message}>{message}</p>)}</div></div>}

      <SaveStatus />
      {restoring && <div role="status" style={{ margin: '0 0 14px', padding: '10px 14px', borderRadius: 10, background: '#eef3f8', fontSize: 13 }}>Restaurando as bases salvas neste navegador…</div>}
      {!result && <UploadSection files={files} parsed={parsed} isDragging={isDragging} setIsDragging={setIsDragging} onDrop={onDrop} onInputChange={onInputChange} inputRef={inputRef} canProcess={canProcess} processing={processing} processBases={processBases} />}

      {result && <section className="results-section">
        {tab !== 'geral' && <div className="results-compact"><span className="results-compact-ok">✓</span><span>{files.map((f) => f.name).join(', ') || 'Bases carregadas'} · <strong>{result.sourceRows.toLocaleString('pt-BR')}</strong> registros</span>{buildingReports && <span className="results-compact-busy"><span className="spinner dark" /> gerando arquivos…</span>}{tabAllowed(access, 'bases') && <button className="ghost-button" onClick={() => setTab('bases')}>Bases</button>}{tabAllowed(access, 'geral') && <button className="ghost-button" onClick={() => setTab('geral')}>Resumo do processamento</button>}</div>}
        {tabAllowed(access, 'geral') && <div className="results-card" hidden={tab !== 'geral'}>
          <div className="results-top"><div><p className="eyebrow">PROCESSAMENTO CONCLUÍDO</p><h3>{buildingReports ? 'Painéis prontos. Gerando os arquivos…' : allowReports ? 'Relatórios prontos para baixar.' : 'Processamento concluído.'}</h3></div>
            <button className="ghost-button" onClick={reset}><Icon name="refresh" /> Novo processamento</button></div>
          <div className="results-chips"><span className="chip"><strong>{result.sourceRows.toLocaleString('pt-BR')}</strong> registros cruzados</span><span className="chip"><strong>{result.reports.length}</strong> relatórios individuais</span></div>
          <div className="results-bases"><span>Bases em uso</span>{tabAllowed(access, 'bases') && <button type="button" className="ghost-button" onClick={() => setTab('bases')}>Gerenciar bases</button>}{files.length ? files.map((f) => <span className="base-file" key={f.name}>{f.name} <small>{(f.size / 1048576).toFixed(1)} MB</small></span>) : <span className="base-file">—</span>}</div>
          {restoredNote && <p className="results-note">{restoredNote} As planilhas ficam guardadas só neste navegador; “Novo processamento” apaga o que foi salvo.</p>}
          {allowReports && <div className="results-actions">
            {generatedFiles.find((f) => f.kind === 'consolidated') && <button className="primary-button" onClick={() => download(generatedFiles.find((f) => f.kind === 'consolidated')!)}>Baixar consolidado (Excel)</button>}
            {generatedFiles.find((f) => f.kind === 'zip') && <button className="secondary-button" onClick={() => download(generatedFiles.find((f) => f.kind === 'zip')!)}>Baixar pacote completo (ZIP)</button>}
            {buildingReports && <span className="results-building"><span className="spinner dark" /> Montando Excel, PDF e ZIP…</span>}
            <button className="ghost-button" onClick={() => setTab('relatorios')}>Ver todos os relatórios</button></div>}</div>}
        <ChecksBanner result={result} />
        {tabAllowed(access, 'bases') && <div className="tab-panel" hidden={tab !== 'bases'}>
          <BasesTab files={files} rows={parsed.rows} previews={parsed.previews} iaSubjectCount={(fullResult || result).iaSubjectNumbers?.length ?? null} busy={basesBusy || processing} message={basesMessage} onAdd={addBases} onRemove={removeBase} onReset={reset} reloadKey={receiptsKey} onReceiptsChange={() => setReceiptsKey((k) => k + 1)} registrosKey={registrosKey} onRegistrosChange={() => setRegistrosKey((k) => k + 1)} />
        </div>}
        {tabAllowed(access, 'criterios') && <div className="tab-panel" hidden={tab !== 'criterios'}>
          <Criterios result={result} />
        </div>}
        {tabAllowed(access, 'geral') && <div className="tab-panel" hidden={tab !== 'geral'}>
          <OverviewHighlights result={fullResult || result} rows={parsed.rows} extras={parsed.extras} reloadKey={receiptsKey + registrosKey * 1000} canSee={(t) => tabAllowed(access, t)} onTab={(t) => { setTab(t); window.scrollTo({ top: 0 }) }} onPlace={(place) => { applyFilter({ place }); window.scrollTo({ top: 0 }) }} />
          {/* Carteira por fiscal saiu da Visão geral do CRA-BA (pedido de 11/12/2026); outros regionais (sem metas) mantêm */}
          {!META_RULES && <ManagerOverview result={result} onPick={applyFilter} />}
        </div>}
        {META_RULES && <div className="tab-panel" hidden={tab !== 'fiscais'}>
          <ManagerOverview result={result} onPick={applyFilter} mode="meta" />
          <TempoFechamento result={fullResult || result} />
          <FiscalSectorGoals rows={parsed.rows} extras={parsed.extras} result={fullResult || result} onOpenProcesses={(numbers, label) => applyFilter({ numbers, listLabel: label })} />
        </div>}
        <div className="tab-panel" hidden={tab !== 'mensal'}>
          <MonthlyDashboard result={result} />
        </div>
        <div className="tab-panel" hidden={tab !== 'motivos'}>
          <MotiveDashboard result={result} onPick={applyFilter} />
          <PhaseDashboard activeReports={result.reports} onPick={applyFilter} />
        </div>
        {tabAllowed(access, 'panorama') && <div className="tab-panel" hidden={tab !== 'panorama'}>
          <ProcessosPanorama result={fullResult || result} rows={parsed.rows} extras={parsed.extras} canSeeOutras={tabAllowed(access, 'outras')} onOpenProcesses={(numbers, label) => applyFilter({ numbers, listLabel: label })} onTab={(t) => { setTab(t); window.scrollTo({ top: 0 }) }} onPlace={(place) => { applyFilter({ place }); window.scrollTo({ top: 0 }) }} />
          <RegularizadosPrazo result={fullResult || result} rows={parsed.rows} reloadKey={receiptsKey + registrosKey * 1000} allowExport={allowReports} onOpenProcesses={(numbers, label) => applyFilter({ numbers, listLabel: label })} />
        </div>}
        <div className="tab-panel" hidden={tab !== 'processos'}>
          <OperationalView key={result.generatedAt.getTime()} result={result} processView={processView} pending={pending} flags={regFlags} />
        </div>
        {tabAllowed(access, 'setor') && <div className="tab-panel" hidden={tab !== 'setor'}>
          <SectorGoalsTab rows={parsed.rows} extras={parsed.extras} result={fullResult || result} allowExport={allowReports} onOpenProcesses={(numbers, label) => applyFilter({ numbers, listLabel: label })} />
        </div>}
        {tabAllowed(access, 'cobranca') && <div className="tab-panel" hidden={tab !== 'cobranca'}>
          <div role="tablist" aria-label="Subseções de Cobrança" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '0 0 14px' }}>
            {([['enc', 'Multas encaminhadas para cobrança'], ['pagas', 'Multas pagas'], ['lista', 'Lista para o Financeiro']] as const).map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={cobSub === id} className={cobSub === id ? 'primary-button' : 'secondary-button'} onClick={() => setCobSub(id)}>{label}</button>)}
          </div>
          <MultasPagas oficioNumbers={oficioNums} part={cobSub === 'enc' ? 'cobranca' : cobSub === 'lista' ? 'lista' : 'pagas'} rows={parsed.rows} extras={parsed.extras} allowExport={allowReports} reloadKey={receiptsKey} onReceiptsChange={() => setReceiptsKey((k) => k + 1)} />
        </div>}
        {tabAllowed(access, 'inad') && <div className="tab-panel" hidden={tab !== 'inad'}>
          <InadTab reloadKey={receiptsKey} onReceiptsChange={() => setReceiptsKey((k) => k + 1)} rows={parsed.rows} extras={parsed.extras} allowExport={allowReports} onOpenProcess={(n) => applyFilter({ search: n })} knownProcesses={new Set((fullResult || result).allProcesses.map((r) => r.processNumber))} />
        </div>}
        {tabAllowed(access, 'diario') && <div className="tab-panel" hidden={tab !== 'diario'}>
          <DiarioTab />
        </div>}
        {tabAllowed(access, 'outras') && <div className="tab-panel" hidden={tab !== 'outras'}>
          {isAdmin && !demo && <MelhoriasPanel />}
          <OutrasInformacoes rows={parsed.rows} asOf={(fullResult || result).generatedAt || new Date()} onOpenProcess={(n) => applyFilter({ search: n })} onFilter={(place) => applyFilter({ place })} />
        </div>}
        {tabAllowed(access, 'registro') && <div className="tab-panel" hidden={tab !== 'registro'}>
          <RegistroPJTab rows={parsed.rows} extras={parsed.extras} allowExport={allowReports} asOf={(fullResult || result).generatedAt || new Date()} reloadKey={registrosKey} onChange={() => setRegistrosKey((k) => k + 1)} onOpenProcess={(n) => applyFilter({ search: n })} knownProcesses={new Set((fullResult || result).allProcesses.map((r) => r.processNumber))} />
        </div>}
        {allowReports && <div className="tab-panel" hidden={tab !== 'relatorios'}>
          {buildingReports && <p className="results-building" role="status"><span className="spinner dark" /> Montando os relatórios em Excel, PDF e ZIP…</p>}
          <VideoPanel result={fullResult || result} rows={parsed.rows} extras={parsed.extras} reloadKey={receiptsKey + registrosKey * 1000} />
          <DownloadPanel generatedFiles={generatedFiles} download={download} />
          {isAdmin && !demo && <MobilePublishPanel rows={parsed.rows} extras={parsed.extras} auto={autoSummary} onAutoChange={changeAuto} status={summaryStatus} result={fullResult || result} files={files.map((file) => file.name)} />}
        </div>}
      </section>}
    </main>
  </div>
}

export default App

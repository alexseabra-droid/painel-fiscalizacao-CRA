import { useEffect, useMemo, useState } from 'react'
import { REGIONAL } from '../lib/config'
import { AccessLevel, AccessList, CRAS, GithubSync, loadGithubSync, normalizeRepo, pushStaticList, saveGithubSync, effectiveLevel, formatCpf, loadAdmin, loadGithubUrl, myId, namesOf, newCode, normalizeCode, normalizeSiteUrl, Person, personErrors, Profile, publicFrom, Registry, saveAdmin, saveGithubUrl, searchPeople, STATIC_LIST_FILE, staticListJson } from '../lib/acesso'
import { saveFile } from '../lib/saveFile'
import { accessLink, copyRich, shareLink } from '../lib/share'

const LEVEL_LABEL: Record<AccessLevel, string> = { completo: 'Completo (inclui baixar)', consulta: 'Só consulta', regional: 'Regional (vê tudo, sem baixar)' }
type Form = { nome: string; cpf: string; email: string; cra: string; nivel: AccessLevel; conta?: string }
const EMPTY: Form = { nome: '', cpf: '', email: '', cra: '', nivel: 'consulta' }

/** Link pessoal: no GitHub (se o endereço estiver preenchido) ou na página do Claude. */
const linkOf = (p: Person, site = '') => (site ? `${site}${p.codigo ? `#codigo=${normalizeCode(p.codigo)}` : ''}` : p.codigo ? accessLink(p.codigo) : shareLink('completo'))
const levelText = (p: Person) => ({ completo: 'acesso completo', regional: 'acesso ao regional, sem baixar arquivos', consulta: 'só consulta' }[effectiveLevel(p)])
/** Mensagem com o link sozinho na linha (WhatsApp e e-mail transformam em link clicável). */
function inviteMessage(p: Person, site = ''): string {
  return `Olá, ${p.nome}. Seu acesso ao Painel da Fiscalização CRA foi liberado (${levelText(p)}).\n\n` +
    `Seu link pessoal (já entra direto):\n${linkOf(p, site)}\n\n` +
    (p.codigo ? `Se aparecer "Acesso não autorizado", digite o código: ${p.codigo}\n\n` : '') +
    `O link e o código são pessoais: não repasse a outras pessoas.`
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
function inviteHtml(p: Person, site = ''): string {
  const link = esc(linkOf(p, site))
  return `<p>Olá, ${esc(p.nome)}. Seu acesso ao Painel da Fiscalização CRA foi liberado (${levelText(p)}).</p>` +
    `<p>Seu link pessoal (já entra direto):<br><a href="${link}">${link}</a></p>` +
    (p.codigo ? `<p>Se aparecer "Acesso não autorizado", digite o código: <b>${esc(p.codigo)}</b></p>` : '') +
    `<p>O link e o código são pessoais: não repasse a outras pessoas.</p>`
}
const mailtoOf = (p: Person, site = '') => `mailto:${encodeURIComponent(p.email)}?subject=${encodeURIComponent('Acesso ao Painel da Fiscalização CRA')}&body=${encodeURIComponent(inviteMessage(p, site))}`
const whatsOf = (p: Person, site = '') => `https://wa.me/?text=${encodeURIComponent(inviteMessage(p, site))}`

/** Painel "Acessos" (só o dono): cadastro de quem pode usar o painel (nome, CPF, e-mail, CRA e nível). */
export function AccessPanel({ onClose }: { onClose: () => void }) {
  const [registry, setRegistry] = useState<Registry | null>(null)
  const [legacy, setLegacy] = useState<AccessList>({})
  const [blocked, setBlocked] = useState(false)
  const [names, setNames] = useState<Record<string, Profile>>({})
  const [me, setMe] = useState<string | null>(null)
  const [form, setForm] = useState<Form>(EMPTY)
  const [editing, setEditing] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const [accountQ, setAccountQ] = useState('')
  const [hits, setHits] = useState<Profile[]>([])
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [shown, setShown] = useState<string | null>(null)
  const [filter, setFilter] = useState('')
  const [site, setSite] = useState('')
  const [siteInput, setSiteInput] = useState('')
  useEffect(() => { void loadGithubUrl().then((u) => { setSite(u); setSiteInput(u) }) }, [])
  const [gh, setGh] = useState<GithubSync>({ repo: '', token: '' })
  const [ghEdit, setGhEdit] = useState<GithubSync>({ repo: '', token: '' })
  useEffect(() => { void loadGithubSync().then((g) => { setGh(g); setGhEdit({ repo: g.repo, token: '' }) }) }, [])
  /** Depois de gravar o cadastro, atualiza o acesso.json no GitHub (se o token estiver configurado). */
  async function autoSync(reg: Registry, leg: AccessList, blk: boolean): Promise<string> {
    if (!gh.repo || !gh.token) return ''
    const r = await pushStaticList(await publicFrom(reg, leg, blk), gh)
    return ` ${r.message}`
  }
  async function saveGh() {
    const next = { repo: ghEdit.repo, token: ghEdit.token.trim() || gh.token }
    try { await saveGithubSync(next); setGh({ repo: normalizeRepo(next.repo), token: next.token }); setGhEdit({ repo: normalizeRepo(next.repo), token: '' }); setNote('Sincronização salva. Use "Sincronizar agora" para testar.') } catch { setNote('Não foi possível salvar.') }
  }
  async function syncNow() { if (!registry) return; setNote('Sincronizando…'); try { await saveAdmin(registry, legacy, blocked) } catch { /* segue para o GitHub */ } setNote((await autoSync(registry, legacy, blocked)).trim() || 'Configure o repositório e o token.') }
  async function saveSite() {
    const url = normalizeSiteUrl(siteInput)
    if (siteInput.trim() && !url) { setNote('Endereço inválido: use o endereço completo começando com https://'); return }
    try { await saveGithubUrl(url); setSite(url); setSiteInput(url); setNote(url ? 'Endereço do GitHub salvo: os convites passam a usar esse endereço.' : 'Endereço do GitHub apagado: os convites voltam a usar a página do Claude.') } catch { setNote('Não foi possível salvar o endereço.') }
  }
  async function downloadList() {
    if (!registry) return
    const json = staticListJson(await publicFrom(registry, {}, blocked))
    const r = await saveFile(STATIC_LIST_FILE, new Blob([json], { type: 'application/json' }))
    setNote(r.ok ? `${STATIC_LIST_FILE} baixado: envie ao GitHub, na mesma pasta do index.html (substitui o anterior).` : r.message)
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    let alive = true
    const timer = setTimeout(() => { if (alive) setNote('O cadastro demorou a responder. Feche e abra de novo.') }, 10000)
    void myId().then((id) => alive && setMe(id))
    loadAdmin().then((r) => { if (!alive) return; clearTimeout(timer); setRegistry(r.registry); setLegacy(r.legacy); setBlocked(r.blocked); setNote('') })
      .catch(() => { if (!alive) return; clearTimeout(timer); setRegistry({}); setNote('Não foi possível ler o cadastro (entre na sua conta Claude).') })
    return () => { alive = false; clearTimeout(timer) }
  }, [])

  // Nomes das contas Claude vinculadas: resolvidos na hora, nunca guardados.
  const accountIds = useMemo(() => [...new Set([...Object.values(registry || {}).map((p) => p.conta).filter((x): x is string => Boolean(x)), ...Object.keys(legacy)])], [registry, legacy])
  useEffect(() => { void namesOf(accountIds).then(setNames) }, [accountIds])

  useEffect(() => {
    if (!formOpen) return
    let alive = true
    const t = setTimeout(() => { void searchPeople(accountQ.trim()).then((h) => { if (alive) setHits(h.filter((x) => x.id !== me)) }) }, 250)
    return () => { alive = false; clearTimeout(t) }
  }, [accountQ, formOpen, me])

  async function commit(nextReg: Registry, nextLegacy: AccessList, msg: string): Promise<boolean> {
    if (saving) return false
    setSaving(true)
    try { await saveAdmin(nextReg, nextLegacy, blocked); setRegistry(nextReg); setLegacy(nextLegacy); setNote(msg); void autoSync(nextReg, nextLegacy, blocked).then((s) => { if (s) setNote(msg + s) }); return true } catch { setNote('Não foi possível salvar. Só o criador da página pode alterar o cadastro.'); return false } finally { setSaving(false) }
  }

  async function toggleBlock() {
    if (!registry || saving) return
    const next = !blocked
    if (next && !window.confirm('Bloquear o acesso de TODOS agora? Ninguém além de você entra (nem com conta nem com código) até você liberar. O cadastro e os códigos são mantidos.')) return
    setSaving(true)
    try {
      await saveAdmin(registry, legacy, next); setBlocked(next)
      const sync = await autoSync(registry, legacy, next)
      setNote(next ? `Acesso bloqueado para todos. Na versão do GitHub, baixe o novo ${STATIC_LIST_FILE} e envie ao GitHub para bloquear lá também.` : `Acesso liberado de novo para os cadastrados. No GitHub, envie o novo ${STATIC_LIST_FILE}.`)
      if (sync) setNote((n) => `${n}${sync}`)
    } catch { setNote('Não foi possível salvar. Só o criador da página pode alterar o acesso.') } finally { setSaving(false) }
  }

  function openForm(key: string | null, preset?: Partial<Form>) {
    const p = key && registry ? registry[key] : undefined
    setForm(p ? { nome: p.nome, cpf: formatCpf(p.cpf), email: p.email, cra: p.cra, nivel: p.nivel, conta: p.conta } : { ...EMPTY, ...preset })
    setEditing(key); setErrors([]); setAccountQ(''); setFormOpen(true)
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!registry) return
    const errs = personErrors(form, registry, editing ?? undefined)
    if (errs.length) { setErrors(errs); return }
    const old = editing ? registry[editing] : undefined
    const key = editing || `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
    const person: Person = { nome: form.nome.trim(), cpf: formatCpf(form.cpf), email: form.email.trim().toLowerCase(), cra: form.cra, nivel: form.nivel, conta: form.conta, codigo: old?.codigo || newCode(), criadoEm: old?.criadoEm || new Date().toISOString() }
    const nextLegacy = { ...legacy }; if (form.conta) delete nextLegacy[form.conta]
    if (await commit({ ...registry, [key]: person }, nextLegacy, editing ? 'Cadastro atualizado.' : 'Pessoa cadastrada. Envie a ela a mensagem com o link e o código.')) { setFormOpen(false); setShown(key) }
  }

  const accountName = (id?: string) => (id ? names[id]?.name || hits.find((h) => h.id === id)?.name || 'Conta vinculada' : '')
  const linkedElsewhere = (id: string) => Object.entries(registry || {}).some(([k, p]) => k !== editing && p.conta === id)
  const entries = Object.entries(registry || {})
    .filter(([, p]) => !filter.trim() || `${p.nome} ${p.cra} ${p.email} ${p.cpf}`.toLowerCase().includes(filter.trim().toLowerCase()))
    .sort((a, b) => a[1].nome.localeCompare(b[1].nome, 'pt-BR'))

  return <div className="share-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <div className="share-panel access-panel" role="dialog" aria-modal="true" aria-labelledby="access-title">
      <div className="share-head"><h3 id="access-title">Acessos ao painel</h3><button type="button" className="share-close" onClick={onClose} aria-label="Fechar">×</button></div>
      <p className="access-help">Só quem estiver cadastrado aqui usa o painel. <strong>Completo</strong>: tudo, inclusive baixar relatórios e apresentações. <strong>Só consulta</strong>: carrega as bases e vê Visão geral, Metas do setor, Finalizados por mês, Motivos e fases, Processos (exporta a tabela de processos em Excel) e Multas pagas (sem baixar). Cada pessoa usa as próprias planilhas: ninguém vê as bases de outro CRA.</p>

      {!formOpen && <div className="access-toolbar">
        <button type="button" className="primary-button" disabled={!registry} onClick={() => openForm(null)}>+ Cadastrar pessoa</button>
        {Object.keys(registry || {}).length > 5 && <input type="search" className="access-filter" value={filter} placeholder="Procurar no cadastro" onChange={(e) => setFilter(e.target.value)} />}
      </div>}

      {formOpen && <form className="access-form" onSubmit={submit} noValidate>
        <h4 className="access-sub">{editing ? 'Editar cadastro' : 'Nova pessoa'}</h4>
        <label>Nome completo<input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} autoComplete="off" /></label>
        <div className="access-row">
          <label>CPF<input value={form.cpf} inputMode="numeric" placeholder="000.000.000-00" onChange={(e) => setForm({ ...form, cpf: e.target.value })} onBlur={() => setForm((f) => ({ ...f, cpf: formatCpf(f.cpf) }))} /></label>
          <label>CRA<select value={form.cra} onChange={(e) => setForm({ ...form, cra: e.target.value })}><option value="">Escolha…</option>{CRAS.map((c) => <option key={c}>{c}</option>)}</select></label>
        </div>
        <div className="access-row">
          <label>E-mail<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="off" /></label>
          {form.cra && form.cra !== REGIONAL.sigla ? <label>Nível<span style={{ display: 'block', padding: '8px 0', fontSize: 13 }}>Completo (outro CRA: sem limite; usa só as bases do próprio regional)</span></label>
            : <label>Nível<select value={form.nivel} onChange={(e) => setForm({ ...form, nivel: e.target.value as AccessLevel })}>{(Object.keys(LEVEL_LABEL) as AccessLevel[]).filter((l) => l !== 'regional').map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}</select></label>}
        </div>
        <div className="access-account">
          <span>Conta Claude (opcional)</span>
          {form.conta ? <p>{accountName(form.conta)} <button type="button" className="ghost-button" onClick={() => setForm({ ...form, conta: undefined })}>Desvincular</button></p> : <>
            <input type="search" value={accountQ} placeholder="Procure pelo nome para liberar sem código" onChange={(e) => setAccountQ(e.target.value)} />
            {hits.length > 0 && <ul className="access-hits">{hits.filter((h) => !linkedElsewhere(h.id)).slice(0, 6).map((h) => <li key={h.id}><span>{h.name}{h.email ? <small> · {h.email}</small> : null}{h.guest && <small> (convidado)</small>}</span><button type="button" className="ghost-button" onClick={() => { setForm({ ...form, conta: h.id }); setNames((n) => ({ ...n, [h.id]: h })) }}>Vincular</button></li>)}</ul>}
            <small className="access-hint">Se a pessoa não aparecer na busca, tudo bem: ela entra com o código de acesso que o sistema gera.</small>
          </>}
        </div>
        {errors.length > 0 && <div className="access-errors" role="alert">{errors.map((e) => <p key={e}>{e}</p>)}</div>}
        <div className="access-toolbar">
          <button type="submit" className="primary-button" disabled={saving}>{saving ? 'Salvando…' : editing ? 'Salvar' : 'Cadastrar'}</button>
          <button type="button" className="ghost-button" onClick={() => setFormOpen(false)}>Cancelar</button>
        </div>
      </form>}

      <h4 className="access-sub">Cadastrados {registry ? `(${Object.keys(registry).length})` : ''}</h4>
      {!registry ? <p className="access-empty">Carregando…</p> : !entries.length ? <p className="access-empty">{filter ? 'Ninguém encontrado.' : 'Ninguém cadastrado ainda: só você usa o painel.'}</p> :
        <ul className="access-list">{entries.map(([key, p]) => <li key={key} className="access-person">
          <div className="access-person-main">
            <div><strong>{p.nome}</strong> <span className="access-tag">{p.cra}</span> <span className={`access-tag ${effectiveLevel(p)}`}>{{ completo: 'Completo', regional: 'Regional (sem baixar)', consulta: 'Só consulta' }[effectiveLevel(p)]}</span></div>
            <small>CPF {formatCpf(p.cpf)} · {p.email}</small>
            <small>{p.conta ? `Conta Claude: ${accountName(p.conta)}` : 'Entra com código'}{p.codigo ? <> · código <button type="button" className="link-like" onClick={() => setShown(shown === key ? null : key)}>{shown === key ? p.codigo : 'mostrar'}</button></> : null}</small>
          </div>
          <span className="access-actions">
            <button type="button" className="ghost-button" onClick={() => { void copyRich(inviteMessage(p, site), inviteHtml(p, site)).then((ok) => setNote(ok ? `Mensagem para ${p.nome} copiada, com o link clicável: cole no e-mail ou WhatsApp.` : 'Não foi possível copiar.')) }}>Copiar mensagem</button>
            <a className="ghost-button" href={mailtoOf(p, site)} target="_blank" rel="noopener noreferrer">E-mail</a>
            <a className="ghost-button" href={whatsOf(p, site)} target="_blank" rel="noopener noreferrer">WhatsApp</a>
            <button type="button" className="ghost-button" disabled={saving} onClick={() => openForm(key)}>Editar</button>
            <button type="button" className="ghost-button" disabled={saving} title="Gera outro código; o antigo deixa de valer" onClick={() => { if (window.confirm(`Gerar novo código para ${p.nome}? O código antigo deixa de valer.`)) void commit({ ...registry, [key]: { ...p, codigo: newCode() } }, legacy, 'Novo código gerado. Envie a mensagem de novo.').then(() => setShown(key)) }}>Novo código</button>
            <button type="button" className="ghost-button" disabled={saving} onClick={() => { if (!window.confirm(`Remover o acesso de ${p.nome}?`)) return; const next = { ...registry }; delete next[key]; void commit(next, legacy, 'Acesso removido.') }}>Remover</button>
          </span></li>)}</ul>}

      {Object.keys(legacy).length > 0 && <>
        <h4 className="access-sub">Autorizados sem cadastro ({Object.keys(legacy).length})</h4>
        <p className="access-empty">Liberados antes do cadastro. Complete os dados ou remova.</p>
        <ul className="access-list">{Object.entries(legacy).map(([id, level]) => <li key={id}>
          <span>{names[id]?.name || 'Pessoa sem nome visível'} <small>({level === 'completo' ? 'completo' : level === 'regional' ? 'regional, sem baixar' : 'só consulta'})</small></span>
          <span className="access-actions">
            <button type="button" className="ghost-button" onClick={() => openForm(null, { nome: names[id]?.name || '', email: names[id]?.email || '', nivel: level, conta: id })}>Cadastrar</button>
            <button type="button" className="ghost-button" disabled={saving} onClick={() => { const next = { ...legacy }; delete next[id]; void commit(registry || {}, next, 'Acesso removido.') }}>Remover</button>
          </span></li>)}</ul>
      </>}

      <details className="access-github" open={Boolean(site)}>
        <summary>Versão no GitHub (sem depender do compartilhamento do Claude)</summary>
        <ol>
          <li>No GitHub, envie o arquivo do sistema como <code>index.html</code> e o arquivo de acessos abaixo como <code>{STATIC_LIST_FILE}</code>, na mesma pasta.</li>
          <li>Cole aqui o endereço do site (Settings → Pages) e salve: os convites passam a usar esse endereço.</li>
          <li>Cadastre você também, com acesso completo. Para não baixar o <code>{STATIC_LIST_FILE}</code> a cada mudança, configure a atualização automática abaixo.</li>
        </ol>
        <div className="access-toolbar">
          <input type="url" className="access-filter" value={siteInput} placeholder="https://seu-usuario.github.io/painel-fiscalizacao/" onChange={(e) => setSiteInput(e.target.value)} />
          <button type="button" className="ghost-button" onClick={() => void saveSite()}>Salvar endereço</button>
          <button type="button" className="secondary-button" disabled={!registry} onClick={() => void downloadList()}>Baixar {STATIC_LIST_FILE}</button>
        </div>
        <h4 className="access-sub">Atualizar o {STATIC_LIST_FILE} no GitHub automaticamente</h4>
        <p style={{ fontSize: 13 }}>Crie no GitHub um token só para este repositório (Settings → Developer settings → Fine-grained tokens → Repository access: só este repositório; Permissions → Contents: Read and write). Cole aqui uma vez: a cada cadastro, troca de código ou bloqueio, o arquivo é atualizado sozinho. O token fica guardado onde só você lê.</p>
        <div className="access-toolbar">
          <input className="access-filter" value={ghEdit.repo} placeholder="dono/repositório" onChange={(e) => setGhEdit({ ...ghEdit, repo: e.target.value })} />
          <input type="password" autoComplete="off" className="access-filter" value={ghEdit.token} placeholder={gh.token ? 'Token salvo (cole outro para trocar)' : 'Token do GitHub'} onChange={(e) => setGhEdit({ ...ghEdit, token: e.target.value })} />
          <button type="button" className="ghost-button" onClick={() => void saveGh()}>Salvar</button>
          <button type="button" className="secondary-button" disabled={!registry || !gh.token} onClick={() => void syncNow()}>Sincronizar agora</button>
        </div>
      </details>

      <div className="access-block" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', margin: '14px 0 0', padding: '10px 12px', borderRadius: 8, background: blocked ? '#fdecec' : '#f4f7fb', border: `1px solid ${blocked ? '#e3a1a1' : '#d7e0ea'}` }}>
        <span style={{ flex: '1 1 260px', fontSize: 14 }}>{blocked ? <><strong>Acesso bloqueado para todos.</strong> Só você entra; cadastro e códigos continuam guardados.</> : <>Bloquear o uso de quem recebeu o link: suspende o acesso de <strong>todos</strong> de uma vez (só você continua entrando).</>}</span>
        <button type="button" className={blocked ? 'primary-button' : 'secondary-button'} disabled={!registry || saving} onClick={() => void toggleBlock()}>{blocked ? 'Liberar acesso' : 'Bloquear todos'}</button>
      </div>
      {note && <p className="access-note" role="status">{note}</p>}
      <p className="access-foot">Nome, CPF e e-mail ficam guardados na página, visíveis só para você. Para o link pessoal funcionar sozinho, deixe uma única vez o compartilhamento do Claude (botão Compartilhar do Claude, no alto) em <strong>Qualquer pessoa com o link</strong>: quem não estiver cadastrado continua vendo "Acesso não autorizado". Você, como criador, sempre tem acesso completo.</p>
    </div>
  </div>
}

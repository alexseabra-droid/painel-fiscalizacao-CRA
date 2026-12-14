import { useEffect, useMemo, useRef, useState } from 'react'
import * as XLSX from 'xlsx'
import { canonicalProcess } from '../lib/processData'
import { GROUP_LABEL, type MultaRecord } from '../lib/multas'
import { computeListaCobranca, comunicadoAoa, conferenciaAoa, conferirNumeros, type ConferenciaRow } from '../lib/listaCobranca'
import { ENVIADOS_EVENT, desfazerUltimoLote, loadEnviados, marcarEnviados, semDuplicar, syncEnviados } from '../lib/cobrancaEnviados'
import { aplicarAjustes, brl, completas, comunicadoDoc, loadAjustes, loadCampos, saveAjuste, saveCampos, totalValor, type Campos } from '../lib/comunicado'
import { loadOperador, saveOperador } from '../lib/regularizadosMantidos'
import { receiptsConsulted, type Payment, type SavedReceipts } from '../lib/recebimentos'
import { saveFile } from '../lib/saveFile'

const inp: React.CSSProperties = { font: 'inherit', fontSize: 13, padding: '3px 5px', border: '1px solid #b9c4d4', borderRadius: 5, width: '100%', boxSizing: 'border-box' }
const box: React.CSSProperties = { margin: '0 0 12px', padding: '10px 12px', border: '1px solid #cfd8e6', borderRadius: 10, background: '#f4f7fb', fontSize: 14 }

const confExcel = (conf: ConferenciaRow[]) => [['Nº do PAF', 'Fiscalizado', 'CNPJ/CPF', 'Fase atual', 'Houve pagamento da multa?', 'Pagamentos localizados', 'Valor pago (R$)', 'Último pagamento', 'Forma(s)', 'Estaria na lista do sistema'], ...conf.map((r) => [r.number, r.inspected, r.cnpj, r.phase, r.texto, r.pagamentos, r.valorPago, r.ultimoPagamento, r.formas, r.naLista ? 'Sim' : 'Não'])]
const ORDEM: Record<ConferenciaRow['status'], number> = { pago: 0, parcial: 1, 'nao-pago': 2, cancelada: 3, 'nao-encontrado': 4 }
function ConfResumo({ conf }: { conf: ConferenciaRow[] }) {
  return <p style={{ margin: '8px 0' }}><b style={{ color: '#0b7d4e' }}>{conf.filter((r) => r.status === 'pago').length}</b> com pagamento • {conf.filter((r) => r.status === 'parcial').length} parcial • <b style={{ color: '#b42318' }}>{conf.filter((r) => r.status === 'nao-pago').length}</b> sem pagamento • {conf.filter((r) => r.status === 'cancelada').length} cancelada(s) • {conf.filter((r) => r.status === 'nao-encontrado').length} não encontrado(s)</p>
}
function ConfTabela({ conf }: { conf: ConferenciaRow[] }) {
  return <div className="fiscal-dashboard-table-wrap"><table className="fiscal-dashboard-table"><thead><tr><th>Nº do PAF</th><th>Fiscalizado</th><th>Fase atual</th><th>Houve pagamento?</th><th>Pagamentos</th><th>Valor pago</th><th>Último</th><th>Forma</th></tr></thead>
    <tbody>{[...conf].sort((a, b) => ORDEM[a.status] - ORDEM[b.status] || a.number.localeCompare(b.number)).map((r) => <tr key={r.number}><td>{r.number}</td><td>{r.inspected}</td><td>{r.phase || '—'}</td><td style={{ color: r.status === 'nao-pago' ? '#b42318' : r.status === 'pago' ? '#0b7d4e' : undefined, fontWeight: 600 }}>{r.texto}</td><td>{r.pagamentos || '—'}</td><td>{r.pagamentos ? brl(r.valorPago) : '—'}</td><td>{r.ultimoPagamento || '—'}</td><td>{r.formas || '—'}</td></tr>)}</tbody></table></div>
}

/** Subseção "Lista para o Financeiro" (Cobrança): processos não pagos em Notificação de Débito, no formato do Comunicado ao Financeiro, com texto pronto para o SEI e controle de duplicidade. */
export function ListaFinanceiro({ records, payments, receipts, allowExport, oficioNumbers = [] }: { records: MultaRecord[]; payments: Payment[]; receipts: SavedReceipts | null; allowExport: boolean; oficioNumbers?: string[] }) {
  const [nEnv, setNEnv] = useState(() => loadEnviados().length)
  useEffect(() => { const on = () => setNEnv(loadEnviados().length); window.addEventListener(ENVIADOS_EVENT, on); void syncEnviados(); return () => window.removeEventListener(ENVIADOS_EVENT, on) }, [])
  const lista = useMemo(() => computeListaCobranca(records, payments, (g) => GROUP_LABEL[g as keyof typeof GROUP_LABEL] || g), [records, payments])
  const { novos, repetidos } = useMemo(() => semDuplicar([...lista.encaminhar, ...lista.conferir]), [lista, nEnv]) // eslint-disable-line react-hooks/exhaustive-deps
  const [ajustes, setAjustes] = useState(() => loadAjustes())
  const linhas = useMemo(() => aplicarAjustes(novos, ajustes), [novos, ajustes])
  const ok = useMemo(() => completas(linhas), [linhas])
  const [campos, setCampos] = useState<Campos>(() => loadCampos())
  const [cab, setCab] = useState(true)
  const [pend, setPend] = useState<string[] | null>(null), [opNome, setOpNome] = useState(() => loadOperador()), [note, setNote] = useState('')
  const [antes, setAntes] = useState(''), [antesRef, setAntesRef] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const [confTxt, setConfTxt] = useState(''), [conf, setConf] = useState<ConferenciaRow[] | null>(null)
  const upd = (patch: Partial<Campos>) => { const c = { ...campos, ...patch }; setCampos(c); saveCampos(c) }
  const set = (number: string, patch: Parameters<typeof saveAjuste>[1]) => { saveAjuste(number, patch); setAjustes(loadAjustes()) }
  const doc = useMemo(() => comunicadoDoc(ok, campos, cab), [ok, campos, cab])
  const conferir = lista.conferir.filter((x) => novos.some((y) => y.number === x.number)).length
  const faltaCampos = !campos.de.trim() || !campos.para.trim()

  async function copiar() {
    try { await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([doc.html], { type: 'text/html' }), 'text/plain': new Blob([doc.text], { type: 'text/plain' }) })]) }
    catch { try { await navigator.clipboard.writeText(doc.text) } catch { setNote('Não consegui copiar automaticamente: selecione o texto da prévia abaixo e copie (Ctrl+C).'); return } }
    setNote(`Texto copiado (${ok.length} processo(s), total ${brl(totalValor(ok))}). Cole no SEI e, depois de enviar, marque como encaminhados.`); setPend(ok.map((r) => r.number))
  }
  async function baixar() {
    const wb = XLSX.utils.book_new()
    const add = (name: string, aoa: unknown[][], widths: number[]) => { const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = widths.map((wch) => ({ wch })); XLSX.utils.book_append_sheet(wb, ws, name); return ws }
    const COM = [14, 44, 20, 22, 20, 16, 16, 44]
    const ws = add('Comunicado - encaminhar', comunicadoAoa(ok), COM), last = ok.length + 2
    XLSX.utils.sheet_add_aoa(ws, [['', '', '', '', 'Total:', '', '', '']], { origin: `A${last}` }); ws[`F${last}`] = { t: 'n', f: `SUM(F2:F${Math.max(2, ok.length + 1)})`, z: '"R$" #,##0.00' }; ws['!ref'] = `A1:H${last}`
    add('Conferencia (interno)', conferenciaAoa(linhas).map((r, i) => [...r, i === 0 ? 'Pendências para enviar' : linhas[i - 1].pendencias.join('; ')]), [14, 24, 16, 18, 44, 14, 14, 14, 18, 14, 30, 50])
    add('Ja encaminhados - nao repetir', comunicadoAoa(repetidos).map((r, i) => [...r, i === 0 ? 'Encaminhado em' : repetidos[i - 1].enviadoEm, i === 0 ? 'Encaminhado por' : repetidos[i - 1].enviadoPor, i === 0 ? 'Referência' : repetidos[i - 1].enviadoRef]), [...COM, 16, 18, 24])
    add('Ja pagos - nao encaminhar', conferenciaAoa(lista.jaPagos), [14, 24, 16, 18, 44, 14, 14, 14, 18, 14, 30])
    add('Leia-me', [['Lista para o Financeiro - multas de processos em Notificação de Débito'], [`Gerada em ${new Date().toLocaleDateString('pt-BR')} • consulta aos recebimentos do SISCAF: ${receiptsConsulted(receipts) || 'relatório não carregado'}`], [],
      ['Comunicado - encaminhar', `${ok.length} processo(s) completos (nº do AI, emissão, valor e vencimento preenchidos). Total ${brl(totalValor(ok))}.`],
      ['Conferencia (interno)', `${linhas.length} processo(s) novos, ${linhas.length - ok.length} com pendência (coluna "Pendências para enviar"); ${conferir} com parcelamento incompleto.`],
      ['Ja encaminhados - nao repetir', `${repetidos.length} processo(s) não pagos que JÁ foram encaminhados antes (controle pelo número do processo).`],
      ['Ja pagos - nao encaminhar', `${lista.jaPagos.length} processo(s) com multa quitada (andamento MULTA PAGA ou pagamento localizado).`], [],
      ['O cruzamento dos pagamentos é pelo CNPJ/CPF (o relatório de recebimentos não informa a qual Auto de Infração o pagamento se refere): conferir no SISCAF antes de cobrar.'],
      ...(lista.semRecebimentos ? [['ATENÇÃO: o relatório de recebimentos não estava carregado; nenhum pagamento foi cruzado.']] : [])], [34, 100])
    const saved = await saveFile(`Lista_para_o_Financeiro_${new Date().toISOString().slice(0, 10)}.xlsx`, XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer)
    setNote(saved.ok ? `Planilha gerada: ${ok.length} completos, ${linhas.length - ok.length} com pendência.` : saved.message)
  }
  const numerosDe = (text: string) => [...new Set(text.split(/\r?\n/).map((l) => (l.match(/\d{1,6}\s*\/\s*\d{4}/) || [''])[0].replace(/\s/g, '')).filter(Boolean).map((v) => canonicalProcess(v)).filter(Boolean))]
  function registrarAntes(numbers: string[]) {
    if (!numbers.length) { setNote('Nenhum número de processo (nnnnn/aaaa) encontrado.'); return }
    if (opNome.trim()) saveOperador(opNome)
    const k = marcarEnviados(numbers, opNome, new Date(), antesRef)
    setNote(`${k} processo(s) registrados como já encaminhados${antesRef ? ` (${antesRef})` : ''}; ${numbers.length - k} já estavam registrados.`); setAntes('')
  }
  const oficioConf = useMemo(() => conferirNumeros(oficioNumbers, records, payments), [oficioNumbers, records, payments])
  async function baixarOficio() {
    const ws = XLSX.utils.aoa_to_sheet(confExcel(oficioConf)); ws['!cols'] = [14, 40, 18, 24, 58, 12, 14, 14, 22, 14].map((wch) => ({ wch })); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Oficio CFA - pagamento')
    const saved = await saveFile(`Oficio_Recurso_CFA_multas_pagas_${new Date().toISOString().slice(0, 10)}.xlsx`, XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer)
    setNote(saved.ok ? 'Planilha gerada.' : saved.message)
  }
  const conferirComunicado = () => { const nums = numerosDe(confTxt); if (!nums.length) { setNote('Nenhum número de processo (nnnnn/aaaa) encontrado.'); return } setConf(conferirNumeros(nums, records, payments)) }
  async function baixarConf() {
    if (!conf) return
    const ws = XLSX.utils.aoa_to_sheet(confExcel(conf))
    ws['!cols'] = [14, 40, 18, 24, 58, 12, 14, 14, 22, 14].map((wch) => ({ wch })); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Pagamento por processo')
    const saved = await saveFile(`Conferencia_de_pagamentos_${new Date().toISOString().slice(0, 10)}.xlsx`, XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer)
    setNote(saved.ok ? 'Planilha gerada.' : saved.message)
  }
  async function lerArquivo(f: File | undefined) {
    if (!f) return
    try {
      const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' }), rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' })
      const hi = rows.findIndex((r) => r.some((c) => /paf|processo/i.test(String(c)))), col = hi >= 0 ? rows[hi].findIndex((c) => /paf|processo/i.test(String(c))) : 0
      registrarAntes(numerosDe(rows.slice(hi >= 0 ? hi + 1 : 0).map((r) => String(r[col] ?? '')).join('\n')))
    } catch { setNote('Não consegui ler o arquivo. Cole os números dos processos na caixa.') }
  }

  return <>
    <div className="section-heading compact"><div><p className="eyebrow">COBRANÇA ADMINISTRATIVA</p><h3>Lista para o Financeiro</h3>
      <p>Processos em <b>Notificação de Débito</b> com Auto de Infração e sem multa quitada, no formato do Comunicado ao Financeiro. Os pagamentos de multa vêm do Relatório de Recebimentos Analítico (por CNPJ/CPF, depois do 1º AI). Quem já foi encaminhado antes não se repete (controle pelo número do processo). <b>Valor e vencimento da multa não constam na base: digite na tabela.</b> Só os processos completos entram no texto e no total.</p></div></div>
    {!receipts && <p role="status" style={{ color: '#b42318', fontSize: 14 }}>Relatório de recebimentos não carregado (aba Bases): nenhum pagamento será cruzado e todos os processos aparecem como não pagos.</p>}
    <p style={{ margin: '0 0 12px', fontSize: 14 }}><b>{novos.length.toLocaleString('pt-BR')}</b> novo(s) não pago(s){conferir ? ` (${conferir} com parcelamento incompleto)` : ''} • <b>{ok.length}</b> completo(s), <b style={{ color: linhas.length - ok.length ? '#b42318' : undefined }}>{linhas.length - ok.length} com pendência</b> • {repetidos.length.toLocaleString('pt-BR')} já encaminhado(s) antes • {lista.jaPagos.length.toLocaleString('pt-BR')} já pago(s)</p>

    {novos.length > 0 && <div className="fiscal-dashboard-table-wrap" style={{ marginBottom: 12 }}><table className="fiscal-dashboard-table"><thead><tr><th>Nº do PAF</th><th>Nome/Razão Social</th><th>CPF/CNPJ</th><th style={{ minWidth: 120 }}>Nº do AI</th><th style={{ minWidth: 110 }}>Emissão do AI</th><th style={{ minWidth: 110 }}>Valor da multa (R$)</th><th style={{ minWidth: 110 }}>Vencimento</th><th>Tipo de infração</th><th>Situação / pendências</th></tr></thead>
      <tbody>{linhas.map((r) => <tr key={r.number}><td>{r.number}</td><td>{r.inspected}</td><td>{r.cnpj}</td>
        <td><input style={inp} value={r.ai} onChange={(e) => set(r.number, { ai: e.target.value })} aria-label={`Nº do AI de ${r.number}`} /></td>
        <td><input style={inp} value={r.emissao} placeholder="dd/mm/aaaa" onChange={(e) => set(r.number, { emissao: e.target.value })} aria-label={`Emissão do AI de ${r.number}`} /></td>
        <td><input style={inp} defaultValue={ajustes[r.number]?.valor || ''} placeholder="1.175,90" onBlur={(e) => set(r.number, { valor: e.target.value })} aria-label={`Valor da multa de ${r.number}`} /></td>
        <td><input style={inp} defaultValue={ajustes[r.number]?.venc || ''} placeholder="dd/mm/aaaa" onBlur={(e) => set(r.number, { venc: e.target.value })} aria-label={`Vencimento de ${r.number}`} /></td>
        <td>{r.motive}</td><td style={{ color: r.pendencias.length ? '#b42318' : '#0b7d4e' }}>{r.pendencias.length ? `Falta: ${r.pendencias.join('; ')}` : 'Completo'}<div style={{ fontSize: 11, color: '#5c6b7a' }}>{r.situacao}</div></td></tr>)}</tbody></table></div>}
    {!novos.length && <p style={{ fontSize: 14, opacity: .8 }}>Nenhum processo novo a encaminhar com as bases carregadas.</p>}

    <div style={box}><b>Dados do Comunicado</b> <span style={{ fontSize: 12, color: '#5c6b7a' }}>(guardados neste navegador)</span>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
        {([['de', 'De (nome)'], ['deCargo', 'Cargo de quem envia'], ['registro', 'Nº de registro (CRA)'], ['para', 'Para (nome)'], ['paraCargo', 'Cargo do destinatário']] as const).map(([k, l]) => <label key={k} style={{ display: 'flex', flexDirection: 'column', fontSize: 12, gap: 2, flex: '1 1 200px' }}>{l}<input style={inp} value={campos[k]} onChange={(e) => upd({ [k]: e.target.value })} /></label>)}</div>
      <label style={{ fontSize: 13, display: 'block', marginTop: 6 }}><input type="checkbox" checked={cab} onChange={(e) => setCab(e.target.checked)} /> Incluir cabeçalho (Comunicação interna, DO, PARA e Assunto) no texto copiado</label></div>

    <p style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', margin: '0 0 8px' }}>
      <button className="primary-button" disabled={!ok.length || faltaCampos} onClick={() => void copiar()} title={faltaCampos ? 'Preencha De e Para em “Dados do Comunicado”' : undefined}>Copiar texto para o SEI ({ok.length} processo{ok.length === 1 ? '' : 's'}, {brl(totalValor(ok))})</button>
      {allowExport && <button className="secondary-button" onClick={() => void baixar()} disabled={!linhas.length && !repetidos.length}>Baixar Excel (conferência)</button>}
      {faltaCampos && <span style={{ fontSize: 13, color: '#b42318' }}>Preencha “De” e “Para” em Dados do Comunicado.</span>}</p>
    {note && <p role="status" style={{ fontSize: 14 }}>{note}</p>}

    {pend?.length ? <form style={{ ...box, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }} onSubmit={(e) => { e.preventDefault(); if (opNome.trim()) saveOperador(opNome); const k = marcarEnviados(pend, opNome, new Date(), `Comunicado ${new Date().toLocaleDateString('pt-BR')}`); setNote(`${k} processo(s) registrados como encaminhados: não entram mais nas próximas listas.`); setPend(null) }}>
      <span style={{ flex: '1 1 260px' }}><b>Você enviou o Comunicado ao Financeiro?</b> Registre os {pend.length} processo(s) como encaminhados para não repetir na próxima.</span>
      <label style={{ display: 'flex', flexDirection: 'column', fontSize: 12, gap: 2 }}>Quem encaminhou<input style={inp} value={opNome} onChange={(e) => setOpNome(e.target.value)} placeholder="Seu nome" /></label>
      <button type="submit" className="primary-button">Marcar como encaminhados</button><button type="button" className="ghost-button" onClick={() => setPend(null)}>Ainda não enviei</button></form> : null}

    <details style={box}><summary style={{ cursor: 'pointer' }}><b>Controle de encaminhados</b>: {nEnv.toLocaleString('pt-BR')} processo(s) já enviados ao Financeiro</summary>
      <p style={{ margin: '8px 0 4px' }}>Registre os processos de Comunicados anteriores (por exemplo, o Comunicado 150) para eles não saírem de novo. Cole os números (um por linha; vale colar a coluna “Nº do PAF”) ou carregue a planilha.</p>
      <textarea style={{ ...inp, minHeight: 70 }} value={antes} onChange={(e) => setAntes(e.target.value)} placeholder={'00027/2026\n00132/2026'} aria-label="Processos já encaminhados" />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end', marginTop: 6 }}>
        <label style={{ display: 'flex', flexDirection: 'column', fontSize: 12, gap: 2 }}>Referência<input style={inp} value={antesRef} onChange={(e) => setAntesRef(e.target.value)} placeholder="Comunicado 150/2026" /></label>
        <label style={{ display: 'flex', flexDirection: 'column', fontSize: 12, gap: 2 }}>Quem registra<input style={inp} value={opNome} onChange={(e) => setOpNome(e.target.value)} placeholder="Seu nome" /></label>
        <button type="button" className="secondary-button" onClick={() => registrarAntes(numerosDe(antes))} disabled={!antes.trim()}>Registrar como já encaminhados</button>
        <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv,.txt" hidden onChange={(e) => { void lerArquivo(e.target.files?.[0]); e.target.value = '' }} />
        <button type="button" className="ghost-button" onClick={() => fileRef.current?.click()}>Carregar planilha…</button>
        {nEnv > 0 && <button type="button" className="ghost-button" onClick={() => { const k = desfazerUltimoLote(); setNote(`${k} processo(s) do último lote voltaram a poder entrar na lista.`) }}>Desfazer o último lote</button>}</div></details>

    {oficioNumbers.length > 0 && <details style={box} open><summary style={{ cursor: 'pointer' }}><b>Ofício Recurso ao CFA para virar Notificação de Débito ({oficioNumbers.length.toLocaleString('pt-BR')})</b>: quais têm multa paga?</summary>
      <p style={{ margin: '8px 0 4px', fontSize: 13 }}>Os mesmos processos contados como “em Ofício CFA” nas Metas dos Fiscais. Pagamento = andamento “MULTA PAGA” ou relatório de recebimentos (por CNPJ/CPF, depois do 1º AI).{!receipts ? ' Relatório de recebimentos não carregado: só o andamento é considerado.' : ''}</p>
      <ConfResumo conf={oficioConf} />{allowExport && <p style={{ margin: '0 0 8px' }}><button type="button" className="ghost-button" onClick={() => void baixarOficio()}>Baixar Excel</button></p>}<ConfTabela conf={oficioConf} /></details>}

    <details style={box}><summary style={{ cursor: 'pointer' }}><b>Conferir pagamentos de um Comunicado já enviado</b>: houve pagamento da multa ou não?</summary>
      <p style={{ margin: '8px 0 4px' }}>Cole os números dos processos (um por linha; vale colar a coluna “Nº do PAF”). O painel diz, para cada um, se há pagamento de multa (andamento “MULTA PAGA” ou relatório de recebimentos, por CNPJ/CPF depois do 1º AI), com data, valor e forma.{!receipts ? ' O relatório de recebimentos não está carregado: só o andamento será considerado.' : ''}</p>
      <textarea style={{ ...inp, minHeight: 70 }} value={confTxt} onChange={(e) => setConfTxt(e.target.value)} placeholder={'00027/2026\n00132/2026'} aria-label="Processos do comunicado a conferir" />
      <div style={{ display: 'flex', gap: 8, marginTop: 6 }}><button type="button" className="secondary-button" onClick={conferirComunicado} disabled={!confTxt.trim()}>Conferir pagamentos</button>{conf && allowExport && <button type="button" className="ghost-button" onClick={() => void baixarConf()}>Baixar Excel</button>}</div>
      {conf && <><ConfResumo conf={conf} /><ConfTabela conf={conf} /></>}</details>

    {ok.length > 0 && <div style={box}><b>Prévia do texto para o SEI</b> <span style={{ fontSize: 12, color: '#5c6b7a' }}>(é este o conteúdo copiado)</span>
      <div style={{ background: '#fff', border: '1px solid #cfd8e6', borderRadius: 8, padding: 12, marginTop: 6, maxHeight: 360, overflow: 'auto', fontFamily: 'Times New Roman, serif', fontSize: 14 }} dangerouslySetInnerHTML={{ __html: doc.html }} /></div>}
  </>
}

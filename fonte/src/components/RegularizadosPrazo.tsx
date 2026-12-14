import { Fragment, useEffect, useMemo, useState } from 'react'
import * as XLSX from 'xlsx'
import { computeRegularizados, type Regularizado } from '../lib/regularizados'
import { fmtCnpj, loadRegistros, type SavedRegistros } from '../lib/registroPJ'
import { loadReceipts, type SavedReceipts } from '../lib/recebimentos'
import { saveFile } from '../lib/saveFile'
import type { ProcessingResult, RawRow } from '../lib/processData'
import { MANTIDOS_EVENT, desfazerManter, loadMantidos, loadOperador, manter, saveOperador, syncMantidos, type Mantido } from '../lib/regularizadosMantidos'

const dBR = (iso: string) => iso.split('-').reverse().join('/')
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const th: React.CSSProperties = { textAlign: 'left', padding: '6px 8px', borderBottom: '2px solid #cfd8e6', whiteSpace: 'nowrap', fontSize: 13 }
const td: React.CSSProperties = { padding: '6px 8px', borderBottom: '1px solid #e6ebf3', fontSize: 13, verticalAlign: 'top' }

/** Regularizados no prazo do AI e não arquivados (carrega os relatórios guardados e calcula); usado na lista, na Visão geral e na tabela de processos. */
export function useRegularizados(result: ProcessingResult | null, rows: RawRow[], reloadKey: number) {
  const [receipts, setReceipts] = useState<SavedReceipts | null>(null)
  const [registros, setRegistros] = useState<SavedRegistros | null>(null)
  useEffect(() => { void loadReceipts().then(setReceipts); void loadRegistros().then(setRegistros) }, [reloadKey])
  const [mantidos, setMantidos] = useState<Mantido[]>(() => loadMantidos())
  useEffect(() => {
    const on = () => setMantidos(loadMantidos())
    window.addEventListener(MANTIDOS_EVENT, on); void syncMantidos()
    return () => window.removeEventListener(MANTIDOS_EVENT, on)
  }, [])
  const todos = useMemo(() => (result ? computeRegularizados(result, rows, receipts?.payments || [], registros?.registros || null) : []), [result, rows, receipts, registros])
  const kept = useMemo(() => new Set(mantidos.map((m) => m.number)), [mantidos])
  const all = useMemo(() => todos.filter((x) => !kept.has(x.number)), [todos, kept])
  const mantidosList = useMemo(() => todos.filter((x) => kept.has(x.number)).map((x) => ({ ...x, mantido: mantidos.find((m) => m.number === x.number)! })), [todos, kept, mantidos])
  return { all, mantidosList, receipts, registros }
}

/** Panorama dos processos (pedido de 14/12/2026): fiscalizados que se regularizaram dentro do prazo do Auto de Infração e cujo processo ainda não foi arquivado
 *  (o processo deve ser arquivado e, se houver multa, ela deve ser cancelada). Só na tela e no Excel; nunca em relatórios, apresentações nem no celular. */
export function RegularizadosPrazo({ result, rows, reloadKey, allowExport, onOpenProcesses }: { result: ProcessingResult; rows: RawRow[]; reloadKey: number; allowExport: boolean; onOpenProcesses?: (numbers: string[], label: string) => void }) {
  const { all, mantidosList, receipts, registros } = useRegularizados(result, rows, reloadKey)
  const [editing, setEditing] = useState<string | null>(null), [motivo, setMotivo] = useState(''), [nome, setNome] = useState('')
  const [kind, setKind] = useState('')
  const [msg, setMsg] = useState('')
  const list = kind ? all.filter((x) => x.kind === kind) : all
  const kinds = [...new Set(all.map((x) => x.kind))]
  const semRt = Boolean(registros) && !registros!.registros.some((r) => r.rts !== undefined)
  const byFiscal = useMemo(() => { const m = new Map<string, number>(); for (const x of all) m.set(x.fiscal, (m.get(x.fiscal) || 0) + 1); return [...m] }, [all])
  async function exportXlsx() {
    const head = ['Fiscal', 'Processo', 'Fiscalizado', 'CNPJ', 'Motivo', 'Regularização', 'Data da regularização', 'Data do AI', 'Fim do prazo do AI', 'Prazo contado de', 'Fase atual', 'Pagamentos de multa (qtd)', 'Pagamentos de multa (valor)']
    const body = list.map((x) => [x.fiscal, x.number, x.inspected, fmtCnpj(x.document.replace(/\D/g, '')), x.motive, x.kind, dBR(x.regularizedOn), dBR(x.aiDate), dBR(x.deadline), x.deadlineVia, x.phase, x.fineCount, x.fineValue])
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Regularizados dentro do prazo do Auto de Infração e ainda não arquivados: arquivar o processo e cancelar a multa, se houver.'], head, ...body]), 'Regularizados')
    const r = await saveFile('Regularizados_no_prazo_nao_arquivados.xlsx', XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer)
    setMsg(r.ok ? 'Arquivo gerado.' : 'Não consegui gerar o arquivo.')
  }
  return <div className="fiscal-dashboard" style={{ marginBottom: 16 }}>
    <div className="section-heading compact"><div><p className="eyebrow">PARA ARQUIVAR</p><h3>Regularizados dentro do prazo do Auto de Infração e ainda não arquivados</h3>
      <p>Quem se regularizou dentro do prazo do AI não deve seguir para Ofício Recurso ao CFA: faz-se a <b>folha de arquivamento</b> e a multa, se houver, é cancelada. Regularização: <b>registro da PJ</b> (Falta de Registro de PJ), <b>responsável técnico</b> apresentado (Falta de Administrador RT) ou <b>pagamento da anuidade</b> (Inadimplência PJ), da abertura do processo até o fim do prazo. Prazo do AI: 10 dias corridos a contar do 1º dia útil depois do AR recebido após o AI (sem AR recebido, data do AI + 13 dias).</p></div></div>
    {!registros && <p role="status" style={{ fontSize: 13, color: '#8a5a00' }}>Falta carregar a relação de profissionais e empresas (aba Bases) para conferir o registro e o responsável técnico.</p>}
    {!receipts && <p role="status" style={{ fontSize: 13, color: '#8a5a00' }}>Falta carregar o relatório de recebimentos (aba Bases) para conferir o pagamento da anuidade e as multas pagas.</p>}
    {semRt && <p role="status" style={{ fontSize: 13, color: '#8a5a00' }}>A relação de PJ guardada é anterior a este recurso e não traz as responsabilidades técnicas: carregue a relação de novo na aba Bases para conferir os processos de Responsável Técnico.</p>}
    <p style={{ margin: '6px 0' }}><strong style={{ fontSize: 20 }}>{all.length}</strong> processos {byFiscal.length ? <span style={{ opacity: .8 }}>({byFiscal.map(([f, n]) => `${f.split(' ')[0]} ${n}`).join(' • ')})</span> : null}</p>
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', margin: '8px 0' }}>
      <button type="button" className={kind === '' ? 'primary-button' : 'secondary-button'} onClick={() => setKind('')}>Todos ({all.length})</button>
      {kinds.map((k) => <button key={k} type="button" className={kind === k ? 'primary-button' : 'secondary-button'} onClick={() => setKind(k)}>{k} ({all.filter((x) => x.kind === k).length})</button>)}
      {list.length > 0 && onOpenProcesses && <button type="button" className="ghost-button" onClick={() => onOpenProcesses(list.map((x) => x.number), 'regularizados no prazo e ainda não arquivados')}>Ver na aba Processos →</button>}
      {list.length > 0 && allowExport && <button type="button" className="ghost-button" onClick={() => void exportXlsx()}>Baixar Excel</button>}
      {msg && <span role="status" style={{ fontSize: 13 }}>{msg}</span>}
    </div>
    {!list.length ? <p style={{ fontSize: 14, opacity: .8 }}>{mantidosList.length ? 'Nenhum processo a sinalizar: os regularizados restantes estão com o AI mantido (abaixo).' : 'Nenhum processo nessa situação com as bases carregadas.'}</p> :
      <div style={{ overflowX: 'auto' }}><table style={{ borderCollapse: 'collapse', width: '100%' }}>
        <thead><tr>{['Fiscal', 'Processo', 'Fiscalizado', 'Regularização', 'Data do AI', 'Fim do prazo', 'Fase atual', ...(allowExport ? ['Multa paga', 'Decisão'] : [])].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
        <tbody>{list.map((x: Regularizado) => <Fragment key={x.number}><tr>
          <td style={td}>{x.fiscal.split(' ')[0]}</td><td style={td}>{onOpenProcesses ? <button type="button" className="link-button" style={{ background: 'none', border: 0, padding: 0, color: '#1b5fb5', textDecoration: 'underline', cursor: 'pointer' }} onClick={() => onOpenProcesses([x.number], x.number)}>{x.number}</button> : x.number}</td>
          <td style={td}>{x.inspected}<div style={{ fontSize: 11, opacity: .7 }}>{fmtCnpj(x.document.replace(/\D/g, ''))}</div></td>
          <td style={td}>{x.kind}<div style={{ fontSize: 11, opacity: .7 }}>em {dBR(x.regularizedOn)}</div></td>
          <td style={td}>{dBR(x.aiDate)}</td><td style={td}>{dBR(x.deadline)}<div style={{ fontSize: 11, opacity: .7 }}>{x.deadlineVia}</div></td>
          <td style={td}>{x.phase}</td>{allowExport && <td style={td}>{x.fineCount ? <span style={{ color: '#b42318' }}>{x.fineCount} pgto{x.fineCount > 1 ? 's' : ''} • {brl(x.fineValue)}<div style={{ fontSize: 11 }}>cancelar a multa</div></span> : '—'}</td>}{allowExport && <td style={td}><button type="button" className="ghost-button" title="A empresa ainda tem débito em aberto no SISCAF (por exemplo, anuidade): o AI continua e o processo sai desta sinalização." onClick={() => { setEditing(x.number); setMotivo('Anuidade 2026 em aberto no SISCAF'); setNome(loadOperador()) }}>Manter o AI</button></td>}
        </tr>{editing === x.number && <tr><td colSpan={allowExport ? 9 : 7} style={{ ...td, background: '#f4f7fb' }}>
          <form style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }} onSubmit={(e) => { e.preventDefault(); if (nome.trim()) saveOperador(nome); manter(x.number, motivo, nome); setEditing(null) }}>
            <label style={{ display: 'flex', flexDirection: 'column', fontSize: 12, gap: 2, flex: '2 1 260px' }}>Motivo para manter o AI (o que só o operador vê no SISCAF)<input value={motivo} onChange={(e) => setMotivo(e.target.value)} autoFocus /></label>
            <label style={{ display: 'flex', flexDirection: 'column', fontSize: 12, gap: 2, flex: '1 1 180px' }}>Operador que fez a checagem<input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Seu nome" /></label>
            <button type="submit" className="primary-button">Manter o AI</button>
            <button type="button" className="ghost-button" onClick={() => setEditing(null)}>Cancelar</button>
          </form></td></tr>}</Fragment>)}</tbody></table></div>}
    {mantidosList.length > 0 && <details style={{ marginTop: 10 }}><summary style={{ cursor: 'pointer', fontSize: 14 }}><b>AI mantido pelo operador ({mantidosList.length})</b>: regularizaram no prazo, mas o AI continua</summary>
      <ul style={{ margin: '6px 0', paddingLeft: 18, fontSize: 13 }}>{mantidosList.map((x) => <li key={x.number}><b>{x.number}</b> • {x.fiscal.split(' ')[0]} • {x.inspected} — {x.mantido.motivo || 'sem motivo anotado'} (checado{x.mantido.por ? <> por <b>{x.mantido.por}</b></> : ''} em {dBR(x.mantido.em)}){allowExport && <> <button type="button" className="ghost-button" onClick={() => desfazerManter(x.number)}>Voltar a sinalizar</button></>}</li>)}</ul></details>}
  </div>
}

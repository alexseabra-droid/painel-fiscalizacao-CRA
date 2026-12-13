import melhorias from '../../MELHORIAS.md?raw'

/** Lista de melhorias do sistema fixada no painel (pedido de 11/12/2026), só para o dono. Lida de MELHORIAS.md: atualizar o arquivo atualiza o painel. */
const inline = (t: string) => t.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((p, i) => p.startsWith('**') ? <strong key={i}>{p.slice(2, -2)}</strong> : p.startsWith('`') ? <code key={i}>{p.slice(1, -1)}</code> : p)

export function MelhoriasPanel() {
  const lines = melhorias.split('\n')
  const out: React.ReactElement[] = []
  let list: { depth: number; text: string }[] = []
  const flush = () => { if (!list.length) return; const items = list; list = []
    out.push(<ul key={out.length} style={{ margin: '4px 0 10px', paddingLeft: 20, fontSize: 14, lineHeight: 1.5 }}>{items.map((it, i) => <li key={i} style={{ marginLeft: it.depth * 18, listStyle: it.depth ? 'circle' : /^\d+\. /.test(it.text) ? 'none' : undefined }}>{inline(it.text)}</li>)}</ul>) }
  for (const raw of lines) {
    const l = raw.replace(/\s+$/, '')
    const item = /^(\s*)(?:[-*]|\d+\.)\s+(.*)$/.exec(l)
    if (item) { list.push({ depth: item[1].length >= 2 ? 1 : 0, text: (/^\d+\./.test(l.trim()) ? l.trim().split('.')[0] + '. ' : '') + item[2] }); continue }
    flush()
    if (l.startsWith('# ')) continue
    if (l.startsWith('## ')) out.push(<h4 key={out.length} style={{ margin: '14px 0 4px' }}>{l.slice(3)}</h4>)
    else if (l.trim()) out.push(<p key={out.length} style={{ margin: '4px 0', fontSize: 14 }}>{inline(l)}</p>)
  }
  flush()
  return <details className="fiscal-dashboard" open style={{ marginBottom: 16 }}>
    <summary style={{ cursor: 'pointer' }}><span className="eyebrow" style={{ marginRight: 8 }}>SÓ PARA O DONO</span><strong style={{ fontSize: 18 }}>Melhorias do sistema</strong></summary>
    <div style={{ marginTop: 8 }}>{out}</div>
  </details>
}

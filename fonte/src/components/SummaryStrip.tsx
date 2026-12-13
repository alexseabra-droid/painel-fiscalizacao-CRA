import { ProcessFilters } from '../lib/filters'

type Props = {
  active: number; finalized: number; dueSoon?: number; activeWithoutAI?: number
  /** Processos criados pelo Projeto IA: total e quantos seguem ativos. */
  ai?: { total: number; active: number }
  onPick: (patch: Partial<ProcessFilters>) => void
}

const box: React.CSSProperties = { flex: '1 1 140px', textAlign: 'left', padding: '10px 14px', border: '1px solid #cfd8e6', borderRadius: 10, background: '#fff', color: '#14213d', cursor: 'pointer', font: 'inherit' }

export function SummaryStrip({ active, finalized, activeWithoutAI, ai, onPick }: Props) {
  const items = [
    { label: 'Total de processos', value: active + finalized, patch: { view: 'Ambos' }, hint: 'Todos os processos abertos na base (ativos + finalizados). Clique para ver todos na tabela' },
    { label: 'Ativos', value: active, patch: { view: 'Ativos' } },
    ...(activeWithoutAI === undefined ? [] : [{ label: 'Ativos sem a IA', value: activeWithoutAI, patch: null }]),
    ...(ai ? [{ label: 'Criados com a IA', value: ai.total, sub: `${ai.active.toLocaleString('pt-BR')} ativos`, patch: null, hint: 'Processos criados pela IA (assunto “PROJETO IA”; sem a coluna Assunto, os do Projeto IA de 2025 em diante), em todas as fases, e quantos ainda estão ativos' }] : []),
    { label: 'Finalizados', value: finalized, patch: { view: 'Finalizados' } }
  ] as { label: string; value: number; sub?: string; hint?: string; patch: Partial<ProcessFilters> | null }[]
  return <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '0 0 16px' }} aria-label='Resumo geral'>
    {items.map((item) => <button key={item.label} style={{ ...box, cursor: item.patch ? 'pointer' : 'default' }} title={item.hint ?? (item.patch ? 'Filtrar a tabela' : 'Ativos de todos os fiscais, exceto os criados pela IA (Projeto IA, de 2025 em diante)')} onClick={() => item.patch && onPick(item.patch)}>
      <small style={{ display: 'block', opacity: .7 }}>{item.label}</small><strong style={{ fontSize: 24 }}>{item.value.toLocaleString('pt-BR')}</strong>{item.sub && <small style={{ display: 'block', marginTop: 2, color: '#13834f', fontWeight: 700 }}>{item.sub}</small>}
    </button>)}
  </div>
}

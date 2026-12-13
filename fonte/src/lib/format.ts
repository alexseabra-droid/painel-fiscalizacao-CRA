import type { ProcessRow } from './processData'

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function formatPercent(value: number) {
  return `${(value * 100).toFixed(1).replace('.', ',')}%`
}

export function monthLabel(month: string) {
  const [year, value] = month.split('-').map(Number)
  return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date(year, value - 1, 1))
}

/** Ano do processo: sufixo "/AAAA" do número; senão, ano do último andamento. */
export function processYear(row: ProcessRow) {
  return (row.processNumber.match(/\/(\d{4})(?:-\d{1,2})?$/)?.[1]) || (row.latestDate ? String(row.latestDate.getFullYear()) : 'Sem ano')
}

export const signed = (n: number) => (n > 0 ? `+${n}` : String(n))

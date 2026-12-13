import type { RawRow } from './processData'

/** Linhas dos processos de um ano (sufixo /AAAA do número do processo). Permite trocar o ano sem recarregar a base. */
export const rowsOfYear = (rows: RawRow[], year: string) => rows.filter((row) => row.numeroProcesso.endsWith(`/${year}`))

import { ParsePreview, parseFile, RawRow } from './processData'

export type ParsedState = { rows: RawRow[]; extras: Record<string, string[]>; previews: ParsePreview[] }
export const emptyParsed: ParsedState = { rows: [], extras: {}, previews: [] }

export type LoadOutcome = { files: File[]; parsed: ParsedState; errors: string[] }

/** Lê e funde várias planilhas; arquivos com erro são ignorados e reportados em `errors`. */
export async function loadFiles(files: File[]): Promise<LoadOutcome> {
  const results = await Promise.allSettled(files.map((file) => parseFile(file)))
  const ok: { file: File; value: Awaited<ReturnType<typeof parseFile>> }[] = []
  const errors: string[] = []
  results.forEach((entry, index) => {
    if (entry.status === 'fulfilled') ok.push({ file: files[index], value: entry.value })
    else errors.push(entry.reason instanceof Error ? entry.reason.message : `Não foi possível ler ${files[index].name}.`)
  })
  // Andamento repetido entre planilhas diferentes (exportação nova incluída sem remover a antiga) entra uma vez só.
  // Repetições dentro da mesma planilha ficam como estão.
  const seen = new Map<string, string>()
  let duplicated = 0
  const rows = ok.flatMap(({ file, value }) => value.rows.filter((row) => {
    const key = `${row.numeroProcesso}|${row.andamento}|${row.dataAndamento?.getTime() ?? ''}`
    const owner = seen.get(key)
    if (owner && owner !== file.name) { duplicated += 1; return false }
    if (!owner) seen.set(key, file.name)
    return true
  }))
  if (duplicated) errors.push(`${duplicated.toLocaleString('pt-BR')} andamentos apareciam em mais de uma planilha e foram contados uma vez só. Se uma das planilhas é uma exportação antiga, pode removê-la na aba Bases.`)
  const extras = ok.reduce<Record<string, string[]>>((acc, { value }) => {
    Object.entries(value.extraMotives).forEach(([key, motives]) => { acc[key] = [...new Set([...(acc[key] || []), ...motives])] })
    return acc
  }, {})
  return { files: ok.map(({ file }) => file), parsed: { rows, extras, previews: ok.map(({ value }) => value.preview) }, errors }
}

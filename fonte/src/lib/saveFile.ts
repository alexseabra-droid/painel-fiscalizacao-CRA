/**
 * Salvamento de arquivos. Dentro de uma página publicada, só o recurso "downloads" funciona (download direto é bloqueado);
 * a página pode mostrar o resultado, nunca por alert() (a página publicada não exibe alertas).
 */
export type SaveResult = { ok: boolean; message: string }
type DownloadsApi = { save: (r: { filename: string; data: Blob | ArrayBuffer | string }) => Promise<unknown> }
type ClaudeRuntime = { use?: (name: string) => Promise<unknown> }

const listeners = new Set<(r: SaveResult) => void>()
/** Quem quiser mostrar o resultado de qualquer download (ex.: faixa de aviso) assina aqui. */
export const onSaveResult = (cb: (r: SaveResult) => void) => { listeners.add(cb); return () => { listeners.delete(cb) } }
const emit = (r: SaveResult) => { listeners.forEach((l) => l(r)); return r }

export function describeSaveError(code: string | undefined): string {
  switch (code) {
    case 'declined': return 'Download cancelado.'
    case 'host_unavailable': return 'Este aplicativo não consegue salvar arquivos. Abra o Painel da Fiscalização CRA no navegador do celular ou no computador para baixar.'
    case 'too_large': return 'O arquivo é grande demais para salvar por aqui. Tente baixar um arquivo individual.'
    case 'rate_limited': return 'Já existe um download aguardando confirmação. Confirme ou cancele e tente de novo.'
    case 'rejected_extension': case 'extension_not_enabled': return 'Este tipo de arquivo não pode ser salvo nesta visualização.'
    default: return 'O download não está disponível nesta visualização. Abra o Painel da Fiscalização CRA no navegador do computador para baixar' + (code ? ` (código: ${code}).` : '.')
  }
}

/** Nível de acesso sem permissão de baixar (outros CRAs): todo download passa por saveFile e é recusado aqui. */
let exportBlocked = false
export const setExportBlocked = (v: boolean) => { exportBlocked = v }
export async function saveFile(filename: string, data: Blob | ArrayBuffer): Promise<SaveResult> {
  if (exportBlocked) return emit({ ok: false, message: 'Seu nível de acesso não permite baixar arquivos. Você pode consultar e copiar os dados na tela.' })
  // O recurso é consultado a cada clique: ele pode não existir no momento em que a página carrega.
  const runtime = typeof window === 'undefined' ? undefined : (window as unknown as { claude?: ClaudeRuntime }).claude
  if (runtime?.use) {
    let downloads: DownloadsApi | null = null
    try { downloads = ((await runtime.use('downloads')) as DownloadsApi | null) ?? null } catch { downloads = null }
    if (!downloads) return emit({ ok: false, message: describeSaveError('unavailable') })
    try {
      await downloads.save({ filename, data })
      return emit({ ok: true, message: `Arquivo enviado para salvar: ${filename}.` })
    } catch (error) {
      const code = (error as { code?: string })?.code
      return emit({ ok: false, message: describeSaveError(code) })
    }
  }
  // Fora do Claude (uso local do projeto): download normal do navegador.
  const blob = data instanceof Blob ? data : new Blob([data])
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url; anchor.download = filename; anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 500)
  return emit({ ok: true, message: `Download iniciado: ${filename}.` })
}

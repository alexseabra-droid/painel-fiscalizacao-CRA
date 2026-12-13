type UserApi = { isOwner: () => Promise<boolean>; canEdit: () => Promise<boolean> }

/**
 * Relatórios (downloads, PPTX e resumo do celular) só para o dono da página e para quem ele autorizou como editor.
 * Fora do Claude (uso local do projeto) não há controle de acesso: libera. Dentro do Claude, na dúvida, bloqueia.
 * Observação: é controle de tela. Todo visitante recebe o mesmo HTML; a proteção real é compartilhar a página só com quem deve ver.
 */
export async function canAccessReports(): Promise<boolean> {
  const runtime = typeof window === 'undefined' ? undefined : (window as unknown as { claude?: { use?: (name: string) => Promise<unknown> } }).claude
  if (!runtime?.use) return true
  try {
    const user = (await runtime.use('user')) as UserApi | null
    if (!user) return false
    return Boolean(await user.isOwner()) || Boolean(await user.canEdit())
  } catch { return false }
}

import type { RawRow } from './processData'

/**
 * Modo demonstração (pedido de 11/12/2026, só o dono do painel): carrega uma base FICTÍCIA gerada aqui para mostrar as telas a
 * outras pessoas sem carregar planilhas. Nada de dado real: fiscais, empresas, CNPJ e números são inventados.
 * Enquanto ativo: não grava nada (bases, recebimentos, registros, cobrança, resumo do celular) e os relatórios guardados no
 * navegador (recebimentos, registros, cobrança) não são lidos, para nenhum dado real aparecer misturado.
 */
let on = false
export const isDemo = () => on
export const setDemo = (v: boolean) => { on = v }
/** Abas que dependem de relatórios reais guardados no navegador: ficam fora da demonstração. */
export const DEMO_HIDDEN = ['bases', 'pagas', 'cobranca', 'inad', 'registro', 'outras', 'diario']

export const DEMO_FISCAIS = ['ANA PAULA EXEMPLO', 'BRUNO FICTÍCIO SANTOS', 'CARLA DEMONSTRAÇÃO LIMA']
const CIDADES = ['Salvador', 'Salvador', 'Salvador', 'Feira de Santana', 'Vitória da Conquista', 'Camaçari', 'Lauro de Freitas', 'Itabuna', 'Ilhéus', 'Juazeiro', 'Barreiras', 'Porto Seguro']
const MOTIVOS: [string, number][] = [['FALTA DE REGISTRO DE PESSOA JURÍDICA', 60], ['FALTA DE ADMINISTRADOR RESPONSÁVEL TÉCNICO', 22], ['FALTA DE REGISTRO DE PESSOA FÍSICA', 12], ['INADIMPLÊNCIA', 4], ['EMBARAÇO À FISCALIZAÇÃO', 2]]

const A = {
  abertura: 'FISC - TERMO DE ABERTURA', intimacao: 'FISC - INTIMAÇÃO', oficioPJ: 'FISC - OFICIO FALTA DE REGISTRO NO SEI', ar: 'FISC - AR ONLINE ENTREGUE',
  aiPJ: 'FISC - AI - FALTA DE REGISTRO - PJ', aiRT: 'FISC - AI - FALTA DE RESPONSÁVEL TÉCNICO', folha: 'FISC - FOLHA DE INFORMAÇÕES PELO SEI', diligencia: 'FISC - PAF TRAMITADO PARA DILIGÊNCIA',
  parecer: 'FISC - PARECER DO CONSELHEIRO RELATOR NO SEI', recursoCFA: 'FISC - OFÍCIO RECURSO AO CFA', debito: 'FISC - NOTIFICAÇÃO DÉBITO 1', ci: 'FISC - ENVIADA CI AO FINANCEIRO',
  plenaria: 'FISC - DELIBERAÇÃO DE PLENÁRIA NO SEI', julgado: 'FISC - JULGADO PLENÁRIA CRA/BA', arquivado: 'FISC - ARQUIVADO', enviada: 'FISC - CORRESPONDÊNCIA ENVIADA', devolucao: 'FISC- DEVOLUÇÃO DE CORRESPONDÊNCIA'
}
/** Trajetórias típicas (o processo para num ponto aleatório: em andamento) ou vai até o fim. */
const CAMINHOS: { w: number; s: string[]; full?: number }[] = [
  { w: 30, s: [A.abertura, A.intimacao, A.ar, A.folha, A.arquivado], full: 0.75 },
  { w: 26, s: [A.abertura, A.oficioPJ, A.ar, A.aiPJ, A.ar, A.folha, A.diligencia, A.parecer, A.recursoCFA, A.ar, A.debito, A.ar, A.ci, A.arquivado], full: 0.3 },
  { w: 14, s: [A.abertura, A.intimacao, A.ar, A.aiRT, A.ar, A.folha, A.parecer, A.recursoCFA, A.ar, A.debito], full: 0.35 },
  { w: 12, s: [A.abertura, A.intimacao, A.enviada, A.devolucao, A.arquivado], full: 0.85 },
  { w: 10, s: [A.abertura, A.folha, A.diligencia, A.plenaria, A.julgado, A.arquivado], full: 0.6 },
  { w: 8, s: [A.abertura, A.intimacao, A.ar], full: 1 }
]

/** Gerador pseudoaleatório com semente fixa: a demonstração mostra sempre os mesmos números. */
function rng(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 } }
const pick = <T,>(r: () => number, list: [T, number][]) => { const tot = list.reduce((a, x) => a + x[1], 0); let x = r() * tot; for (const [v, w] of list) { if ((x -= w) < 0) return v } return list[0][0] }
const cnpj = (i: number) => { const b = String(90000000 + i).padStart(8, '0'); return `${b.slice(0, 2)}.${b.slice(2, 5)}.${b.slice(5, 8)}/0001-${String(i % 97).padStart(2, '0')}` }
const DAY = 86400000

/** Base fictícia: processos de (ano − 2) até hoje, 3 fiscais, trajetórias e motivos com proporções parecidas com as reais. */
export function demoBase(today = new Date()): { rows: RawRow[]; extras: Record<string, string[]> } {
  const r = rng(20261211), rows: RawRow[] = [], extras: Record<string, string[]> = {}
  const year = today.getFullYear(), counters: Record<number, number> = {}
  let empresa = 0
  for (const y of [year - 2, year - 1, year]) {
    const total = y === year ? 840 : 520
    for (let k = 0; k < total; k++) {
      const start = new Date(y, 0, 2).getTime() + Math.floor(r() * ((y === year ? today.getTime() - 20 * DAY : new Date(y, 11, 20).getTime()) - new Date(y, 0, 2).getTime()))
      if (start > today.getTime()) continue
      counters[y] = (counters[y] || 0) + 1
      const number = `${String(counters[y]).padStart(5, '0')}/${y}`
      const fiscal = DEMO_FISCAIS[Math.floor(r() * DEMO_FISCAIS.length)]
      let motivo = pick(r, MOTIVOS)
      const path = pick(r, CAMINHOS.map((c) => [c, c.w] as [typeof c, number]))
      if (path.s.includes(A.aiRT)) motivo = 'FALTA DE ADMINISTRADOR RESPONSÁVEL TÉCNICO'
      if (path.s.includes(A.oficioPJ)) motivo = 'FALTA DE REGISTRO DE PESSOA JURÍDICA'
      const pf = motivo.includes('FÍSICA')
      const steps = r() < (path.full ?? 0.5) ? path.s.length : 1 + Math.floor(r() * (path.s.length - 1))
      const cidade = CIDADES[Math.floor(r() * CIDADES.length)]
      empresa++
      const nome = pf ? `PESSOA FICTÍCIA ${String(empresa).padStart(4, '0')}` : `EMPRESA EXEMPLO ${String(empresa).padStart(4, '0')} LTDA`
      const doc = pf ? '' : cnpj(empresa)
      let t = start
      for (let i = 0; i < steps; i++) {
        if (i) t += (4 + Math.floor(r() * 35)) * DAY
        if (t > today.getTime()) break
        rows.push({ numeroProcesso: number, nomeFiscal: fiscal, nomeFiscalizado: nome, numeroCNPJ: doc, andamento: path.s[i], dataAndamento: new Date(t), cidade, motivoFiscalizacao: motivo, sourceFile: 'Demonstração (dados fictícios)', sourceSheet: 'Demonstração', sourceRow: rows.length + 2 })
      }
      extras[number] = [motivo]
    }
  }
  return { rows, extras }
}

/** Mensagem de e-mail para compartilhar a demonstração (sem nenhum dado real; só o endereço do painel). */
export function demoMailto(site: string, sigla: string, to = ''): string {
  const subject = `Demonstração do Painel da Fiscalização ${sigla}`
  const body = `Olá,\n\nGostaria de apresentar o Painel da Fiscalização ${sigla}: visão geral dos processos, metas dos fiscais, motivos, panorama dos processos e relatórios, tudo em um só lugar.\n\nA demonstração usa dados fictícios (fiscais, empresas e números inventados), sem nenhuma informação real.\n\nEndereço do painel: ${site}\n\nO acesso é por convite. Se quiser ver ao vivo, é só me avisar e agendamos uma apresentação.\n\nAtenciosamente.`
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

/** Destinatário do e-mail da demonstração: guardado no banco do painel (documento só do dono), fora do código público. */
export const DEMO_DOC = 'cadastro/demo'
export const validEmail = (e: string) => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(e.trim())
export async function loadDemoEmail(): Promise<string> {
  try { const { readOwnerDoc } = await import('./acesso'); const d = await readOwnerDoc(DEMO_DOC); return typeof d?.email === 'string' && validEmail(d.email) ? d.email.trim() : '' } catch { return '' }
}
export async function saveDemoEmail(email: string): Promise<boolean> {
  try { const { writeOwnerDoc } = await import('./acesso'); return await writeOwnerDoc(DEMO_DOC, { email: email.trim() }) } catch { return false }
}

import type { RawRow } from './processData'
import type { DiarioEntry } from './diario'

/**
 * Modo demonstração (pedido de 11/12/2026, só o dono do painel): carrega uma base FICTÍCIA gerada aqui para mostrar as telas a
 * outras pessoas sem carregar planilhas. Nada de dado real: fiscais, empresas, CNPJ e números são inventados.
 * Enquanto ativo: não grava nada (bases, recebimentos, registros, cobrança, resumo do celular) e os relatórios guardados no
 * navegador (recebimentos, registros, cobrança) não são lidos, para nenhum dado real aparecer misturado.
 */
let on = false
export const isDemo = () => on
export const setDemo = (v: boolean) => { on = v }
/** Só o Diário de bordo (anotações pessoais do dono) fica fora da demonstração; as demais abas usam relatórios FICTÍCIOS gerados aqui. */
export const DEMO_HIDDEN: string[] = []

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
export function demoBase(now = new Date()): { rows: RawRow[]; extras: Record<string, string[]> } {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()) // sempre os mesmos números no mesmo dia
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

/** Recebimentos, registros de PJ e cobrança FICTÍCIOS, ligados pelo CNPJ às empresas inventadas da base de demonstração (mesma semente: sempre os mesmos números). */
export type DemoFinance = {
  payments: { cnpj: string; name: string; date: string; valor: number; tipo: string; exercicio: string; parcela: string; forma: string }[]
  registros: { cnpj: string; name: string; number: string; inscricao: string; requerimento: string; tipo: string; situacao: string; cidade: string; rts?: string[] }[]
  cobranca: { text: string; date: string; value: number }[]
}
let finCache: { key: string; v: DemoFinance } | null = null
const isoD = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export function demoFinance(input = new Date()): DemoFinance {
  const today = new Date(input.getFullYear(), input.getMonth(), input.getDate())
  const key = isoD(today.getTime()); if (finCache?.key === key) return finCache.v
  const base = demoBase(today), r = rng(7311), now = today.getTime()
  const byProc = new Map<string, typeof base.rows>()
  for (const row of base.rows) { const l = byProc.get(row.numeroProcesso) || []; l.push(row); byProc.set(row.numeroProcesso, l) }
  const payments: DemoFinance['payments'] = [], registros: DemoFinance['registros'] = []
  const seen = new Set<string>(), TIPOS_MULTA = ['Multa Falta de Registro Pessoa Jurídica', 'Multa Falta do Administrador Responsável Técnico', 'Multa por Inadimplência']
  let reg = 0
  for (const [, list] of byProc) {
    const f = list[0]; if (!f.numeroCNPJ || seen.has(f.numeroCNPJ)) continue; seen.add(f.numeroCNPJ)
    const cnpjD = f.numeroCNPJ.replace(/\D/g, ''), name = String(f.nomeFiscalizado), t0 = list[0].dataAndamento!.getTime()
    const ai = list.find((x) => String(x.andamento).includes('FISC - AI'))
    if (ai && r() < 0.42) { // multa paga (à vista, boleto parcelado ou cartão)
      const t = ai.dataAndamento!.getTime(), tipo = String(f.motivoFiscalizacao).includes('RESPONSÁVEL') ? TIPOS_MULTA[1] : String(f.motivoFiscalizacao).includes('INADIMPL') ? TIPOS_MULTA[2] : TIPOS_MULTA[0]
      const valor = Math.round((1500 + r() * 7500) * 100) / 100, card = r() < 0.35, n = r() < 0.5 ? 1 : [3, 6, 10][Math.floor(r() * 3)]
      const done = card ? n : Math.min(n, 1 + Math.floor(r() * n))
      for (let k = 1; k <= done; k++) { const dt = t + (25 + Math.floor(r() * 60) + (k - 1) * 30) * DAY; if (dt > now) break; payments.push({ cnpj: cnpjD, name, date: isoD(dt), valor: Math.round((valor / n) * 100) / 100, tipo, exercicio: String(new Date(t).getFullYear()), parcela: `${k}/${n}`, forma: card ? 'Cartão de crédito' : 'Boleto' }) }
    }
    if (r() < 0.45) { // anuidade PJ (Inadimplência PJ)
      const dt = t0 + (10 + Math.floor(r() * 120)) * DAY
      if (dt <= now) payments.push({ cnpj: cnpjD, name, date: isoD(dt), valor: Math.round((900 + r() * 2600) * 100) / 100, tipo: 'Anuidade Pessoa Jurídica', exercicio: String(new Date(t0).getFullYear()), parcela: '1/1', forma: r() < 0.5 ? 'Boleto' : 'PIX' })
    }
    if (ai && String(f.motivoFiscalizacao).includes('RESPONSÁVEL') && r() < 0.45) { // PJ que apresentou o responsável técnico logo depois do AI (dentro do prazo)
      const dt = ai.dataAndamento!.getTime() + (2 + Math.floor(r() * 9)) * DAY
      if (dt <= now) { reg++; registros.push({ cnpj: cnpjD, name, number: `DEMO-${String(reg).padStart(4, '0')}`, inscricao: isoD(t0 - 400 * DAY), requerimento: isoD(t0 - 400 * DAY), tipo: 'Principal', situacao: 'Ativo', cidade: String(f.cidade), rts: [isoD(dt)] }) }
    }
    if (String(f.motivoFiscalizacao).includes('REGISTRO DE PESSOA JURÍDICA') && r() < 0.32) { // PJ que se registrou depois do processo
      const dt = t0 + (20 + Math.floor(r() * 160)) * DAY
      if (dt <= now) { reg++; registros.push({ cnpj: cnpjD, name, number: `DEMO-${String(reg).padStart(4, '0')}`, inscricao: isoD(dt + 6 * DAY), requerimento: isoD(dt), tipo: r() < 0.88 ? 'Principal' : 'Secundário', situacao: 'Ativo', cidade: String(f.cidade) }) }
    }
  }
  for (let i = 0; i < 90; i++) { // PJ registradas que não vieram da fiscalização
    const dt = now - Math.floor(r() * 700) * DAY, id = 95000000 + i
    registros.push({ cnpj: cnpj(id).replace(/\D/g, ''), name: `EMPRESA SEM PROCESSO ${String(i + 1).padStart(3, '0')} LTDA`, number: `DEMO-X${String(i + 1).padStart(3, '0')}`, inscricao: isoD(dt), requerimento: isoD(dt - 5 * DAY), tipo: 'Principal', situacao: 'Ativo', cidade: CIDADES[i % CIDADES.length] })
  }
  payments.sort((a, b) => a.date.localeCompare(b.date))
  const cobranca: DemoFinance['cobranca'] = []
  const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
  let ci = 0; const y = today.getFullYear()
  for (const yy of [y - 2, y - 1, y]) for (let m = 0; m < 12; m++) {
    const dt = new Date(yy, m, 8 + Math.floor(r() * 18)); if (dt.getTime() > now) break
    ci += 1 + Math.floor(r() * 4)
    const br = `${String(dt.getDate()).padStart(2, '0')}/${String(m + 1).padStart(2, '0')}/${yy}`
    cobranca.push({ text: `CI Nº. ${ci} - ${MESES[m]} ${yy} - enviado em ${br}`, date: isoD(dt.getTime()), value: Math.round((90000 + r() * 210000) * 100) / 100 })
  }
  const v = { payments, registros, cobranca }; finCache = { key, v }; return v
}

/** Diário de bordo FICTÍCIO (só na demonstração): relatos inventados, para mostrar como o registro funciona. */
export function demoDiario(today = new Date()): DiarioEntry[] {
  const iso = (back: number) => { const d = new Date(today.getTime() - back * DAY); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
  const mk = (i: number, back: number, text: string, categoria: string, metas: string[], gravidade: DiarioEntry['gravidade'], extra: Partial<DiarioEntry> = {}): DiarioEntry =>
    ({ id: `demo-${i}`, date: iso(back), text, categoria, metas, gravidade, status: 'aberto', via: i % 2 ? 'voz' : 'digitado', criadoEm: iso(back) + 'T12:00:00.000Z', atualizadoEm: iso(back) + 'T12:00:00.000Z', ...extra })
  return [
    mk(1, 2, 'Sistema de andamentos instável desde segunda: os fiscais não conseguiram lançar o Auto de Infração de vários processos.', 'Sistema (SISCAF / SisDoc)', ['Meta 2', 'Geral'], 'alta'),
    mk(2, 6, 'Um fiscal de licença por 15 dias; os processos dele ficaram sem movimentação e vão atrasar o prazo da notificação.', 'Equipe / pessoal', ['Meta 1'], 'media'),
    mk(3, 9, 'Cinco processos parados no Jurídico aguardando parecer; sem retorno há mais de 30 dias.', 'Jurídico / CFA', ['Meta 3'], 'media'),
    mk(4, 14, 'Muitas correspondências devolvidas pelos Correios: endereços desatualizados atrasam as intimações.', 'Prazos / correspondência (AR)', ['Meta 4'], 'baixa'),
    mk(5, 21, 'Fora do ar o acesso ao SISCAF por dois dias.', 'Sistema (SISCAF / SisDoc)', ['Geral'], 'alta', { status: 'resolvido', resolvidoEm: iso(19), solucao: 'Acesso restabelecido pelo suporte; os lançamentos atrasados foram feitos no dia seguinte.' }),
    mk(6, 33, 'Divergência na base de processos: números duplicados entre duas planilhas.', 'Dados / base de processos', ['Geral'], 'baixa', { status: 'resolvido', resolvidoEm: iso(30), solucao: 'Planilha corrigida e carregada novamente.' })
  ]
}

/**
 * Prazo dos documentos (regra do coordenador, 13/12/2026): 10 dias corridos a contar do 1º dia útil depois do recebimento do AR.
 * O INÍCIO do prazo pula sábado, domingo e feriado nacional (AR entregue na sexta: o prazo começa na segunda); o dia do início
 * é o dia 1, e a contagem seguinte é corrida (fim de semana e feriado contam). Sem AR recebido, vale o cálculo antigo (data do andamento + 13 dias).
 */
/** Regra do AR (13/12/2026): vale SÓ para o vencimento exibido (data limite e vencido). Fase, Ofício → Débito e finalização seguem andamento + 13 dias. */
export const USAR_PRAZO_AR = true
export const PRAZO_DIAS = 10
export const PRAZO_ANTIGO_DIAS = 13

const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const addD = (d: Date, n: number) => { const r = day(d); r.setDate(r.getDate() + n); return r }
const key = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`

/** Domingo de Páscoa (algoritmo gregoriano anônimo). */
export function easter(year: number): Date {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31), dd = ((h + l - 7 * m + 114) % 31) + 1
  return new Date(year, month - 1, dd)
}

/** Feriados NACIONAIS: Confraternização, Sexta-feira Santa, Tiradentes, Trabalho, Independência, Padroeira, Finados, República, Consciência Negra (desde 2024) e Natal. Carnaval e Corpus Christi são ponto facultativo: não entram. */
export function nationalHolidays(year: number): Date[] {
  const fixed: [number, number][] = [[1, 1], [4, 21], [5, 1], [9, 7], [10, 12], [11, 2], [11, 15], [12, 25]]
  if (year >= 2024) fixed.push([11, 20])
  return [...fixed.map(([m, d]) => new Date(year, m - 1, d)), addD(easter(year), -2)]
}
export const isNationalHoliday = (d: Date) => nationalHolidays(d.getFullYear()).some((h) => key(h) === key(d))
export const isBusinessDay = (d: Date) => d.getDay() !== 0 && d.getDay() !== 6 && !isNationalHoliday(d)

/** Primeiro dia útil DEPOIS da data (o dia do recebimento não conta). */
export function nextBusinessDay(d: Date): Date {
  let r = addD(d, 1)
  while (!isBusinessDay(r)) r = addD(r, 1)
  return r
}
/** Início do prazo (1º dia útil depois do recebimento). */
export const prazoInicio = nextBusinessDay
/** Último dia do prazo: o dia do início é o dia 1; 10 dias corridos. */
export const prazoFim = (recebimento: Date): Date => addD(nextBusinessDay(recebimento), PRAZO_DIAS - 1)

/** Andamentos que mostram o AR RECEBIDO (entregue/lido/juntado). Enviado, com erro, devolvido e reenvio não começam o prazo. */
export function isArRecebido(status: string): boolean {
  const u = status.toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  if (/DEVOLUC|REENVIO|COM ERRO|ENVIAD/.test(u)) return false
  return ['AR ONLINE ENTREGUE', 'AR RECEBIDO', 'RECEBIMENTO DO AR', 'AR LIDO', 'A.R. LIDO', 'JUNTADA DE AR'].some((n) => u.includes(n))
}

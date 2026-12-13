import { BASE_TESTE } from './base-teste'
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { computeInad, parseReceipts } from '../recebimentos'
import { parseFile } from '../processData'

describe.skipIf(!existsSync('/tmp/receb.xlsx') || !existsSync(BASE_TESTE))('recebimentos', () => {
  it('lê a planilha e cruza com inadimplência PJ', async () => {
    const buf = readFileSync('/tmp/receb.xlsx'); const rc = parseReceipts(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, 'r.xlsx')
    expect(rc.payments.length).toBeGreaterThan(0); expect(rc.generatedAt).toMatch(/\d{2}\/\d{2}\/\d{4}/)
    const p = await parseFile(new File([readFileSync(BASE_TESTE)], 'a.xlsx')); const rows = p.rows, extras = p.extraMotives
    const d = computeInad(rows, extras, rc.payments)
    console.log(JSON.stringify(d.totals), d.records.length)
    expect(d.totals.inspected).toBeGreaterThan(0); expect(d.totals.paid).toBeLessThanOrEqual(d.totals.inspected)
    // só pagamentos na data de abertura ou depois
    const iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
    for (const r of d.records) for (const pay of r.payments) expect(!r.opened || pay.date >= iso(r.opened)).toBe(true)
  }, 120000)
})

import { it as it2 } from 'vitest'
it2('distribuição por ano', async () => {
  if (!existsSync('/tmp/receb.xlsx') || !existsSync(BASE_TESTE)) return
  const buf = readFileSync('/tmp/receb.xlsx'); const rc = parseReceipts(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, 'r.xlsx')
  const p = await parseFile(new File([readFileSync(BASE_TESTE)], 'a.xlsx'))
  const d = computeInad(p.rows, p.extraMotives, rc.payments); const m: Record<string, number[]> = {}
  for (const r of d.records) { const y = String(r.opened?.getFullYear()); (m[y] ||= [0, 0]); m[y][0]++; if (r.paidCount) m[y][1]++ }
  expect(Object.keys(m).length).toBeGreaterThan(0)
}, 120000)

import { it as it3 } from 'vitest'
import { buildInadDeck } from '../inadDeck'
it3('gera os slides da inadimplência PJ', async () => {
  if (!existsSync('/tmp/receb.xlsx') || !existsSync(BASE_TESTE)) return
  const buf = readFileSync('/tmp/receb.xlsx'); const rc = parseReceipts(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, 'r.xlsx')
  const p = await parseFile(new File([readFileSync(BASE_TESTE)], 'a.xlsx'))
  const d = computeInad(p.rows, p.extraMotives, rc.payments); const all = { ...d, records: d.records.filter((r) => r.opened?.getFullYear() === 2026) }
  const { summarizeInad } = await import('../recebimentos')
  const out = await buildInadDeck(summarizeInad(all.records), rc, { year: 2026 })
  expect(out.byteLength).toBeGreaterThan(20000)
}, 120000)

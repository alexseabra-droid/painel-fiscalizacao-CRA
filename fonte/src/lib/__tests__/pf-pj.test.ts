import { existsSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { PF_MOTIVE } from "../config"
import { ALL_PERSONS, defaultFilters, filterProcesses } from "../filters"
import { buildDataset, parseFile, personTypeFromDocument } from "../processData"

describe("PF/PJ", () => {
  it("CPF = PF, CNPJ = PJ", () => {
    expect(personTypeFromDocument("529.982.247-25")).toBe("PF")
    expect(personTypeFromDocument("64871231534")).toBe("PF")
    expect(personTypeFromDocument("11.222.333/0001-81")).toBe("PJ")
    expect(personTypeFromDocument("")).toBe("Indefinido")
    expect(personTypeFromDocument("123")).toBe("Indefinido")
  })
  const base = (n: number) => `bases-referencia/AcompanhamentodeEtapasdeProcessos(${n}).xlsx`
  it.skipIf(!existsSync(base(58)))("todo processo PF tem motivo Falta de Registro Profissional; filtro separa PF e PJ", async () => {
    for (const [n, pf, total] of [[59, 40, 358], [58, 94, 1089]] as const) {
      const p = await parseFile(new File([readFileSync(base(n))], "b.xlsx"))
      const r = buildDataset(p.rows, p.extraMotives, new Date(2026, 11, 1))
      const all = r.allProcesses.length ? r.reports.flatMap((x) => x.processes) : []
      expect(all).toHaveLength(total)
      const f = (person: string) => filterProcesses(all, { ...defaultFilters, person })
      expect(f("PF")).toHaveLength(pf)
      expect(f("PJ")).toHaveLength(total - pf)
      expect(f(ALL_PERSONS)).toHaveLength(total)
      expect(f("PF").every((row) => row.motive === PF_MOTIVE)).toBe(true)
      expect(f("PJ").some((row) => row.motive === PF_MOTIVE)).toBe(false)
      for (const rep of r.reports) for (const phase of Object.values(rep.phaseDetails)) for (const d of phase) if (personTypeFromDocument(d.document) === "PF") expect(d.motive).toBe(PF_MOTIVE)
    }
  })
})

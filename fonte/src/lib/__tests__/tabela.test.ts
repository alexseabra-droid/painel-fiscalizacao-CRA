import { describe, expect, it } from "vitest"
import { defaultFilters, DUE_OVERDUE, DUE_SOON, filterProcesses, isDueSoon, paginate, sortProcesses } from "../filters"
import type { ProcessRow } from "../processData"

const hoje = new Date(2026, 11, 1)
const dia = (n: number) => new Date(2026, 11, 1 + n)
const linha = (num: string, due: Date | null, over: Partial<ProcessRow> = {}) => ({
  fiscal: "A", processNumber: num, inspectedName: "X", document: "", motive: "m", currentPhase: "Intimação", currentStatus: "", stageDate: null,
  dueDate: due, latestStatus: "", latestDate: null, overdue: false, arCounts: {}, ...over
}) as unknown as ProcessRow

describe("alerta a vencer", () => {
  it("considera só em andamento, não vencido e dentro de 3 dias", () => {
    expect(isDueSoon(linha("1", dia(0)), hoje)).toBe(true)
    expect(isDueSoon(linha("2", dia(3)), hoje)).toBe(true)
    expect(isDueSoon(linha("3", dia(4)), hoje)).toBe(false)
    expect(isDueSoon(linha("4", dia(-1), { overdue: true }), hoje)).toBe(false)
    expect(isDueSoon(linha("5", dia(1), { currentPhase: "Arquivado" as never }), hoje)).toBe(false)
    expect(isDueSoon(linha("6", null), hoje)).toBe(false)
  })
  it("filtra por prazo", () => {
    const rows = [linha("1", dia(1)), linha("2", dia(10)), linha("3", dia(-2), { overdue: true })]
    expect(filterProcesses(rows, { ...defaultFilters, due: DUE_SOON }, hoje).map((r) => r.processNumber)).toEqual(["1"])
    expect(filterProcesses(rows, { ...defaultFilters, due: DUE_OVERDUE }, hoje).map((r) => r.processNumber)).toEqual(["3"])
  })
})

describe("ordenação e paginação", () => {
  const rows = [linha("B", dia(5)), linha("A", dia(9)), linha("C", null)]
  it("ordena por texto e por data (sem data por último)", () => {
    expect(sortProcesses(rows, "processNumber", "asc").map((r) => r.processNumber)).toEqual(["A", "B", "C"])
    expect(sortProcesses(rows, "dueDate", "asc").map((r) => r.processNumber)).toEqual(["B", "A", "C"])
    expect(sortProcesses(rows, null, "asc")).toBe(rows)
  })
  it("pagina e limita a página", () => {
    const p = paginate(Array.from({ length: 120 }, (_, i) => i), 5, 50)
    expect(p).toMatchObject({ page: 2, pages: 3 })
    expect(p.rows).toHaveLength(20)
  })
})

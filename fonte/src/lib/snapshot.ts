import { computeGlobalMetrics, computeStatusMetrics } from './dashboards'
import { isDueSoon } from './filters'
import { FINAL_PHASES, ProcessingResult } from './processData'

export type FiscalSnap = { active: number; finalized: number; overdue: number }
export type Snapshot = {
  id: string; savedAt: string; files: string[]
  active: number; finalized: number; overdue: number; dueSoon: number; pf: number; pj: number
  fiscals: Record<string, FiscalSnap>
}

/** Totais da carga (ativos, finalizados, vencidos, a vencer, PF/PJ e números por fiscal). */
export function makeSnapshot(result: ProcessingResult, files: string[], now: Date = new Date()): Snapshot {
  const status = computeStatusMetrics(result)
  const fiscals: Record<string, FiscalSnap> = {}
  for (const report of result.reports) {
    const final = report.processes.filter((row) => FINAL_PHASES.includes(row.currentPhase)).length
    fiscals[report.fiscal] = { active: report.processes.length - final, finalized: final + report.metrics.archived, overdue: report.processes.filter((row) => !FINAL_PHASES.includes(row.currentPhase) && row.overdue).length }
  }
  return {
    id: now.toISOString(), savedAt: now.toISOString(), files,
    active: status.active, finalized: status.finalized, overdue: computeGlobalMetrics(result).overdue,
    dueSoon: result.allProcesses.filter((row) => isDueSoon(row)).length,
    pf: result.allProcesses.filter((row) => row.personType === 'PF').length,
    pj: result.allProcesses.filter((row) => row.personType === 'PJ').length, fiscals
  }
}

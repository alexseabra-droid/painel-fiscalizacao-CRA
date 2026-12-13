import * as XLSX from 'xlsx'
import JSZip from 'jszip'
import { jsPDF } from 'jspdf'
import { FiscalReport, formatDate, PHASES, ProcessRow, ProcessingResult, Phase } from './processData'
import { META_RULES } from './config'

export type GeneratedFile = { name: string; blob: Blob; kind: 'individual' | 'consolidated' | 'individual-pdf' | 'consolidated-pdf' | 'zip' }

const colors = {
  navy: '101B34',
  cobalt: '2D5BFF',
  paleBlue: 'EAF0FF',
  green: '198754',
  paleGreen: 'E8F5EE',
  red: 'C62828',
  paleRed: 'FCEBEC',
  ink: '172033',
  muted: '64748B',
  line: 'D8E0EE',
  white: 'FFFFFF'
}

const titleStyle = { font: { bold: true, color: colors.white, sz: 15 }, fill: { fgColor: { rgb: colors.navy } }, alignment: { vertical: 'center' } }
const headerStyle = { font: { bold: true, color: colors.white }, fill: { fgColor: { rgb: colors.cobalt } }, alignment: { horizontal: 'center', vertical: 'center', wrapText: true } }
const labelStyle = { font: { bold: true, color: colors.ink }, fill: { fgColor: { rgb: colors.paleBlue } } }
const bodyStyle = { font: { color: colors.ink }, alignment: { vertical: 'top', wrapText: true } }
const redDateStyle = { font: { bold: true, color: colors.red }, fill: { fgColor: { rgb: colors.paleRed } } }

const PDF_RELATION_PHASES: readonly Phase[] = [
  'Termo de Abertura',
  'Intimação',
  '4a. AI — Falta de Registro PJ',
  '4b. AI — Falta de Responsável Técnico',
  '4c. AI — Inadimplência PJ',
  '4d. AI — Outros Tipos',
  'Folha de Informações',
  'Ofício Recurso ao CFA'
]

function safeFileName(name: string) {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '')
}

function formatPercent(value: number) {
  return `${(value * 100).toFixed(1).replace('.', ',')}%`
}

function formatDocument(value: string) { return value || '—' }

function baseSheet(rows: unknown[][], widths: number[]) {
  const sheet = XLSX.utils.aoa_to_sheet(rows)
  sheet['!cols'] = widths.map((wch) => ({ wch }))
  sheet['!rows'] = [{ hpt: 30 }]
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < rows[r].length; c++) {
      const cell = sheet[XLSX.utils.encode_cell({ r, c })]
      if (!cell) continue
      cell.s = r === 0 ? headerStyle : bodyStyle
    }
  }
  if (rows.length) {
    const end = XLSX.utils.encode_cell({ r: rows.length - 1, c: Math.max(0, widths.length - 1) })
    sheet['!autofilter'] = { ref: `A1:${end}` }
  }
  return sheet
}

function addTitle(sheet: XLSX.WorkSheet, title: string, endColumn: number) {
  sheet['A1'] = { v: title, t: 's', s: titleStyle }
  sheet['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: endColumn - 1 } }]
  sheet['!rows'] = [{ hpt: 32 }]
}

function currentRows(report: FiscalReport) {
  const headers = ['Nome do fiscal', 'Número do processo', 'Nome do fiscalizado', 'CNPJ/CPF', 'Motivos da fiscalização', 'Fase atual', 'Andamento atual', 'Data da fase atual', 'Data limite do prazo', 'Último andamento registrado', 'Data do último andamento', 'Prazo vencido']
  const rows: unknown[][] = [headers]
  for (const row of report.processes) {
    rows.push([row.fiscal, row.processNumber, row.inspectedName || '—', formatDocument(row.document), row.motive, row.currentPhase, row.currentStatus || '—', formatDate(row.stageDate), formatDate(row.dueDate), row.latestStatus || '—', formatDate(row.latestDate), row.overdue ? 'SIM' : 'NÃO'])
  }
  return { rows, headers }
}

function phaseRows(report: FiscalReport, phase: Phase) {
  const headers = ['Número do processo', 'Nome do fiscalizado', 'CNPJ/CPF', 'Motivos da fiscalização', 'Fase', 'Data inicial da fase', 'Data final da fase', 'Fase atual do processo', 'Último andamento da fase', 'Detalhamento de Outras', 'Andamentos da fase']
  const rows: unknown[][] = [headers]
  for (const row of report.phaseDetails[phase]) {
    rows.push([row.processNumber, row.inspectedName || '—', formatDocument(row.document), row.motive, row.phase, formatDate(row.firstDate), formatDate(row.lastDate), row.currentPhase, row.lastPhaseStatus || '—', row.detailedOtherStages || '—', row.phaseStatuses || '—'])
  }
  if (rows.length === 1) rows.push(['Nenhum processo nesta fase para este fiscal.'])
  return { rows, headers }
}

function historyRows(report: FiscalReport) {
  const headers = ['Número do processo', 'Nome do fiscalizado', 'CNPJ/CPF', 'Andamento registrado', 'Data do andamento', 'Fase atribuída', 'Arquivo de origem', 'Aba de origem', 'Linha de origem']
  const rows: unknown[][] = [headers]
  for (const row of report.events) {
    rows.push([row.numeroProcesso, row.nomeFiscalizado || '—', formatDocument(row.numeroCNPJ), row.andamento, formatDate(row.dataAndamento), row.phase, row.sourceFile, row.sourceSheet, row.sourceRow])
  }
  return { rows, headers }
}

function buildIndividualWorkbook(report: FiscalReport, generatedAt: Date) {
  const wb = XLSX.utils.book_new()
  const summaryRows: unknown[][] = [
    ['RELATÓRIO DE ACOMPANHAMENTO DE FISCALIZAÇÃO'],
    ['Fiscal', report.fiscal],
    ['Data-base', formatDate(generatedAt)],
    ['Prazo de referência', '10 dias corridos a contar do 1º dia útil depois do AR recebido (sem AR recebido: data da fase + 13 dias) — número de dias não é exibido nas relações de processos'],
    ...(META_RULES ? [['Meta mínima', formatPercent(report.metrics.targetPercent)]] : []),
    [],
    ['Fase', 'Quantidade de processos atuais'],
    ...PHASES.map((phase) => [phase, report.phaseCounts[phase]]),
    [],
    [META_RULES ? 'INDICADORES DE META' : 'INDICADORES'],
    ['Total de processos', report.metrics.total],
    ['Arquivado', report.metrics.archived],
    ['Notificação de Débito', report.metrics.debtNotice],
    ['Em Grau de Recurso no CFA + Ofício Remessa', report.metrics.appeal],
    ['Saldo líquido (Total − Arquivado − Notificação de Débito − Grau de Recurso + Remessa)', report.metrics.calculationBase],
    ['Percentual concluído', formatPercent(report.metrics.completedPercent)],
    ...(META_RULES ? [['% que falta para atingir a meta de 70%', formatPercent(report.metrics.missingPercent)]] : []),
    [],
    ...(META_RULES ? [] : [['Percentual concluído', '(Arquivado + Notificação de Débito + Grau de Recurso/Remessa) ÷ Total']]),
    ...(!META_RULES ? [] : [['Fórmula aplicada', 'Base = Total − Arquivado − Notificação de Débito − Em Grau de Recurso no CFA + Ofício Remessa; percentual concluído = (Arquivado + Notificação + Grau de Recurso/Remessa) ÷ Total; percentual faltante = máximo(0, 70% − percentual concluído).'],
    ['Regra de prazo', 'A data limite é o 10º dia corrido contado do 1º dia útil depois do AR recebido (o início pula fim de semana e feriado nacional); sem AR recebido, a data da fase atual + 13 dias. Datas vencidas ficam em vermelho, exceto fases encerradas/fora da base da meta.']])
  ]
  const summary = baseSheet(summaryRows, [64, 110, 18])
  addTitle(summary, 'RELATÓRIO DE ACOMPANHAMENTO DE FISCALIZAÇÃO', 2)
  for (const r of [1, 2, 3, 4, 5, 6, 10, 20, 21, 22]) {
    if (summary[`A${r}`]) summary[`A${r}`].s = labelStyle
  }
  if (META_RULES) {
  summary['B5'].s = { font: { bold: true, color: colors.cobalt } }
  summary['B17'].s = { font: { bold: true, color: report.metrics.completedPercent >= report.metrics.targetPercent ? colors.green : colors.red } }
  summary['B18'].s = { font: { bold: true, color: report.metrics.missingPercent ? colors.red : colors.green } }
  }
  XLSX.utils.book_append_sheet(wb, summary, 'Resumo')

  const current = currentRows(report)
  const processSheet = baseSheet(current.rows, [38, 18, 32, 20, 46, 38, 42, 16, 18, 42, 18, 14])
  for (let r = 1; r < current.rows.length; r++) {
    if (report.processes[r - 1]?.overdue) {
      const dueCell = processSheet[XLSX.utils.encode_cell({ r, c: 8 })]
      if (dueCell) dueCell.s = redDateStyle
      const overdueCell = processSheet[XLSX.utils.encode_cell({ r, c: 11 })]
      if (overdueCell) overdueCell.s = redDateStyle
    }
  }
  XLSX.utils.book_append_sheet(wb, processSheet, 'Processos atuais')

  // Por fase (e não por posição): se uma fase for criada, o compilador exige o nome da aba.
  const sheetNames: Record<Phase, string> = {
    'Termo de Abertura': '01 Termo Abertura', 'Intimação': '02 Intimacao', 'Defesa Prévia': '03 Defesa Previa',
    '4a. AI — Falta de Registro PJ': '04a AI Registro PJ', '4b. AI — Falta de Responsável Técnico': '04b AI Resp Tecnico', '4c. AI — Inadimplência PJ': '04c AI Inadimplencia', '4d. AI — Outros Tipos': '04d AI Outros',
    'Folha de Informações': '05 Folha Informacoes', 'Parecer do Conselheiro Relator': '06 Parecer Relator', 'Ofício Recurso ao CFA': '07 Oficio Recurso CFA',
    'Em Grau de Recurso no CFA + Ofício Remessa': '08 Recurso CFA Remessa', 'Notificação de Débito': '09 Notificacao Debito', 'Arquivado': '10 Arquivado',
    'Enviado CI ao Financeiro': '11 Enviado CI Financeiro', 'Outras': '12 Outras'
  }
  PHASES.forEach((phase) => {
    const data = phaseRows(report, phase)
    XLSX.utils.book_append_sheet(wb, baseSheet(data.rows, [18, 32, 20, 46, 38, 18, 18, 38, 42, 50, 50]), sheetNames[phase].slice(0, 31))
  })
  const history = historyRows(report)
  XLSX.utils.book_append_sheet(wb, baseSheet(history.rows, [18, 32, 20, 46, 18, 38, 28, 34, 22, 12]), 'Último andamento')
  return wb
}

function buildConsolidatedWorkbook(result: ProcessingResult) {
  const wb = XLSX.utils.book_new()
  const indexRows: unknown[][] = [
    ['Painel da Fiscalização CRA — índice dos relatórios'],
    ['Gerado em', formatDate(result.generatedAt)],
    [],
    ['Fiscal', 'Processos', 'Arquivado', 'Notificação de Débito', 'Grau de Recurso + Remessa', 'Base do cálculo', 'Percentual concluído', ...(META_RULES ? ['% que falta para meta'] : [])]
  ]
  result.reports.forEach((report) => indexRows.push([report.fiscal, report.metrics.total, report.metrics.archived, report.metrics.debtNotice, report.metrics.appeal, report.metrics.calculationBase, formatPercent(report.metrics.completedPercent), ...(META_RULES ? [formatPercent(report.metrics.missingPercent)] : [])]))
  indexRows.push([], ['Regra', `Base = Total − Arquivado − Notificação de Débito − Em Grau de Recurso no CFA + Ofício Remessa${META_RULES ? '; meta mínima: 70%' : ''}.`])
  const index = baseSheet(indexRows, [44, 14, 14, 22, 26, 18, 22, 24])
  addTitle(index, 'Painel da Fiscalização CRA — índice dos relatórios', 2)
  XLSX.utils.book_append_sheet(wb, index, 'Índice')

  const allHeaders = ['Nome do fiscal', 'Número do processo', 'Nome do fiscalizado', 'CNPJ/CPF', 'Motivos da fiscalização', 'Fase atual', 'Andamento atual', 'Data da fase atual', 'Data limite do prazo', 'Prazo vencido']
  const allRows: unknown[][] = [allHeaders]
  for (const report of result.reports) {
    for (const row of report.processes) allRows.push([row.fiscal, row.processNumber, row.inspectedName || '—', formatDocument(row.document), row.motive, row.currentPhase, row.currentStatus || '—', formatDate(row.stageDate), formatDate(row.dueDate), row.overdue ? 'SIM' : 'NÃO'])
  }
  XLSX.utils.book_append_sheet(wb, baseSheet(allRows, [38, 18, 32, 20, 46, 38, 42, 18, 18, 14, 18, 14, 24, 18, 16]), 'Processos atuais')

  const phaseCountRows: unknown[][] = [['Fase', ...result.reports.map((report) => report.fiscal), 'Total']]
  PHASES.forEach((phase) => phaseCountRows.push([phase, ...result.reports.map((report) => report.phaseCounts[phase]), result.reports.reduce((sum, report) => sum + report.phaseCounts[phase], 0)]))
  XLSX.utils.book_append_sheet(wb, baseSheet(phaseCountRows, [48, ...result.reports.map(() => 34), 14]), 'Fases por fiscal')
  return wb
}

function workbookBlob(workbook: XLSX.WorkBook) {
  const output = XLSX.write(workbook, { bookType: 'xlsx', type: 'array', cellStyles: true, compression: true })
  return new Blob([output], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}

function pdfText(value: unknown) {
  return String(value ?? '—').replace(/\s+/g, ' ').trim() || '—'
}

function buildPdf(report: FiscalReport, generatedAt: Date, consolidated = false, allProcesses: ProcessRow[] = [], consolidatedReports: FiscalReport[] = [report]) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const margin = 12
  let y = 16

  const header = (title: string, subtitle: string) => {
    doc.setFillColor(16, 27, 52)
    doc.rect(0, 0, pageWidth, 25, 'F')
    doc.setTextColor(255, 255, 255)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(16)
    doc.text(title, margin, 11)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.text(subtitle, margin, 18)
    doc.setTextColor(23, 32, 51)
    y = 34
  }

  const ensureSpace = (height: number) => {
    if (y + height > pageHeight - 12) { doc.addPage(); y = 15 }
  }

  const section = (title: string) => {
    ensureSpace(12)
    doc.setFillColor(234, 240, 255)
    doc.rect(margin, y - 5, pageWidth - margin * 2, 8, 'F')
    doc.setTextColor(16, 27, 52)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.text(title, margin + 2, y)
    y += 9
  }

  const table = (headers: string[], rows: string[][], widths: number[], redRows: boolean[] = []) => {
    const lineHeight = 4
    const x0 = margin
    const totalWidth = widths.reduce((sum, width) => sum + width, 0)
    ensureSpace(12)
    doc.setFillColor(45, 91, 255)
    doc.rect(x0, y - 4, totalWidth, 7, 'F')
    doc.setTextColor(255, 255, 255)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7)
    let x = x0
    headers.forEach((headerText, index) => { doc.text(pdfText(headerText), x + 1.5, y, { maxWidth: widths[index] - 3 }); x += widths[index] })
    y += 5
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.5)
    rows.forEach((row, rowIndex) => {
      const wrapped = row.map((value, index) => doc.splitTextToSize(pdfText(value), widths[index] - 3) as string[])
      const height = Math.max(...wrapped.map((lines) => lines.length), 1) * lineHeight + 3
      ensureSpace(height + 2)
      if (Math.floor(y / height) % 2 === 0) { doc.setFillColor(248, 250, 253); doc.rect(x0, y - 4, totalWidth, height, 'F') }
      if (redRows[rowIndex]) doc.setTextColor(198, 40, 40)
      else doc.setTextColor(40, 53, 76)
      x = x0
      wrapped.forEach((lines, index) => { doc.text(lines, x + 1.5, y, { maxWidth: widths[index] - 3 }); x += widths[index] })
      y += height
    })
    y += 4
  }

  const reports = consolidated ? consolidatedReports : [report]
  header(consolidated ? 'Painel da Fiscalização CRA — relatório consolidado' : 'Relatório de acompanhamento de fiscalização', consolidated ? `Gerado em ${formatDate(generatedAt)} · visão geral de todos os fiscais` : `${report.fiscal} · gerado em ${formatDate(generatedAt)}`)

  if (consolidated) {
    section('INDICADORES POR FISCAL')
    table(['Fiscal', 'Processos', 'Arquivado', 'Notif. débito', 'Recurso + remessa', 'Saldo líquido', '% concluído', ...(META_RULES ? ['% faltante'] : [])], reports.map((item) => [item.fiscal, String(item.metrics.total), String(item.metrics.archived), String(item.metrics.debtNotice), String(item.metrics.appeal), String(item.metrics.calculationBase), formatPercent(item.metrics.completedPercent), ...(META_RULES ? [formatPercent(item.metrics.missingPercent)] : [])]), META_RULES ? [57, 18, 18, 22, 28, 20, 23, 21] : [64, 20, 20, 24, 30, 24, 25])
    for (const phase of PDF_RELATION_PHASES) {
      const phaseProcesses = allProcesses.filter((item) => item.currentPhase === phase)
      section(`${phase} · ${phaseProcesses.length} processo(s)`)
      table(['Fiscal', 'Processo', 'Fiscalizado', 'Motivo', 'Data limite', 'Vencido'], phaseProcesses.map((item) => [item.fiscal, item.processNumber, item.inspectedName, item.motive, formatDate(item.dueDate), item.overdue ? 'SIM' : 'NÃO']), [48, 21, 42, 70, 22, 18], phaseProcesses.map((item) => item.overdue))
    }
  } else {
    section(META_RULES ? 'INDICADORES DE META' : 'INDICADORES')
    table(['Indicador', 'Valor'], [['Total de processos', String(report.metrics.total)], ['Arquivado', String(report.metrics.archived)], ['Notificação de Débito', String(report.metrics.debtNotice)], ['Grau de Recurso + Remessa', String(report.metrics.appeal)], ['Base do cálculo', String(report.metrics.calculationBase)], ['Percentual concluído', formatPercent(report.metrics.completedPercent)], ...(META_RULES ? [['% faltante para meta de 70%', formatPercent(report.metrics.missingPercent)]] : [])], [105, 55])
    for (const phase of PDF_RELATION_PHASES) {
      const details = report.phaseDetails[phase]
      section(`${phase} · ${details.length} processo(s)`)
      table(['Processo', 'Fiscalizado', 'Datas da fase', 'Último andamento', 'Detalhamento'], details.map((item) => [item.processNumber, item.inspectedName, `${formatDate(item.firstDate)} a ${formatDate(item.lastDate)}`, item.lastPhaseStatus, item.detailedOtherStages || item.phaseStatuses]), [26, 42, 31, 62, 74])
    }
  }
  doc.setProperties({ title: consolidated ? 'Painel da Fiscalização CRA — Relatório Consolidado' : `Painel da Fiscalização CRA — ${report.fiscal}`, subject: 'Relatórios de fiscalização' })
  return doc.output('blob')
}

export async function buildReports(result: ProcessingResult): Promise<GeneratedFile[]> {
  const files: GeneratedFile[] = []
  const zipEntries: { name: string; blob: Blob }[] = []
  for (const report of result.reports) {
    const name = `Relatorio_Fiscalizacao_${safeFileName(report.fiscal)}.xlsx`
    const blob = workbookBlob(buildIndividualWorkbook(report, result.generatedAt))
    files.push({ name, blob, kind: 'individual' })
    zipEntries.push({ name, blob })
    const pdfName = name.replace(/\.xlsx$/i, '.pdf')
    const pdfBlob = buildPdf(report, result.generatedAt)
    files.push({ name: pdfName, blob: pdfBlob, kind: 'individual-pdf' })
    zipEntries.push({ name: pdfName, blob: pdfBlob })
  }
  const consolidatedName = 'Relatorios_Fiscalizacao_4_Fiscais.xlsx'
  const consolidatedBlob = workbookBlob(buildConsolidatedWorkbook(result))
  files.unshift({ name: consolidatedName, blob: consolidatedBlob, kind: 'consolidated' })
  zipEntries.unshift({ name: consolidatedName, blob: consolidatedBlob })
  const consolidatedPdfName = 'Relatorios_Fiscalizacao_4_Fiscais.pdf'
  const consolidatedPdfBlob = buildPdf(result.reports[0], result.generatedAt, true, result.allProcesses, result.reports)
  files.push({ name: consolidatedPdfName, blob: consolidatedPdfBlob, kind: 'consolidated-pdf' })
  zipEntries.unshift({ name: consolidatedPdfName, blob: consolidatedPdfBlob })

  const zip = new JSZip()
  for (const file of zipEntries) zip.file(file.name, file.blob)
  const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' })
  files.push({ name: `Relatorios_Fiscalizacao_${(result.generatedAt || new Date()).getFullYear()}.zip`, blob: zipBlob, kind: 'zip' })
  return files
}

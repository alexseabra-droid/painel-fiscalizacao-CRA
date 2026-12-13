import { GeneratedFile } from '../lib/reportBuilder'
import { Icon } from './Icon'

type Props = { generatedFiles: GeneratedFile[]; download: (file: GeneratedFile) => void }

export function DownloadPanel({ generatedFiles, download }: Props) {
  const consolidated = generatedFiles.find((file) => file.kind === 'consolidated')
  const zip = generatedFiles.find((file) => file.kind === 'zip')
  const individuals = generatedFiles.filter((file) => file.kind === 'individual')
  return <>
        <div className="download-panel"><div><p className="eyebrow">ETAPA 03</p><h3>Baixe os arquivos gerados</h3><p>O consolidado reúne a visão geral. Cada fiscal tem versões completas em XLSX e PDF, com fases, prazos, motivos e histórico.</p></div><div className="download-actions">{zip && <button className="primary-button" onClick={() => download(zip)}><Icon name="download" /> Baixar pacote ZIP</button>}{consolidated && <button className="secondary-button" onClick={() => download(consolidated)}><Icon name="download" /> Consolidado XLSX</button>}{generatedFiles.find((file) => file.kind === 'consolidated-pdf') && <button className="secondary-button" onClick={() => download(generatedFiles.find((file) => file.kind === 'consolidated-pdf')!)}><Icon name="download" /> Consolidado PDF</button>}</div></div>
        <div className="report-list"><div className="list-caption"><span>RELATÓRIOS INDIVIDUAIS</span><b>{individuals.length}</b></div>{individuals.map((file, index) => { const pdf = generatedFiles.find((candidate) => candidate.kind === 'individual-pdf' && candidate.name.replace('.pdf', '') === file.name.replace('.xlsx', '')); return <div className="report-row" key={file.name}><div className="report-order">0{index + 1}</div><div className="report-info"><strong>{file.name.replace('Relatorio_Fiscalizacao_', '').replace('.xlsx', '').replaceAll('_', ' ')}</strong><span>Resumo · Última fase atual · Processos agrupados por fase</span></div><button className="icon-button" onClick={() => download(file)} title="Baixar XLSX"><Icon name="download" /></button>{pdf && <button className="icon-button pdf-button" onClick={() => download(pdf)} title="Baixar PDF">PDF</button>}</div>})}</div>
  </>
}

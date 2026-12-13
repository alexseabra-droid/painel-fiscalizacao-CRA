import { SHEET_ACCEPT } from '../lib/processData'
import { ChangeEvent, DragEvent, RefObject } from 'react'
import { formatBytes } from '../lib/format'
import { ParsedState } from '../lib/loadFiles'
import { Icon } from './Icon'

type Props = {
  files: File[]
  parsed: ParsedState
  isDragging: boolean
  setIsDragging: (value: boolean) => void
  onDrop: (event: DragEvent<HTMLDivElement>) => void
  onInputChange: (event: ChangeEvent<HTMLInputElement>) => void
  inputRef: RefObject<HTMLInputElement | null>
  canProcess: boolean
  processing: boolean
  processBases: () => void
}

export function UploadSection({ files, parsed, isDragging, setIsDragging, onDrop, onInputChange, inputRef, canProcess, processing, processBases }: Props) {
  const hasRows = parsed.rows.length > 0
  return <>
<section className="upload-section">
  <div className="section-heading"><div><p className="eyebrow">ETAPA 01</p><h3>Carregue suas bases</h3><p>Você pode selecionar uma ou várias planilhas. O sistema cruza os registros de processo automaticamente.</p></div><span className="format-note">XLSX · XLS · CSV · ODS</span></div>
  <div className={`dropzone ${isDragging ? 'dragging' : ''}`} onDragOver={(event) => { event.preventDefault(); setIsDragging(true) }} onDragLeave={() => setIsDragging(false)} onDrop={onDrop}>
    <input ref={inputRef} type="file" multiple accept={SHEET_ACCEPT} onChange={onInputChange} />
    <div className="upload-icon"><Icon name="upload" /></div><strong>Arraste os arquivos aqui</strong><span>ou clique para selecionar as bases</span><small>Os cabeçalhos podem estar em português; a leitura reconhece os campos principais.</small>
  </div>
  {files.length > 0 && <div className="file-list"><div className="list-caption"><span>ARQUIVOS CARREGADOS</span><b>{files.length}</b></div>{files.map((file) => <div className="file-row" key={file.name}><div className="file-icon"><Icon name="file" /></div><div className="file-meta"><strong>{file.name}</strong><span>{formatBytes(file.size)} · {(() => { const count = parsed.previews.find((preview) => preview.fileName === file.name)?.rowCount || 0; return count ? `${count.toLocaleString('pt-BR')} registros reconhecidos` : 'base complementar (cruzada pelo número do processo)' })()}</span></div><span className="file-ok"><Icon name="check" /> pronto</span></div>)}</div>}
</section>

    {hasRows && <section className="preview-section"><div className="section-heading compact"><div><p className="eyebrow">ETAPA 02</p><h3>Prévia conferida</h3><p>Os campos essenciais foram encontrados. Revise o volume antes de processar.</p></div><div className="preview-stat"><strong>{parsed.rows.length.toLocaleString('pt-BR')}</strong><span>registros</span></div></div><div className="preview-grid">{parsed.previews.map((preview) => <div className="preview-card" key={preview.fileName}><div className="preview-card-top"><span className="mini-tag">{preview.recognizedSheets.length} aba{preview.recognizedSheets.length === 1 ? '' : 's'} reconhecida{preview.recognizedSheets.length === 1 ? '' : 's'}</span><span>{preview.fileName}</span></div><div className="preview-table-wrap"><table><thead><tr>{Object.keys(preview.preview[0] || {}).slice(0, 5).map((key) => <th key={key}>{key}</th>)}</tr></thead><tbody>{preview.preview.slice(0, 3).map((row, index) => <tr key={index}>{Object.keys(preview.preview[0] || {}).slice(0, 5).map((key) => <td key={key}>{String(row[key] ?? '—').slice(0, 30)}</td>)}</tr>)}</tbody></table></div></div>)}</div><div className="process-cta"><div><strong>Pronto para cruzar?</strong><span>O sistema vai gerar um relatório para cada fiscal encontrado.</span></div><button className="primary-button" onClick={processBases} disabled={!canProcess}>{processing ? <><span className="spinner" /> processando…</> : <>Processar bases <Icon name="arrow" /></>}</button></div></section>}
  </>
}

export function Icon({ name }: { name: 'upload' | 'arrow' | 'check' | 'file' | 'download' | 'refresh' | 'chevron' }) {
  const paths: Record<string, string> = {
    upload: 'M12 16V4m0 0L7 9m5-5 5 5M4 16v3h16v-3',
    arrow: 'M5 12h13m-5-5 5 5-5 5',
    check: 'm5 12 4 4L19 6',
    file: 'M6 3h8l4 4v14H6zM14 3v5h5',
    download: 'M12 4v11m0 0 4-4m-4 4-4-4M5 20h14',
    refresh: 'M20 11a8 8 0 0 0-14-4L3 10m0 0V5m0 5h5M4 13a8 8 0 0 0 14 4l3-3m0 0v5m0-5h-5',
    chevron: 'm7 10 5 5 5-5'
  }
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]} /></svg>
}

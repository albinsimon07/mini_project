import { useState } from 'react'
import SqlCode from '../ui/SqlCode'

export default function SqlBlock({ sql, label = 'Generated SQL', tone = 'default' }) {
  const [copied, setCopied] = useState(false)
  const lineCount = (sql || '').split('\n').length

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(sql)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      /* clipboard unavailable (e.g. insecure context) - ignore */
    }
  }

  return (
    <div className={`sql-block sql-block--${tone}`}>
      <div className="sql-block__head">
        <span className="sql-block__label">{label}</span>
        <span className="sql-block__meta">
          {lineCount} line{lineCount === 1 ? '' : 's'}
        </span>
        <button type="button" className={`sql-block__copy ${copied ? 'is-copied' : ''}`} onClick={copy}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <div className="sql-block__body">
        <div className="sql-block__gutter" aria-hidden="true">
          {Array.from({ length: lineCount }, (_, i) => (
            <span key={i}>{i + 1}</span>
          ))}
        </div>
        <pre>
          <SqlCode sql={sql} />
        </pre>
      </div>
    </div>
  )
}

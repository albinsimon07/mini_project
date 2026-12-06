import { useState } from 'react'
import SqlCode from '../ui/SqlCode'

export default function SqlBlock({ sql, label = 'Generated SQL', tone = 'default' }) {
  const [copied, setCopied] = useState(false)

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
        <span>{label}</span>
        <button type="button" className={`sql-block__copy ${copied ? 'is-copied' : ''}`} onClick={copy}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre>
        <SqlCode sql={sql} />
      </pre>
    </div>
  )
}

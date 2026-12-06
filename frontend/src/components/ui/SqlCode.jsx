import { useMemo } from 'react'
import { tokenizeSql } from '../../lib/sql'

export default function SqlCode({ sql, className = '' }) {
  const tokens = useMemo(() => tokenizeSql(sql || ''), [sql])
  return (
    <code className={`sql ${className}`}>
      {tokens.map((t, i) =>
        t.type === 'plain' ? (
          t.text
        ) : (
          <span key={i} className={`sql__${t.type}`}>
            {t.text}
          </span>
        ),
      )}
    </code>
  )
}

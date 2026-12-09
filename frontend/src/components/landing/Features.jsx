import { useEffect, useState } from 'react'
import SqlCode from '../ui/SqlCode'

/* ---------- One small working demo per capability ---------- */

function ClarifyDemo() {
  const OPTIONS = [
    { label: 'Total spent', order: 'total_spent' },
    { label: 'Number of orders', order: 'order_count' },
    { label: 'Most recent order', order: 'last_order_date' },
  ]
  const [pick, setPick] = useState(null)
  return (
    <div className="lp-op">
      <p className="lp-op__line">
        <span className="lp-op__you">You</span> Show the top customers
      </p>
      <p className="lp-op__line">
        <span className="lp-op__qc">QC</span> Top by what? Pick one:
      </p>
      <div className="lp-chips">
        {OPTIONS.map((o) => (
          <button
            key={o.label}
            type="button"
            className={`lp-chip ${pick?.label === o.label ? 'is-on' : ''}`}
            aria-pressed={pick?.label === o.label}
            onClick={() => setPick(o)}
          >
            {o.label}
          </button>
        ))}
      </div>
      {pick ? (
        <pre className="lp-code lp-code--light">
          <SqlCode sql={`SELECT name, ${pick.order}\nFROM customers\nORDER BY ${pick.order} DESC\nLIMIT 5;`} />
        </pre>
      ) : (
        <p className="lp-op__hint">Choose an option to see the SQL it writes.</p>
      )}
    </div>
  )
}

const DIALECTS = {
  PostgreSQL: 'SELECT name, total_spent\nFROM customers\nORDER BY total_spent DESC\nLIMIT 5;',
  'SQL Server': 'SELECT TOP 5 name, total_spent\nFROM customers\nORDER BY total_spent DESC;',
  Oracle: 'SELECT name, total_spent\nFROM customers\nORDER BY total_spent DESC\nFETCH FIRST 5 ROWS ONLY;',
}

function DialectDemo() {
  const [db, setDb] = useState('PostgreSQL')
  return (
    <div className="lp-op">
      <p className="lp-op__line">
        <span className="lp-op__you">You</span> Top 5 customers by total spent
      </p>
      <div className="lp-seg" role="group" aria-label="Database">
        {Object.keys(DIALECTS).map((name) => (
          <button key={name} type="button" className={db === name ? 'is-on' : ''} aria-pressed={db === name} onClick={() => setDb(name)}>
            {name}
          </button>
        ))}
      </div>
      <pre className="lp-code lp-code--light">
        <SqlCode sql={DIALECTS[db]} />
      </pre>
    </div>
  )
}

const CHECKS = [
  { sql: 'SELECT * FROM orders WHERE id = 7;', ok: true, msg: 'Allowed: a single read-only SELECT.' },
  { sql: 'TRUNCATE orders;', ok: false, msg: 'Refused: TRUNCATE is never allowed.' },
  { sql: 'ALTER TABLE users DROP COLUMN email;', ok: false, msg: 'Refused: ALTER changes the schema.' },
]

function CheckDemo() {
  const [i, setI] = useState(1)
  const c = CHECKS[i]
  return (
    <div className="lp-op">
      <div className="lp-stack" role="group" aria-label="Statement to check">
        {CHECKS.map((x, idx) => (
          <button key={x.sql} type="button" className={`lp-stmt ${idx === i ? 'is-on' : ''}`} aria-pressed={idx === i} onClick={() => setI(idx)}>
            <SqlCode sql={x.sql} />
          </button>
        ))}
      </div>
      <p className={`lp-verdict ${c.ok ? 'is-ok' : 'is-no'}`} aria-live="polite">
        <span aria-hidden="true">{c.ok ? '✓' : '✕'}</span> {c.msg}
      </p>
    </div>
  )
}

function ApprovalDemo() {
  const [state, setState] = useState('pending')
  return (
    <div className="lp-op">
      <pre className="lp-code lp-code--light">
        <SqlCode sql={"UPDATE orders\nSET status = 'shipped'\nWHERE id = 42;"} />
      </pre>
      {state === 'pending' ? (
        <div className="lp-confirm">
          <p>
            <strong>1 row will change.</strong> Nothing runs until you approve.
          </p>
          <div className="lp-actions">
            <button type="button" className="lp-btn lp-btn--ink lp-btn--sm" onClick={() => setState('approved')}>
              Approve change
            </button>
            <button type="button" className="lp-btn lp-btn--line lp-btn--sm" onClick={() => setState('cancelled')}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="lp-confirm">
          <p className={`lp-verdict ${state === 'approved' ? 'is-ok' : 'is-muted'}`} aria-live="polite">
            {state === 'approved' ? '✓ Change approved. 1 row updated.' : 'Change cancelled. Nothing was updated.'}
          </p>
          <button type="button" className="lp-link" onClick={() => setState('pending')}>
            Try again
          </button>
        </div>
      )}
    </div>
  )
}

function RepairDemo({ active }) {
  const [stage, setStage] = useState(0) // 0 attempt 1, 1 error, 2 attempt 2, 3 success
  useEffect(() => {
    if (!active || stage >= 3) return undefined
    const t = setTimeout(() => setStage((s) => s + 1), 900)
    return () => clearTimeout(t)
  }, [stage, active])
  return (
    <div className="lp-op">
      <p className="lp-op__label">Attempt 1</p>
      <pre className="lp-code lp-code--light">
        <SqlCode sql={'SELECT customer_name\nFROM customers;'} />
      </pre>
      {stage >= 1 && <p className="lp-verdict is-no">✕ Error: no such column: customer_name</p>}
      {stage >= 2 && (
        <>
          <p className="lp-op__label">Attempt 2, using the error</p>
          <pre className="lp-code lp-code--light">
            <SqlCode sql={'SELECT name\nFROM customers;'} />
          </pre>
        </>
      )}
      {stage >= 3 && (
        <p className="lp-verdict is-ok">
          ✓ Ran successfully. 6 rows.{' '}
          <button type="button" className="lp-link" onClick={() => setStage(0)}>
            Replay
          </button>
        </p>
      )}
    </div>
  )
}

const REVENUE = [
  ['Electronics', 153500],
  ['Furniture', 14000],
  ['Stationery', 900],
]

function ResultsDemo() {
  const [view, setView] = useState('chart')
  const max = REVENUE[0][1]
  const exportCsv = () => {
    const csv = ['category,revenue', ...REVENUE.map((r) => r.join(','))].join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: 'revenue_by_category.csv' })
    a.click()
    URL.revokeObjectURL(url)
  }
  return (
    <div className="lp-op">
      <div className="lp-op__row">
        <div className="lp-seg" role="group" aria-label="View">
          {['chart', 'table'].map((v) => (
            <button key={v} type="button" className={view === v ? 'is-on' : ''} aria-pressed={view === v} onClick={() => setView(v)}>
              {v === 'chart' ? 'Chart' : 'Table'}
            </button>
          ))}
        </div>
        <button type="button" className="lp-btn lp-btn--line lp-btn--sm" onClick={exportCsv}>
          Export CSV
        </button>
      </div>
      {view === 'chart' ? (
        <ul className="lp-bars" aria-label="Revenue by category">
          {REVENUE.map(([name, v]) => (
            <li key={name}>
              <span className="lp-bars__name">{name}</span>
              <span className="lp-bars__track">
                <span className="lp-bars__fill" style={{ '--w': `${Math.max((v / max) * 100, 1.5)}%` }} />
              </span>
              <span className="lp-bars__val">{v.toLocaleString()}</span>
            </li>
          ))}
        </ul>
      ) : (
        <table className="lp-grid lp-grid--light">
          <thead>
            <tr>
              <th>category</th>
              <th className="is-num">revenue</th>
            </tr>
          </thead>
          <tbody>
            {REVENUE.map(([name, v]) => (
              <tr key={name}>
                <td>{name}</td>
                <td className="is-num">{v.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

const FEATURES = [
  {
    key: 'clarify',
    name: 'Asks instead of guessing',
    text: 'Vague words like "top" or "recent" get a short follow-up question with options taken from your schema.',
    Demo: ClarifyDemo,
  },
  {
    key: 'dialect',
    name: 'Writes for your database',
    text: 'SQL is written in the dialect you connect: LIMIT for PostgreSQL, TOP for SQL Server, FETCH FIRST for Oracle.',
    Demo: DialectDemo,
  },
  {
    key: 'check',
    name: 'Checks every statement',
    text: 'Each query is parsed before it runs. DROP, TRUNCATE, ALTER and bulk UPDATE or DELETE are refused.',
    Demo: CheckDemo,
  },
  {
    key: 'approve',
    name: 'Waits for your approval',
    text: 'Inserts and targeted updates or deletes pause until you confirm, and roll back if they touch too many rows.',
    Demo: ApprovalDemo,
  },
  {
    key: 'repair',
    name: 'Fixes its own mistakes',
    text: 'If the database rejects a query, the error is sent back and the SQL is corrected, up to three times.',
    Demo: RepairDemo,
  },
  {
    key: 'results',
    name: 'Shows you everything',
    text: 'Results come as a sortable table with a chart for grouped numbers and CSV export. The SQL is always visible.',
    Demo: ResultsDemo,
  },
]

export default function Features({ active }) {
  const [sel, setSel] = useState(0)
  const f = FEATURES[sel]
  const { Demo } = f

  return (
    <div className="lp-feat">
      <div className="lp-feat__left">
        <h2>What it does</h2>
        <p className="lp-lead">Every query is grounded in your real schema and shown to you before it runs. Pick a row to try it.</p>

        <div className="lp-feat__rows" role="group" aria-label="Capabilities">
          {FEATURES.map((x, i) => (
            <button
              key={x.key}
              type="button"
              aria-pressed={i === sel}
              className={`lp-feat__row ${i === sel ? 'is-on' : ''}`}
              style={{ '--d': `${i * 70}ms` }}
              onClick={() => setSel(i)}
            >
              <span className="lp-feat__id">{String(i + 1).padStart(2, '0')}</span>
              <span className="lp-feat__name">{x.name}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="lp-feat__panel" key={f.key}>
        <p className="lp-feat__panel-id">capability {String(sel + 1).padStart(2, '0')} of 06</p>
        <h3>{f.name}</h3>
        <p className="lp-feat__text">{f.text}</p>
        <Demo active={active} />
      </div>
    </div>
  )
}

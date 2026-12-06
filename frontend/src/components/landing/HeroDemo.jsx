import { useEffect, useState } from 'react'
import { formatValue } from '../../lib/sql'
import SqlCode from '../ui/SqlCode'

const EXAMPLES = [
  {
    q: 'Which customers in Kochi placed an order this year?',
    sql: "SELECT DISTINCT c.name, c.email\nFROM customers c\nJOIN orders o ON o.customer_id = c.id\nWHERE c.city = 'Kochi'\n  AND o.order_date >= '2025-01-01'",
    columns: ['name', 'email'],
    rows: [
      ['Asha Nair', 'asha@example.com'],
      ['John Thomas', 'john@example.com'],
    ],
  },
  {
    q: 'Total revenue by product category',
    sql: "SELECT p.category, SUM(oi.quantity * p.price) AS revenue\nFROM order_items oi\nJOIN products p ON p.id = oi.product_id\nGROUP BY p.category\nORDER BY revenue DESC",
    columns: ['category', 'revenue'],
    rows: [
      ['Electronics', 153500],
      ['Furniture', 14000],
      ['Stationery', 900],
    ],
  },
  {
    q: 'How many orders are still pending?',
    sql: "SELECT COUNT(*) AS pending_orders\nFROM orders\nWHERE status = 'pending'",
    columns: ['pending_orders'],
    rows: [[1]],
  },
]

const STAGES = ['Safety check', 'Clarity check', 'Writing SQL', 'Validating']

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export default function HeroDemo() {
  const [reduced] = useState(prefersReducedMotion)
  const [step, setStep] = useState(() =>
    reduced
      ? { i: 0, phase: 'result', chars: EXAMPLES[0].q.length, sqlChars: EXAMPLES[0].sql.length, stage: STAGES.length }
      : { i: 0, phase: 'typing', chars: 0, sqlChars: 0, stage: 0 },
  )

  useEffect(() => {
    if (reduced) return undefined
    const ex = EXAMPLES[step.i]
    let timer
    const next = (patch, ms) => {
      timer = setTimeout(() => setStep((s) => ({ ...s, ...patch(s) })), ms)
    }

    if (step.phase === 'typing') {
      if (step.chars < ex.q.length) next((s) => ({ chars: s.chars + 1 }), 32 + Math.random() * 40)
      else next(() => ({ phase: 'thinking', stage: 0 }), 450)
    } else if (step.phase === 'thinking') {
      if (step.stage < STAGES.length) next((s) => ({ stage: s.stage + 1 }), 420)
      else next(() => ({ phase: 'sql', sqlChars: 0 }), 200)
    } else if (step.phase === 'sql') {
      if (step.sqlChars < ex.sql.length) next((s) => ({ sqlChars: Math.min(s.sqlChars + 4, ex.sql.length) }), 18)
      else next(() => ({ phase: 'result' }), 300)
    } else {
      next((s) => ({ i: (s.i + 1) % EXAMPLES.length, phase: 'typing', chars: 0, sqlChars: 0, stage: 0 }), 4200)
    }
    return () => clearTimeout(timer)
  }, [step, reduced])

  const ex = EXAMPLES[step.i]
  const showSql = step.phase === 'sql' || step.phase === 'result'

  return (
    <div className="demo" aria-label="Example of a question being converted into SQL">
      <div className="demo__chrome">
        <div className="demo__prompt-meta">
          <span className="badge badge--accent">Prompt</span>
          <span className="demo__title">sample_shop · SQLite</span>
        </div>
        <span className="demo__mode">READ-ONLY</span>
      </div>

      <div className="demo__question">
        <p>
          {ex.q.slice(0, step.chars)}
          {step.phase === 'typing' && <span className="caret" aria-hidden="true" />}
        </p>
      </div>

      <div className={`demo__stages ${step.phase === 'thinking' ? 'is-active' : ''}`}>
        {STAGES.map((label, idx) => (
          <span
            key={label}
            className={`demo__stage ${step.phase !== 'typing' && idx < step.stage ? 'is-done' : ''} ${
              step.phase === 'thinking' && idx === step.stage ? 'is-current' : ''
            }`}
          >
            {label}
          </span>
        ))}
      </div>

      <div className={`demo__sql ${showSql ? 'is-visible' : ''}`}>
        <div className="demo__sql-head">
          <span>SQLite</span>
        </div>
        <pre>
          <SqlCode sql={ex.sql.slice(0, step.sqlChars)} />
          {step.phase === 'sql' && <span className="caret caret--sql" aria-hidden="true" />}
        </pre>
      </div>

      <div className={`demo__result ${step.phase === 'result' ? 'is-visible' : ''}`}>
        <div className="demo__table-wrap">
          <table>
            <thead>
              <tr>
                {ex.columns.map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ex.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((v, c) => (
                    <td key={c} className={typeof v === 'number' ? 'num' : ''}>
                      {formatValue(v)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="demo__meta">
          {ex.rows.length} row{ex.rows.length > 1 ? 's' : ''} · read-only · 0.42s
        </div>
      </div>
    </div>
  )
}

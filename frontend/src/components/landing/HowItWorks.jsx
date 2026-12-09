import { useEffect, useState } from 'react'
import SqlCode from '../ui/SqlCode'

const STAGES = [
  {
    name: 'Question',
    cargo: '"top 5 customers"',
    text: 'Harmful or manipulative requests are stopped before anything else runs.',
    view: () => (
      <div className="lp-art">
        <p className="lp-art__question">Show the top 5 customers this year</p>
        <p className="lp-verdict is-ok">✓ Safe request. Passed screening.</p>
      </div>
    ),
  },
  {
    name: 'Schema',
    cargo: '+ 3 tables',
    text: 'Your database schema is read, so the SQL only uses tables and columns that really exist.',
    view: () => (
      <div className="lp-art lp-art--schema">
        {[
          ['customers', ['id', 'name', 'city', 'email']],
          ['orders', ['id', 'customer_id', 'order_date', 'total']],
          ['products', ['id', 'name', 'category', 'price']],
        ].map(([t, cols]) => (
          <div key={t} className="lp-tbl">
            <p className="lp-tbl__name">{t}</p>
            <ul>
              {cols.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    ),
  },
  {
    name: 'Clarification',
    cargo: 'top = total spent',
    text: 'Your question is checked against the schema. Anything ambiguous becomes a quick question.',
    view: () => (
      <div className="lp-art">
        <p className="lp-op__line">
          <span className="lp-op__qc">QC</span> &ldquo;Top&rdquo; by what?
        </p>
        <div className="lp-chips">
          <span className="lp-chip is-on">Total spent</span>
          <span className="lp-chip">Number of orders</span>
        </div>
        <p className="lp-op__hint">You picked total spent.</p>
      </div>
    ),
  },
  {
    name: 'SQL',
    cargo: 'SELECT …',
    text: "One SQL statement is written in your database's dialect.",
    view: () => (
      <pre className="lp-code lp-code--light">
        <SqlCode
          sql={
            "SELECT c.name, SUM(o.total) AS total_spent\nFROM customers c\nJOIN orders o ON o.customer_id = c.id\nWHERE o.order_date >= '2025-01-01'\nGROUP BY c.name\nORDER BY total_spent DESC\nLIMIT 5;"
          }
        />
      </pre>
    ),
  },
  {
    name: 'Validation',
    cargo: '✓ 4 checks',
    text: 'The SQL is parsed and checked against the safety rules. Changes wait for you.',
    view: () => (
      <ul className="lp-checks">
        <li>One statement</li>
        <li>Read-only SELECT</li>
        <li>Tables exist: customers, orders</li>
        <li>No schema or permission changes</li>
      </ul>
    ),
  },
  {
    name: 'Results',
    cargo: '3 rows',
    text: 'The query runs and the results come back, read-only unless you approved a change.',
    view: () => (
      <table className="lp-grid lp-grid--light">
        <thead>
          <tr>
            <th>name</th>
            <th className="is-num">total_spent</th>
          </tr>
        </thead>
        <tbody>
          {[
            ['Asha Nair', 48200],
            ['John Thomas', 31750],
            ['Meera Pillai', 22400],
          ].map(([n, v]) => (
            <tr key={n}>
              <td>{n}</td>
              <td className="is-num">{v.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    ),
  },
]

export default function HowItWorks({ active }) {
  const [i, setI] = useState(0)
  const [playing, setPlaying] = useState(true)

  useEffect(() => {
    if (!active || !playing) return undefined
    const t = setTimeout(() => setI((x) => (x + 1) % STAGES.length), 3200)
    return () => clearTimeout(t)
  }, [i, active, playing])

  const stage = STAGES[i]
  const View = stage.view
  const pos = i / (STAGES.length - 1)

  return (
    <div className="lp-metro">
      <div className="lp-metro__head">
        <h2>How it works</h2>
        <p className="lp-lead">Each question rides the same line, and stops to ask you whenever it needs to.</p>
        <button type="button" className="lp-metro__play" onClick={() => setPlaying((p) => !p)} aria-pressed={!playing}>
          {playing ? 'Pause' : 'Play'}
        </button>
      </div>

      <div className="lp-metro__map" style={{ '--pos': pos }}>
        <div className="lp-metro__rail" aria-hidden="true">
          <span className="lp-metro__done" />
        </div>
        <span className="lp-metro__train" aria-hidden="true">
          <span key={i}>{stage.cargo}</span>
        </span>
        <ol className="lp-metro__stops">
          {STAGES.map((s, idx) => (
            <li key={s.name} className={idx < i ? 'is-past' : idx === i ? 'is-on' : ''} style={{ '--x': idx / (STAGES.length - 1) }}>
              <button
                type="button"
                aria-current={idx === i ? 'step' : undefined}
                onClick={() => {
                  setI(idx)
                  setPlaying(false)
                }}
              >
                <span className="lp-metro__dot" />
                <span className="lp-metro__name">{s.name}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>

      <div className="lp-metro__stage" key={i}>
        <div className="lp-metro__label">
          <p className="lp-metro__num">{i + 1}<span>/{STAGES.length}</span></p>
          <h3>{stage.name}</h3>
          <p className="lp-metro__text">{stage.text}</p>
        </div>
        <div className="lp-metro__art">
          <View />
        </div>
      </div>
    </div>
  )
}

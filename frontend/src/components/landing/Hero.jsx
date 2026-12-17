import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Typist from './Typist'

const DATABASES = ['PostgreSQL', 'MySQL', 'SQLite', 'MariaDB', 'SQL Server', 'Oracle']

/*
 * Each example: the English words (a `k` links a word to the SQL token it becomes),
 * the SQL as lines of tokens, and the rows it returns.
 * Token kinds: kw (keyword), str (string), id (identifier), fn (function), plain.
 */
const EXAMPLES = [
  {
    words: [['Which'], ['customers', 'a'], ['in'], ['Kochi', 'b'], ['placed'], ['an'], ['order', 'c'], ['this year', 'd'], ['?']],
    sql: [
      [['SELECT', 'kw'], [' DISTINCT', 'kw'], [' c.name, c.email']],
      [['FROM', 'kw'], [' '], ['customers', 'id', 'a'], [' c']],
      [['JOIN', 'kw'], [' '], ['orders', 'id', 'c'], [' o '], ['ON', 'kw'], [' o.customer_id = c.id']],
      [['WHERE', 'kw'], [' c.city = '], ["'Kochi'", 'str', 'b']],
      [['  AND', 'kw'], [' o.order_date >= '], ["'2026-01-01'", 'str', 'd']],
    ],
    columns: ['name', 'email'],
    rows: [
      ['Asha Nair', 'asha@example.com'],
      ['John Thomas', 'john@example.com'],
    ],
    meta: '2 rows in 0.42s',
  },
  {
    words: [['Total', 'a'], ['revenue', 'b'], ['by'], ['product', 'c'], ['category', 'd']],
    sql: [
      [['SELECT', 'kw'], [' p.category, '], ['SUM', 'fn', 'a'], ['(oi.quantity * p.price)']],
      [['  AS', 'kw'], [' '], ['revenue', 'id', 'b']],
      [['FROM', 'kw'], [' order_items oi']],
      [['JOIN', 'kw'], [' '], ['products', 'id', 'c'], [' p '], ['ON', 'kw'], [' p.id = oi.product_id']],
      [['GROUP BY', 'kw'], [' p.'], ['category', 'id', 'd']],
    ],
    columns: ['category', 'revenue'],
    rows: [
      ['Electronics', '153,500'],
      ['Furniture', '14,000'],
      ['Stationery', '900'],
    ],
    meta: '3 rows in 0.38s',
  },
  {
    words: [['How many', 'a'], ['orders', 'b'], ['are'], ['still'], ['pending', 'c'], ['?']],
    sql: [
      [['SELECT', 'kw'], [' '], ['COUNT(*)', 'fn', 'a'], [' '], ['AS', 'kw'], [' pending_orders']],
      [['FROM', 'kw'], [' '], ['orders', 'id', 'b']],
      [['WHERE', 'kw'], [' status = '], ["'pending'", 'str', 'c']],
    ],
    columns: ['pending_orders'],
    rows: [['1']],
    meta: '1 row in 0.21s',
  },
]

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

const sentenceOf = (ex) => ex.words.map(([w]) => w).join(' ').replace(' ?', '?')

/**
 * The intro's signature moment: a question is typed, then each meaningful word flies out
 * of the sentence and lands in the SQL as the token it became. Result rows follow.
 */
function WordsToSql({ active }) {
  const [reduced] = useState(reducedMotion)
  const [s, setS] = useState(() => ({ i: 0, phase: reduced ? 'result' : 'typing', chars: reduced ? 999 : 0 }))
  const stage = useRef(null)
  const ex = EXAMPLES[s.i]
  const sentence = sentenceOf(ex)

  // Timeline: typing -> hold -> fly -> result -> clear -> next example
  useEffect(() => {
    if (reduced || !active) return undefined
    let t
    if (s.phase === 'typing') {
      t =
        s.chars < sentence.length
          ? setTimeout(() => setS((p) => ({ ...p, chars: p.chars + 1 })), 38 + Math.random() * 42)
          : setTimeout(() => setS((p) => ({ ...p, phase: 'fly' })), 550)
    } else if (s.phase === 'fly') {
      t = setTimeout(() => setS((p) => ({ ...p, phase: 'result' })), 1500)
    } else if (s.phase === 'result') {
      t = setTimeout(() => setS((p) => ({ ...p, phase: 'clear' })), 3800)
    } else if (s.phase === 'clear') {
      t = setTimeout(() => setS((p) => ({ i: (p.i + 1) % EXAMPLES.length, phase: 'typing', chars: 0 })), 550)
    }
    return () => clearTimeout(t)
  }, [s, active, reduced, sentence.length])

  // The flight: every linked SQL token starts where its English word is, at the word's size.
  useLayoutEffect(() => {
    if (s.phase !== 'fly' || !stage.current) return
    const root = stage.current
    let n = 0
    root.querySelectorAll('[data-to]').forEach((tok) => {
      const word = root.querySelector(`[data-from="${tok.dataset.to}"]`)
      if (!word) return
      const a = word.getBoundingClientRect()
      const b = tok.getBoundingClientRect()
      const scale = a.height / b.height
      tok.animate(
        [
          { transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${scale})`, opacity: 1 },
          { transform: 'translate(0, 0) scale(1)', opacity: 1 },
        ],
        { duration: 950, delay: 120 + n * 110, easing: 'cubic-bezier(0.65, 0, 0.25, 1)', fill: 'backwards' },
      )
      n += 1
    })
  }, [s.phase, s.i])

  // Render the English sentence, revealing it character by character.
  const starts = ex.words.reduce((acc, [w], idx) => {
    const sep = idx === 0 || w === '?' ? 0 : 1
    const prevEnd = idx === 0 ? 0 : acc[idx - 1] + ex.words[idx - 1][0].length
    return [...acc, prevEnd + sep]
  }, [])
  const english = ex.words.map(([w, k], idx) => {
    const sep = idx === 0 || w === '?' ? '' : ' '
    const start = starts[idx]
    const visible = w.slice(0, Math.max(0, Math.min(w.length, s.chars - start)))
    const sepVisible = s.chars > start - sep.length ? sep : ''
    return (
      <Fragment key={idx}>
        {sepVisible}
        <span className={`lp-eng__w ${k ? 'is-key' : ''}`} data-from={k}>
          {visible}
        </span>
      </Fragment>
    )
  })

  const showSql = s.phase === 'fly' || s.phase === 'result'
  const status =
    s.phase === 'typing' ? 'Listening' : s.phase === 'fly' ? 'Writing SQL' : s.phase === 'result' ? ex.meta : 'Next question'

  return (
    <div className={`lp-w2s is-${s.phase}`} ref={stage} key={s.i}>
      <div className="lp-w2s__ask">
        <Typist typing={s.phase === 'typing' || s.phase === 'fly'} className="lp-w2s__person" />
        <p className="lp-eng" aria-label={sentence}>
          <span className="lp-eng__prompt" aria-hidden="true">
            Ask
          </span>
          {english}
          {s.phase === 'typing' && <span className="lp-caret" aria-hidden="true" />}
        </p>
      </div>

      <div className="lp-w2s__out">
        <pre className={`lp-w2s__sql ${showSql ? 'is-on' : ''}`} aria-label="Generated SQL">
          {ex.sql.map((line, li) => (
            <span className="lp-w2s__line" key={li} style={{ '--l': li }}>
              {line.map(([text, kind = 'plain', k], ti) => (
                <span key={ti} className={`lp-t lp-t--${kind} ${k ? 'is-key' : ''}`} data-to={k}>
                  {text}
                </span>
              ))}
              {'\n'}
            </span>
          ))}
        </pre>

        <div className={`lp-w2s__result ${s.phase === 'result' ? 'is-on' : ''}`}>
          <table className="lp-rows">
            <thead>
              <tr>
                {ex.columns.map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ex.rows.map((r, ri) => (
                <tr key={ri} style={{ '--r': ri }}>
                  {r.map((v, ci) => (
                    <td key={ci}>{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="lp-w2s__status">
            <span className={`lp-dot lp-dot--${s.phase === 'result' ? 'done' : 'run'}`} aria-hidden="true" />
            {status}
          </p>
        </div>
      </div>
    </div>
  )
}

export default function Hero({ active }) {
  return (
    <div className="lp-hero">
      <div className="lp-hero__top">
        <h1>
          Ask your database
          <br />
          in plain English.
        </h1>
        <div className="lp-hero__side">
          <p className="lp-lead">
            Type a question and get back the SQL and the answer. It asks when your question is unclear, reads your schema
            before writing anything, and runs read-only unless you approve a change.
          </p>
          <div className="lp-actions">
            <a className="lp-btn lp-btn--ink" href="#/app">
              Open workspace
            </a>
            <a className="lp-btn lp-btn--line" href="#how-it-works">
              See how it works
            </a>
          </div>
        </div>
      </div>

      <WordsToSql active={active} />

      <p className="lp-hero__dbs">
        Works with{' '}
        {DATABASES.map((db, i) => (
          <span key={db}>
            <strong>{db}</strong>
            {i < DATABASES.length - 2 ? ', ' : i === DATABASES.length - 2 ? ' and ' : '.'}
          </span>
        ))}
      </p>

      <div className="lp-hero__team">
        <span className="lp-hero__team-label">Team</span>
        <ul aria-label="Team members">
          {['Chirag', 'Sharath', 'Abyan', 'Albin'].map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
      </div>
    </div>
  )
}

import { useMemo, useState } from 'react'
import { downloadText, formatValue, toCsv } from '../../lib/sql'

function chartable(result) {
  const { columns, rows } = result
  return columns.length === 2 && rows.length >= 2 && rows.length <= 24 && rows.every((r) => typeof r[1] === 'number')
}

function BarChart({ columns, rows }) {
  const max = Math.max(...rows.map((r) => r[1]), 1)
  return (
    <div className="bars" role="img" aria-label={`Bar chart of ${columns[1]} by ${columns[0]}`}>
      {rows.map((r, i) => (
        <div key={i} className="bars__row">
          <span className="bars__label" title={String(r[0])}>
            {formatValue(r[0])}
          </span>
          <span className="bars__track">
            <span className="bars__fill" style={{ '--w': `${Math.max((r[1] / max) * 100, 1.5)}%` }} />
          </span>
          <span className="bars__value">{formatValue(r[1])}</span>
        </div>
      ))}
    </div>
  )
}

export default function ResultView({ result, question }) {
  const canChart = chartable(result)
  const [view, setView] = useState(canChart ? 'chart' : 'table')
  const [sort, setSort] = useState({ col: null, dir: 1 })

  const rows = useMemo(() => {
    if (sort.col === null) return result.rows
    return [...result.rows].sort((a, b) => {
      const x = a[sort.col]
      const y = b[sort.col]
      if (x === y) return 0
      if (x === null) return 1
      if (y === null) return -1
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * sort.dir
    })
  }, [result.rows, sort])

  // Data change (INSERT / UPDATE / DELETE)
  if (result.affected_rows !== null && result.affected_rows !== undefined && result.columns.length === 0) {
    return (
      <div className="affected">
        <span className="affected__num">{result.affected_rows}</span>
        <span className="affected__text">
          row{result.affected_rows === 1 ? '' : 's'} affected
          <span className="affected__sub">Changes committed</span>
        </span>
      </div>
    )
  }

  if (result.rows.length === 0) {
    return (
      <div className="result-empty">
        <strong>0 rows</strong>
        <span>The query ran successfully but matched no rows.</span>
      </div>
    )
  }

  const toggleSort = (col) =>
    setSort((s) => (s.col === col ? (s.dir === 1 ? { col, dir: -1 } : { col: null, dir: 1 }) : { col, dir: 1 }))

  const exportCsv = () => {
    const name = (question || 'result').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
    downloadText(`${name || 'result'}.csv`, toCsv(result.columns, rows))
  }

  return (
    <div className="result">
      <div className="result__bar">
        <span className="result__count">
          <span className="result__label">Result</span>
          {result.row_count} row{result.row_count === 1 ? '' : 's'} · {result.columns.length} col
          {result.columns.length === 1 ? '' : 's'}
          {result.truncated && <span className="badge badge--amber">limited</span>}
        </span>
        <div className="result__actions">
          {canChart && (
            <div className="segmented" role="tablist" aria-label="Result view">
              <button type="button" role="tab" aria-selected={view === 'chart'} onClick={() => setView('chart')}>
                Chart
              </button>
              <button type="button" role="tab" aria-selected={view === 'table'} onClick={() => setView('table')}>
                Table
              </button>
            </div>
          )}
          <button type="button" className="chip-btn" onClick={exportCsv}>
            Export CSV
          </button>
        </div>
      </div>

      {view === 'chart' && canChart ? (
        <BarChart columns={result.columns} rows={rows} />
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th className="rownum" aria-label="Row number">
                  #
                </th>
                {result.columns.map((c, i) => (
                  <th key={c} aria-sort={sort.col === i ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
                    <button type="button" onClick={() => toggleSort(i)}>
                      <span>{c}</span>
                      <span className={`sort-ind ${sort.col === i ? 'is-active' : ''}`} aria-hidden="true">
                        {sort.col === i ? (sort.dir === 1 ? '↑' : '↓') : '↕'}
                      </span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, r) => (
                <tr key={r}>
                  <td className="rownum">{r + 1}</td>
                  {row.map((v, c) => (
                    <td key={c} className={v === null ? 'null' : typeof v === 'number' ? 'num' : ''}>
                      {formatValue(v)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {result.truncated && (
        <p className="result__note">Only the first {result.row_count} rows are shown. Narrow the question to see the rest.</p>
      )}
    </div>
  )
}

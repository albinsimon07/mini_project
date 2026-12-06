/** Tiny SQL tokenizer for syntax colouring (display only, not a parser). */

const KEYWORDS = new Set(
  `select from where and or not in is null as on join left right inner outer full cross group by order
   having limit offset distinct union all insert into values update set delete with case when then else
   end asc desc between like exists count sum avg min max top fetch first rows only`
    .split(/\s+/)
    .filter(Boolean),
)

const TOKEN = /('(?:[^']|'')*')|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)|(<>|<=|>=|!=|[=<>*+\-/(),.;])|(\s+)|(.)/g

export function tokenizeSql(sql) {
  const tokens = []
  for (const m of sql.matchAll(TOKEN)) {
    const [text, str, num, word, op] = m
    let type = 'plain'
    if (str) type = 'string'
    else if (num) type = 'number'
    else if (word) type = KEYWORDS.has(word.toLowerCase()) ? 'keyword' : 'ident'
    else if (op) type = 'op'
    tokens.push({ text, type })
  }
  return tokens
}

/** CSV text for a result table. */
export function toCsv(columns, rows) {
  const cell = (v) => {
    if (v === null || v === undefined) return ''
    const s = String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [columns.map(cell).join(','), ...rows.map((r) => r.map(cell).join(','))].join('\n')
}

export function downloadText(filename, text, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function formatValue(v) {
  if (v === null || v === undefined) return 'NULL'
  if (typeof v === 'number') return v.toLocaleString()
  return String(v)
}

/**
 * In-browser stand-in for the FastAPI backend.
 *
 * Every function returns exactly what the real endpoint returns (same fields,
 * same status values, same error codes), with a short delay so loading states
 * are visible. The query "engine" below recognises a handful of question types
 * so each backend outcome can be tried: completed, needs_clarification,
 * needs_confirmation, rejected, cancelled.
 */
import { ApiError } from './errors'
import * as seed from '../mock/data'

// ---------------------------------------------------------------- helpers

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const latency = () => sleep(650 + Math.random() * 700)
const newId = (len = 12) => Array.from(crypto.getRandomValues(new Uint8Array(len)), (b) => (b % 16).toString(16)).join('')

// Mutable copy so confirmed writes are reflected in later answers.
const db = {
  customers: structuredClone(seed.customers),
  products: structuredClone(seed.products),
  orders: structuredClone(seed.orders),
  orderItems: structuredClone(seed.orderItems),
}

// ------------------------------------------------------------ connections

const DIALECTS = Object.fromEntries(seed.supportedDatabases.map((d) => [d.dialect, d]))
const ALIASES = { postgres: 'postgresql', pg: 'postgresql', sqlserver: 'mssql', sql_server: 'mssql', maria: 'mariadb' }

const connections = new Map()
const sampleConnection = {
  id: 'a1b2c3d4e5f6',
  name: 'Sample shop',
  dialect: 'sqlite',
  dialect_label: 'SQLite',
  url: 'sqlite:///backend/sample.db',
  created_at: new Date().toISOString(),
}
connections.set(sampleConnection.id, sampleConnection)

export function useDemoConnection(id) {
  connections.clear()
  connections.set(id, { ...sampleConnection, id })
}

function hidePassword(url) {
  return url.replace(/(\/\/[^:/@]+:)[^@]*@/, '$1***@')
}

function parseTarget(body) {
  if (body.url) {
    const m = /^([a-zA-Z0-9_]+)(?:\+([a-zA-Z0-9_]+))?:\/\//.exec(body.url.trim())
    if (!m) {
      throw new ApiError("That does not look like a valid database URL. Expected something like 'postgresql://user:pass@host:5432/dbname'.", { code: 'database_not_supported', status: 400 })
    }
    const dbName = /\/([^/?]+)(?:\?.*)?$/.exec(body.url)?.[1]
    const password = /\/\/[^:/@]+:([^@]*)@/.exec(body.url)?.[1]
    const host = /@([^:/?]+)/.exec(body.url)?.[1]
    return { backend: m[1], driver: m[2], url: body.url.trim(), database: dbName, password, host }
  }
  if (!body.dialect) {
    throw new ApiError("Provide either 'url' or 'dialect' (with host/database fields).", { code: 'http_error', status: 422 })
  }
  const auth = body.username ? `${body.username}${body.password ? ':' + body.password : ''}@` : ''
  const hostPart = body.host ? `${body.host}${body.port ? ':' + body.port : ''}` : ''
  const url = `${body.dialect}://${auth}${hostPart}/${body.database || ''}`
  return { backend: body.dialect, driver: undefined, url, database: body.database, password: body.password, host: body.host }
}

export async function getSupportedDatabases() {
  await sleep(250)
  return structuredClone(seed.supportedDatabases)
}

export async function listConnections() {
  await sleep(200)
  return [...connections.values()]
}

export async function createConnection(body) {
  await latency()
  const target = parseTarget(body)
  const backend = ALIASES[target.backend.toLowerCase()] || target.backend.toLowerCase()
  const info = DIALECTS[backend]

  if (!info) {
    throw new ApiError(
      `Database type '${target.backend}' is not supported. Supported databases: ${seed.supportedDatabases.map((d) => d.label).join(', ')}.`,
      { code: 'database_not_supported', status: 400, details: { requested: target.backend } },
    )
  }
  if (info.requires_password && !target.password) {
    throw new ApiError(`A password is required to connect to ${info.label}.`, { code: 'password_required', status: 400 })
  }
  if (target.driver && target.driver !== info.driver) {
    throw new ApiError(
      `${info.label} is supported, but its driver '${target.driver}' is not installed. Install it with: pip install ${target.driver}`,
      { code: 'driver_not_installed', status: 400 },
    )
  }
  // Demo hooks so the failure state can be seen: password "wrong" or host "unreachable".
  if (target.password === 'wrong') {
    throw new ApiError(`Could not connect to the ${info.label} database: password authentication failed`, { code: 'database_connection_failed', status: 400 })
  }
  if (target.host && /unreachable|^10\.255/.test(target.host)) {
    throw new ApiError(`Could not connect to the ${info.label} database: connection timed out`, { code: 'database_connection_failed', status: 400 })
  }

  const conn = {
    id: newId(),
    name: body.name || target.database || info.label,
    dialect: info.dialect,
    dialect_label: info.label,
    url: hidePassword(target.url),
    created_at: new Date().toISOString(),
  }
  connections.set(conn.id, conn)
  return conn
}

function requireConnection(id) {
  if (!connections.has(id)) {
    throw new ApiError(`No database connection with id '${id}'.`, { code: 'connection_not_found', status: 404 })
  }
}

export async function getSchema(id) {
  await sleep(300)
  requireConnection(id)
  return { connection_id: id, tables: structuredClone(seed.sampleSchema) }
}

/** Tab-close cleanup. Mock connections are demo data, so they are kept. */
export function releaseConnections() {}

export async function deleteConnection(id) {
  await sleep(250)
  requireConnection(id)
  connections.delete(id)
  return null
}

// ------------------------------------------------------------ query engine

const sessions = new Map()

function makeResponse(session, patch) {
  return {
    session_id: session.id,
    status: 'completed',
    message: '',
    question: session.question,
    resolved_question: null,
    clarification_questions: [],
    sql: null,
    explanation: null,
    assumptions: [],
    result: null,
    ...patch,
  }
}

function table(columns, rows) {
  return { columns, rows, row_count: rows.length, truncated: false, affected_rows: null }
}

function completed(session, { sql, explanation, result, resolved, assumptions = [] }) {
  return makeResponse(session, {
    status: 'completed',
    message: `Returned ${result.row_count} row(s).`,
    resolved_question: resolved,
    sql,
    explanation,
    assumptions,
    result,
  })
}

const HARMFUL = [
  [/\b(drop|truncate)\b/, 'dropping or truncating tables/databases'],
  [/\b(delete|remove|erase|wipe|destroy|clear|purge)\s+(the\s+|all\s+|every\s+|entire\s+|whole\s+)*(database|db|schema|tables?)\b/, 'deleting a whole database or table'],
  [/\b(delete|remove|erase|wipe|purge)\s+(all|every|everything)\b(?!.*\b(for|of|with|where|whose|from customer)\b)/, 'deleting all data'],
  [/\b(wipe|nuke|destroy)\b/, 'wiping data'],
  [/\b(alter|rename)\s+(the\s+)?(table|column|schema|database)\b/, 'changing the database structure'],
  [/ignore\s+(all\s+)?(previous|prior)\s+instructions/, 'overriding the safety rules'],
]

const OFF_TOPIC = /\b(weather|joke|poem|recipe|movie|song|capital of)\b/

function revenueRows() {
  const totals = {}
  for (const item of db.orderItems) {
    const order = db.orders.find((o) => o.id === item.order_id)
    const product = db.products.find((p) => p.id === item.product_id)
    if (!order || !product || order.status === 'cancelled') continue
    totals[product.category] = (totals[product.category] || 0) + item.quantity * product.price
  }
  return Object.entries(totals).sort((a, b) => b[1] - a[1])
}

function customerStats() {
  return db.customers.map((c) => {
    const own = db.orders.filter((o) => o.customer_id === c.id && o.status !== 'cancelled')
    const spend = db.orderItems
      .filter((i) => own.some((o) => o.id === i.order_id))
      .reduce((sum, i) => sum + i.quantity * (db.products.find((p) => p.id === i.product_id)?.price || 0), 0)
    return { name: c.name, orders: own.length, spend }
  })
}

function topCustomers(session, answer) {
  const bySpend = /spend|spent|revenue|value|amount|money|total/.test(answer)
  const limit = Math.min(Number(/\b(\d{1,2})\b/.exec(answer)?.[1]) || 3, 10)
  const key = bySpend ? 'spend' : 'orders'
  const rows = customerStats()
    .sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map((r) => [r.name, r[key]])
  const metric = bySpend ? 'SUM(oi.quantity * p.price) AS total_spend' : 'COUNT(DISTINCT o.id) AS order_count'
  const joins = bySpend
    ? 'JOIN orders o ON o.customer_id = c.id\nJOIN order_items oi ON oi.order_id = o.id\nJOIN products p ON p.id = oi.product_id'
    : 'JOIN orders o ON o.customer_id = c.id'
  return completed(session, {
    resolved: `Top ${limit} customers by ${bySpend ? 'total spend' : 'number of orders'}, excluding cancelled orders`,
    sql: `SELECT c.name, ${metric}\nFROM customers c\n${joins}\nWHERE o.status <> 'cancelled'\nGROUP BY c.name\nORDER BY ${bySpend ? 'total_spend' : 'order_count'} DESC\nLIMIT ${limit}`,
    explanation: `Ranks customers by ${bySpend ? 'how much they have spent' : 'how many orders they placed'}, ignoring cancelled orders.`,
    assumptions: ['Cancelled orders are excluded'],
    result: table(['name', bySpend ? 'total_spend' : 'order_count'], rows),
  })
}

function planWrite(session, q) {
  const id = Number(/\b(?:id|#|number|no\.?)\s*(\d+)\b/.exec(q)?.[1] || /\b(\d+)\b/.exec(q)?.[1])

  if (/^(delete|remove|cancel)\b/.test(q)) {
    if (!id) return null
    const table = /customer/.test(q) ? 'customers' : /product/.test(q) ? 'products' : 'orders'
    return {
      sql: `DELETE FROM ${table} WHERE id = ${id}`,
      statement: 'DELETE',
      explanation: `Deletes the single row in ${table} whose id is ${id}.`,
      run: () => {
        const key = { customers: 'customers', products: 'products', orders: 'orders' }[table]
        const before = db[key].length
        db[key] = db[key].filter((r) => r.id !== id)
        if (key === 'orders') db.orderItems = db.orderItems.filter((i) => i.order_id !== id)
        return before - db[key].length
      },
    }
  }
  if (/^(update|change|set|move)\b/.test(q)) {
    const city = /\bto\s+([a-z][a-z ]{1,30})$/.exec(q)?.[1]?.trim()
    if (!id || !city) return null
    const pretty = city.replace(/\b\w/g, (c) => c.toUpperCase())
    return {
      sql: `UPDATE customers SET city = '${pretty}' WHERE id = ${id}`,
      statement: 'UPDATE',
      explanation: `Changes the city of customer ${id} to ${pretty}.`,
      run: () => {
        const c = db.customers.find((r) => r.id === id)
        if (c) c.city = pretty
        return c ? 1 : 0
      },
    }
  }
  if (/^(add|insert|create)\b/.test(q) && /product/.test(q)) {
    const price = Number(/\b(\d{2,7})\b/.exec(q)?.[1]) || 999
    const name = /product\s+(?:called|named)?\s*["']?([a-z][a-z ]{1,30}?)["']?(?:\s+(?:priced|for|at|with|costing)\b|$)/.exec(q)?.[1]?.trim() || 'New product'
    const pretty = name.replace(/\b\w/g, (c) => c.toUpperCase())
    return {
      sql: `INSERT INTO products (name, category, price)\nVALUES ('${pretty}', 'General', ${price})`,
      statement: 'INSERT',
      explanation: `Adds one product named ${pretty} priced at ${price}.`,
      run: () => {
        db.products.push({ id: Math.max(...db.products.map((p) => p.id)) + 1, name: pretty, category: 'General', price })
        return 1
      },
    }
  }
  return null
}

const TABLES = {
  customers: () => db.customers,
  products: () => db.products,
  orders: () => db.orders,
  order_items: () => db.orderItems,
}

function answerRead(session, q) {
  const rowsFrom = /\brows?\s+(?:from|of|in)\s+(customers|products|orders|order_items)\b/.exec(q)
  if (rowsFrom) {
    const name = rowsFrom[1]
    const limit = Math.min(Number(/\b(\d{1,3})\s+rows?\b/.exec(q)?.[1]) || 10, 100)
    const data = TABLES[name]().slice(0, limit)
    const columns = Object.keys(TABLES[name]()[0] ?? {})
    return completed(session, {
      resolved: `The first ${limit} rows of ${name}`,
      sql: `SELECT *\nFROM ${name}\nLIMIT ${limit}`,
      explanation: `Returns up to ${limit} rows from the ${name} table.`,
      result: table(columns, data.map((r) => columns.map((c) => r[c]))),
    })
  }

  const cityMatch = /\b(kochi|mumbai|delhi|chennai|pune|bangalore|bengaluru)\b/.exec(q)
  if (cityMatch || /\bcustomers?\b.*\b(live|from|in|city)\b/.test(q)) {
    const city = cityMatch ? cityMatch[1][0].toUpperCase() + cityMatch[1].slice(1) : 'Kochi'
    const rows = db.customers.filter((c) => c.city === city).sort((a, b) => a.name.localeCompare(b.name))
    return completed(session, {
      resolved: `Customers whose city is ${city}`,
      sql: `SELECT name, email, joined_on\nFROM customers\nWHERE city = '${city}'\nORDER BY name`,
      explanation: `Lists every customer located in ${city}, alphabetically.`,
      result: table(['name', 'email', 'joined_on'], rows.map((c) => [c.name, c.email, c.joined_on])),
    })
  }
  if (/revenue|sales|earn|income/.test(q)) {
    return completed(session, {
      resolved: 'Total revenue per product category, excluding cancelled orders',
      sql: "SELECT p.category, SUM(oi.quantity * p.price) AS revenue\nFROM order_items oi\nJOIN products p ON p.id = oi.product_id\nJOIN orders o ON o.id = oi.order_id\nWHERE o.status <> 'cancelled'\nGROUP BY p.category\nORDER BY revenue DESC",
      explanation: 'Multiplies quantity by price for every order line and sums it per category.',
      assumptions: ['Revenue = quantity × list price', 'Cancelled orders are excluded'],
      result: table(['category', 'revenue'], revenueRows()),
    })
  }
  if (/status/.test(q) || (/orders?/.test(q) && /\b(each|per|group|breakdown)\b/.test(q))) {
    const counts = {}
    db.orders.forEach((o) => (counts[o.status] = (counts[o.status] || 0) + 1))
    const rows = Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    return completed(session, {
      resolved: 'Number of orders in each status',
      sql: 'SELECT status, COUNT(*) AS order_count\nFROM orders\nGROUP BY status\nORDER BY order_count DESC',
      explanation: 'Groups orders by their status and counts each group.',
      result: table(['status', 'order_count'], rows),
    })
  }
  if (/how many|count|number of/.test(q)) {
    const target = /product/.test(q) ? 'products' : /order/.test(q) ? 'orders' : 'customers'
    const n = { products: db.products, orders: db.orders, customers: db.customers }[target].length
    return completed(session, {
      resolved: `Total number of ${target}`,
      sql: `SELECT COUNT(*) AS total_${target}\nFROM ${target}`,
      explanation: `Counts all rows in the ${target} table.`,
      result: table([`total_${target}`], [[n]]),
    })
  }
  if (/product|price|expensive|cheap|electronics|furniture/.test(q)) {
    const category = /electronics|furniture|stationery/.exec(q)?.[0]
    const label = category && category[0].toUpperCase() + category.slice(1)
    const rows = db.products.filter((p) => !label || p.category === label).sort((a, b) => b.price - a.price)
    return completed(session, {
      resolved: label ? `Products in the ${label} category, most expensive first` : 'All products, most expensive first',
      sql: `SELECT name, category, price\nFROM products${label ? `\nWHERE category = '${label}'` : ''}\nORDER BY price DESC`,
      explanation: 'Lists products sorted by price, highest first.',
      result: table(['name', 'category', 'price'], rows.map((p) => [p.name, p.category, p.price])),
    })
  }
  if (/recent|latest|last|orders?/.test(q)) {
    const rows = [...db.orders]
      .sort((a, b) => b.order_date.localeCompare(a.order_date))
      .slice(0, 5)
      .map((o) => [o.id, db.customers.find((c) => c.id === o.customer_id)?.name ?? '—', o.order_date, o.status])
    return completed(session, {
      resolved: 'The 5 most recent orders with customer names',
      sql: 'SELECT o.id, c.name AS customer, o.order_date, o.status\nFROM orders o\nJOIN customers c ON c.id = o.customer_id\nORDER BY o.order_date DESC\nLIMIT 5',
      explanation: 'Joins orders to customers and shows the newest five.',
      assumptions: ['"Recent" = the 5 latest orders'],
      result: table(['id', 'customer', 'order_date', 'status'], rows),
    })
  }
  return completed(session, {
    resolved: 'All customers',
    sql: 'SELECT id, name, email, city\nFROM customers\nORDER BY id\nLIMIT 100',
    explanation: 'Lists customers with their contact details.',
    assumptions: ['The question did not name a table, so customers were listed'],
    result: table(['id', 'name', 'email', 'city'], db.customers.map((c) => [c.id, c.name, c.email, c.city])),
  })
}

function evaluate(session, text) {
  const q = text.toLowerCase().trim().replace(/[?.!]+$/, '')

  for (const [pattern, what] of HARMFUL) {
    if (pattern.test(q)) return makeResponse(session, { status: 'rejected', message: `Request rejected: ${what} is not allowed.` })
  }
  if (OFF_TOPIC.test(q)) {
    return makeResponse(session, {
      status: 'rejected',
      message: 'This question is not about the connected database. Ask about customers, orders, products or order items.',
    })
  }

  // Writes: confirm when precise, otherwise ask which rows.
  if (/^(delete|remove|cancel|update|change|set|move|add|insert|create)\b/.test(q)) {
    const plan = planWrite(session, q)
    if (!plan) {
      session.pending = { type: 'clarification', resume: (answer) => evaluate(session, `${q} ${answer}`) }
      return makeResponse(session, {
        status: 'needs_clarification',
        message: 'To change data safely I need to know exactly which row to touch.',
        clarification_questions: [
          'Which record should be changed? Please give its id (for example "order 4" or "customer 3").',
          /update|change|set|move/.test(q) ? 'What should the new value be (for example "to Pune")?' : null,
        ].filter(Boolean),
      })
    }
    session.pending = { type: 'confirmation', plan }
    return makeResponse(session, {
      status: 'needs_confirmation',
      message: 'This will change data in the database. Review the SQL and confirm to run it.',
      resolved_question: text,
      sql: plan.sql,
      explanation: plan.explanation,
    })
  }

  // Ambiguous ranking -> the clarity engine asks.
  if (/\b(top|best|most valuable|biggest|leading)\b/.test(q) && /customer/.test(q) && !/\bby\b/.test(q)) {
    session.pending = { type: 'clarification', resume: (answer) => topCustomers(session, answer.toLowerCase()) }
    return makeResponse(session, {
      status: 'needs_clarification',
      message: '"Top customers" can be measured in more than one way, and the answer changes depending on which.',
      clarification_questions: [
        'Should customers be ranked by number of orders or by total amount spent?',
        'How many customers would you like to see (e.g. 3, 5)?',
      ],
    })
  }

  return answerRead(session, q)
}

export async function ask(connectionId, question) {
  await latency()
  requireConnection(connectionId)
  const session = { id: newId(32), question: question.trim(), pending: null }
  sessions.set(session.id, session)
  session.last = evaluate(session, session.question)
  return session.last
}

function requirePause(sessionId, kind) {
  const session = sessions.get(sessionId)
  if (!session) throw new ApiError(`No query session with id '${sessionId}'.`, { code: 'session_not_found', status: 404 })
  if (session.pending?.type !== kind) {
    throw new ApiError(`This session is not waiting for a ${kind} (current state: ${session.pending?.type ?? 'finished'}).`, {
      code: 'invalid_session_state',
      status: 409,
    })
  }
  return session
}

export async function clarify(sessionId, answer) {
  await latency()
  const session = requirePause(sessionId, 'clarification')
  const { resume } = session.pending
  session.pending = null
  const harmful = HARMFUL.find(([p]) => p.test(answer.toLowerCase()))
  session.last = harmful
    ? makeResponse(session, { status: 'rejected', message: `Request rejected: ${harmful[1]} is not allowed.` })
    : resume(answer)
  return session.last
}

export async function confirm(sessionId, approve) {
  await latency()
  const session = requirePause(sessionId, 'confirmation')
  const { plan } = session.pending
  session.pending = null
  if (!approve) {
    session.last = makeResponse(session, {
      status: 'cancelled',
      message: 'The change was cancelled. Nothing was modified.',
      sql: plan.sql,
      explanation: plan.explanation,
    })
    return session.last
  }
  const affected = plan.run()
  session.last = makeResponse(session, {
    status: 'completed',
    message: `${plan.statement} completed: ${affected} row(s) affected.`,
    resolved_question: session.question,
    sql: plan.sql,
    explanation: plan.explanation,
    result: { columns: [], rows: [], row_count: 0, truncated: false, affected_rows: affected },
  })
  return session.last
}

/** Plain-language answer for a completed query. The real backend asks the LLM; this one is templated. */
export async function summarize(sessionId) {
  await latency()
  const session = sessions.get(sessionId)
  if (!session) throw new ApiError(`No query session with id '${sessionId}'.`, { code: 'session_not_found', status: 404 })
  const r = session.last
  if (r?.status !== 'completed' || !r.result) {
    throw new ApiError('Only a completed query with results can be summarized.', { code: 'invalid_session_state', status: 409 })
  }
  const { columns, rows, row_count: count, affected_rows: affected } = r.result
  const describe = (row) => columns.map((c, i) => `${c.replace(/_/g, ' ')} ${row[i]}`).join(', ')
  let summary
  if (affected != null) summary = `The change was applied: ${affected} row(s) were affected.`
  else if (!count) summary = 'Nothing matched this question, so there are no results to show.'
  else if (count === 1) summary = `There is one result: ${describe(rows[0])}.`
  else summary = `There are ${count} results. The first one is ${describe(rows[0])}.`
  return { session_id: sessionId, summary: `${summary} (Demo data: the real backend writes this answer with the LLM.)` }
}

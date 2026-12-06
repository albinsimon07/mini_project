import Button from '../ui/Button'
import Reveal from '../ui/Reveal'

const DATABASES = ['PostgreSQL', 'MySQL', 'SQLite', 'MariaDB', 'SQL Server', 'Oracle']

export function DatabaseMarquee() {
  return (
    <section className="db-bar" id="databases" aria-label="Supported databases">
      <div className="container db-bar__inner">
        <span className="db-bar__label">Supported databases</span>
        <div className="db-bar__list">
          {DATABASES.map((name) => (
            <span key={name} className="db-bar__item">
              {name}
            </span>
          ))}
        </div>
      </div>
    </section>
  )
}

const FEATURES = [
  {
    title: 'Clarity engine',
    text: 'Vague words like "top" or "recent" trigger a short follow-up with options from your schema, never a silent guess.',
  },
  {
    title: 'Dialect-aware SQL',
    text: 'Queries are written for the database you connect: LIMIT for Postgres, TOP for SQL Server, FETCH FIRST for Oracle.',
  },
  {
    title: 'Guardrails on every query',
    text: 'Every statement is parsed before it runs. DROP, TRUNCATE, ALTER and bulk UPDATE/DELETE are refused outright.',
  },
  {
    title: 'Review before you change',
    text: 'Inserts and targeted updates or deletes pause for your approval and are rolled back if they touch too many rows.',
  },
  {
    title: 'Self-repairing',
    text: 'If the database rejects a query, the error is fed back and the SQL is corrected automatically, up to three times.',
  },
  {
    title: 'Results you can use',
    text: 'Sortable tables, instant charts for grouped numbers, one-click CSV export, and the SQL is always shown.',
  },
]

export function Features() {
  return (
    <section className="section section--alt" id="features">
      <div className="container">
        <Reveal className="section__head">
          <h2>Built for precision, not guesswork</h2>
          <p>Every query is grounded in your actual database schema and presented for inspection before execution.</p>
        </Reveal>
        <div className="features">
          {FEATURES.map((f, i) => (
            <Reveal key={f.title} delay={i * 40} className="features__cell">
              <article className="feature">
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

const STEPS = [
  { title: 'Screen', text: 'Harmful or manipulative requests are stopped before anything else runs.' },
  { title: 'Clarify', text: 'The request is checked against your schema. Ambiguity becomes a quick question.' },
  { title: 'Generate', text: "One SQL statement is written in your database's dialect." },
  { title: 'Validate', text: 'The SQL is parsed and checked against the safety rules. Changes wait for approval.' },
  { title: 'Answer', text: 'It runs, read-only unless you approved a change, and the results come back.' },
]

export function HowItWorks() {
  return (
    <section className="section" id="how-it-works">
      <div className="container">
        <Reveal className="section__head">
          <h2>How it works</h2>
          <p>Each question flows through a transparent five-step pipeline and pauses whenever it needs you.</p>
        </Reveal>
        <Reveal className="pipeline">
          {STEPS.map((s, i) => (
            <div key={s.title} className="pipeline__step">
              <span className="pipeline__num">{String(i + 1).padStart(2, '0')}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </div>
          ))}
        </Reveal>
      </div>
    </section>
  )
}

const ALLOWED = [
  'SELECT with joins, groups and CTEs',
  'INSERT after explicit confirmation',
  'UPDATE / DELETE of specific rows, after confirmation',
]
const BLOCKED = [
  'DROP, TRUNCATE, ALTER, CREATE',
  'UPDATE / DELETE without a WHERE (or WHERE 1=1)',
  'GRANT / REVOKE and permission changes',
  'Multiple statements and hidden writes',
  'Prompt-injection attempts',
]

export function Safety() {
  return (
    <section className="section section--alt" id="safety">
      <div className="container safety">
        <Reveal className="safety__copy">
          <h2>Safety built into every query</h2>
          <p>
            Rules are enforced in code, not left to the model. A change that would touch more rows than expected is
            rolled back automatically, and nothing changes without your approval.
          </p>
        </Reveal>
        <div className="safety__lists">
          <Reveal className="rule-card rule-card--ok" delay={40}>
            <div className="rule-card__head">
              <span className="badge badge--success">Allowed</span>
            </div>
            <ul>
              {ALLOWED.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </Reveal>
          <Reveal className="rule-card rule-card--no" delay={80}>
            <div className="rule-card__head">
              <span className="badge badge--danger">Always rejected</span>
            </div>
            <ul>
              {BLOCKED.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </Reveal>
        </div>
      </div>
    </section>
  )
}

export function CallToAction() {
  return (
    <section className="section">
      <div className="container">
        <Reveal className="cta">
          <div className="cta__copy">
            <h2>Ready to query your database in plain English?</h2>
            <p>Connect a database and ask your first question in under a minute.</p>
          </div>
          <Button variant="primary" size="lg" href="#/app">
            Open workspace
          </Button>
        </Reveal>
      </div>
    </section>
  )
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="container footer__inner">
        <div className="footer__brand">
          <strong>Query Convertor</strong>
          <span>© {new Date().getFullYear()} DBMS Query Convertor</span>
        </div>
        <p className="footer__note">Designed to run locally. Do not expose it to the public internet.</p>
      </div>
    </footer>
  )
}

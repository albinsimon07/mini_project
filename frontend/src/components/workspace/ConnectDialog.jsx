import { useEffect, useRef, useState } from 'react'
import { USE_MOCK } from '../../api/client'
import Button from '../ui/Button'

const DEFAULT_PORTS = { postgresql: 5432, mysql: 3306, mariadb: 3306, mssql: 1433, oracle: 1521 }

const EXAMPLES = [
  { label: 'PostgreSQL', url: 'postgresql://user:pass@localhost:5432/shop' },
  { label: 'Unsupported', url: 'mongodb://localhost:27017/shop' },
  { label: 'Missing driver', url: 'postgresql+asyncpg://user:pass@localhost/shop' },
  { label: 'Bad password', url: 'mysql://root:wrong@localhost:3306/shop' },
]

const ERROR_TITLES = {
  database_not_supported: 'Database not supported',
  driver_not_installed: 'Driver not installed',
  database_connection_failed: 'Connection failed',
  network_error: 'Backend unreachable',
}

export default function ConnectDialog({ supported, onConnect, onClose }) {
  const [mode, setMode] = useState('url')
  const [form, setForm] = useState({ name: '', url: '', dialect: 'postgresql', host: 'localhost', port: '', username: '', password: '', database: '' })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const firstField = useRef(null)

  useEffect(() => {
    firstField.current?.focus()
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])

  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }))
    setError(null)
  }

  const isSqlite = form.dialect === 'sqlite'

  const submit = async (e) => {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    const body =
      mode === 'url'
        ? { name: form.name || undefined, url: form.url.trim() }
        : {
            name: form.name || undefined,
            dialect: form.dialect,
            host: isSqlite ? undefined : form.host || undefined,
            port: isSqlite ? undefined : Number(form.port) || DEFAULT_PORTS[form.dialect],
            username: isSqlite ? undefined : form.username || undefined,
            password: isSqlite ? undefined : form.password || undefined,
            database: form.database || undefined,
          }
    try {
      await onConnect(body)
      onClose()
    } catch (err) {
      setError(err)
    } finally {
      setSubmitting(false)
    }
  }

  const canSubmit = mode === 'url' ? form.url.trim().length > 0 : form.database.trim().length > 0

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="connect-title">
      <div className="modal__backdrop" onClick={onClose} />
      <form className="modal__panel" onSubmit={submit}>
        <div className="modal__head">
          <div>
            <h2 id="connect-title">Connect a database</h2>
            <p>The connection is tested before it is saved. Passwords are never shown again.</p>
          </div>
          <button type="button" className="modal__close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        <div className="segmented segmented--full" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'url'} onClick={() => setMode('url')}>
            Connection URL
          </button>
          <button type="button" role="tab" aria-selected={mode === 'fields'} onClick={() => setMode('fields')}>
            Individual fields
          </button>
        </div>

        <div className="modal__body">
          <div className="field">
            <label htmlFor="c-name">Display name (optional)</label>
            <input id="c-name" ref={firstField} className="input" value={form.name} onChange={set('name')} placeholder="e.g. Shop production replica" />
          </div>

          {mode === 'url' ? (
            <>
              <div className="field">
                <label htmlFor="c-url">Connection URL</label>
                <input
                  id="c-url"
                  className="input input--mono"
                  value={form.url}
                  onChange={set('url')}
                  placeholder="postgresql://user:password@localhost:5432/dbname"
                  autoComplete="off"
                  spellCheck={false}
                />
              </div>
              {USE_MOCK && (
                <div className="examples">
                  <span>Demo URLs:</span>
                  {EXAMPLES.map((ex) => (
                    <button
                      key={ex.label}
                      type="button"
                      className="chip-btn"
                      onClick={() => {
                        setForm((f) => ({ ...f, url: ex.url }))
                        setError(null)
                      }}
                    >
                      {ex.label}
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="grid-fields">
              <div className="field field--full">
                <label htmlFor="c-dialect">Database type</label>
                <select id="c-dialect" className="select" value={form.dialect} onChange={set('dialect')}>
                  {supported.map((d) => (
                    <option key={d.dialect} value={d.dialect}>
                      {d.label}
                      {d.installed ? '' : ' (driver missing)'}
                    </option>
                  ))}
                </select>
              </div>
              {!isSqlite && (
                <>
                  <div className="field">
                    <label htmlFor="c-host">Host</label>
                    <input id="c-host" className="input" value={form.host} onChange={set('host')} />
                  </div>
                  <div className="field">
                    <label htmlFor="c-port">Port</label>
                    <input
                      id="c-port"
                      className="input"
                      inputMode="numeric"
                      value={form.port}
                      onChange={set('port')}
                      placeholder={String(DEFAULT_PORTS[form.dialect] ?? '')}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="c-user">Username</label>
                    <input id="c-user" className="input" value={form.username} onChange={set('username')} autoComplete="off" />
                  </div>
                  <div className="field">
                    <label htmlFor="c-pass">Password</label>
                    <input id="c-pass" type="password" className="input" value={form.password} onChange={set('password')} autoComplete="new-password" />
                  </div>
                </>
              )}
              <div className="field field--full">
                <label htmlFor="c-db">{isSqlite ? 'Database file path' : 'Database name'}</label>
                <input
                  id="c-db"
                  className="input"
                  value={form.database}
                  onChange={set('database')}
                  placeholder={isSqlite ? 'C:/data/shop.db' : 'shop'}
                />
              </div>
            </div>
          )}

          {error && (
            <div className="form-error" role="alert">
              <div>
                <strong>{ERROR_TITLES[error.code] || 'Could not connect'}</strong>
                <p>{error.message}</p>
              </div>
            </div>
          )}

          <div className="supported">
            {supported.map((d) => (
              <span key={d.dialect} className={`badge ${d.installed ? 'badge--neutral' : 'badge--amber'}`} title={d.install_hint || 'Built in'}>
                {d.label}
              </span>
            ))}
          </div>
        </div>

        <div className="modal__foot">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={submitting} disabled={!canSubmit || submitting}>
            Test &amp; connect
          </Button>
        </div>
      </form>
    </div>
  )
}

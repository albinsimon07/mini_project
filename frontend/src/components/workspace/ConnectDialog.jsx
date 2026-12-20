import { useEffect, useRef, useState } from 'react'
import { useApiMode } from '../../hooks/useApiMode'
import Button from '../ui/Button'

const DEFAULT_PORTS = { postgresql: 5432, mysql: 3306, mariadb: 3306, mssql: 1433, oracle: 1521 }

// Used only if the backend's list does not say which databases need a password.
const PASSWORD_DIALECTS = new Set(['mysql', 'mariadb'])

const URL_PLACEHOLDERS = {
  postgresql: 'postgresql://user:password@localhost:5432/dbname',
  mssql: 'mssql://user:password@localhost:1433/dbname',
  oracle: 'oracle://user:password@localhost:1521/service_name',
}

const EXAMPLES = [
  { label: 'PostgreSQL', url: 'postgresql://user:pass@localhost:5432/shop' },
  { label: 'Unsupported', url: 'mongodb://localhost:27017/shop' },
  { label: 'Missing driver', url: 'postgresql+asyncpg://user:pass@localhost/shop' },
  { label: 'Bad password', url: 'postgresql://user:wrong@localhost:5432/shop' },
]

const ERROR_TITLES = {
  database_not_supported: 'Database not supported',
  driver_not_installed: 'Driver not installed',
  database_connection_failed: 'Connection failed',
  password_required: 'Password required',
  network_error: 'Backend unreachable',
}

const EMPTY_FORM = { name: '', url: '', host: 'localhost', port: '', username: '', password: '', database: '' }

/**
 * The form adapts to the database type:
 *  - SQLite: just a file path (no username or password)
 *  - MySQL / MariaDB: host, port, username, a required password and the database name
 *  - other databases: a connection URL
 */
export default function ConnectDialog({ supported, onConnect, onClose }) {
  const mode = useApiMode()
  const [dialect, setDialect] = useState('mysql')
  const [form, setForm] = useState(EMPTY_FORM)
  const [showPassword, setShowPassword] = useState(false)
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

  const changeDialect = (e) => {
    setDialect(e.target.value)
    // Never carry a password typed for one database over to another.
    setForm((f) => ({ ...f, password: '', url: '', port: '' }))
    setShowPassword(false)
    setError(null)
  }

  const info = supported.find((d) => d.dialect === dialect)
  const needsPassword = info?.requires_password ?? PASSWORD_DIALECTS.has(dialect)
  const kind = dialect === 'sqlite' ? 'file' : needsPassword ? 'credentials' : 'url'

  const submit = async (e) => {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    const name = form.name || undefined
    const body =
      kind === 'url'
        ? { name, url: form.url.trim() }
        : kind === 'file'
          ? { name, dialect, database: form.database.trim() }
          : {
              name,
              dialect,
              host: form.host || undefined,
              port: Number(form.port) || DEFAULT_PORTS[dialect],
              username: form.username || undefined,
              password: form.password,
              database: form.database.trim(),
            }
    try {
      await onConnect(body)
      setForm((f) => ({ ...f, password: '' }))
      onClose()
    } catch (err) {
      setError(err)
    } finally {
      setSubmitting(false)
    }
  }

  const canSubmit =
    kind === 'url'
      ? form.url.trim().length > 0
      : kind === 'file'
        ? form.database.trim().length > 0
        : form.database.trim().length > 0 && form.password.length > 0

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="connect-title">
      <div className="modal__backdrop" onClick={onClose} />
      <form className="modal__panel" onSubmit={submit}>
        <div className="modal__head">
          <div>
            <h2 id="connect-title">Connect a database</h2>
            <p>
              The connection is tested before it is used. Passwords are kept in server memory only: never saved to disk, and
              cleared when you disconnect, close this tab, or leave it idle.
            </p>
          </div>
          <button type="button" className="modal__close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        <div className="modal__body">
          <div className="grid-fields">
            <div className="field field--full">
              <label htmlFor="c-dialect">Database type</label>
              <select id="c-dialect" ref={firstField} className="select" value={dialect} onChange={changeDialect}>
                {supported.map((d) => (
                  <option key={d.dialect} value={d.dialect}>
                    {d.label}
                    {d.installed ? '' : ' (driver missing)'}
                  </option>
                ))}
              </select>
            </div>

            <div className="field field--full">
              <label htmlFor="c-name">Display name (optional)</label>
              <input id="c-name" className="input" value={form.name} onChange={set('name')} placeholder="e.g. Shop production replica" />
            </div>

            {kind === 'file' && (
              <div className="field field--full">
                <label htmlFor="c-db">Database file path</label>
                <input id="c-db" className="input" value={form.database} onChange={set('database')} placeholder="C:/data/shop.db" />
                <span className="field__hint">SQLite is a local file, so no username or password is needed.</span>
              </div>
            )}

            {kind === 'credentials' && (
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
                    placeholder={String(DEFAULT_PORTS[dialect] ?? '')}
                  />
                </div>
                <div className="field">
                  <label htmlFor="c-user">Username</label>
                  <input id="c-user" className="input" value={form.username} onChange={set('username')} placeholder="root" autoComplete="off" />
                </div>
                <div className="field">
                  <label htmlFor="c-pass">Password (required)</label>
                  <div className="input-reveal">
                    <input
                      id="c-pass"
                      type={showPassword ? 'text' : 'password'}
                      className="input"
                      value={form.password}
                      onChange={set('password')}
                      autoComplete="new-password"
                      required
                    />
                    <button
                      type="button"
                      className="input-reveal__btn"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>
                <div className="field field--full">
                  <label htmlFor="c-db">Database name</label>
                  <input id="c-db" className="input" value={form.database} onChange={set('database')} placeholder="shop" />
                </div>
              </>
            )}

            {kind === 'url' && (
              <div className="field field--full">
                <label htmlFor="c-url">Connection URL</label>
                <input
                  id="c-url"
                  className="input input--mono"
                  value={form.url}
                  onChange={set('url')}
                  placeholder={URL_PLACEHOLDERS[dialect] || 'dialect://user:password@host:port/dbname'}
                  autoComplete="off"
                  spellCheck={false}
                />
                <span className="field__hint">Include the username and password in the URL if the database needs them.</span>
              </div>
            )}
          </div>

          {kind === 'url' && mode !== 'live' && (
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

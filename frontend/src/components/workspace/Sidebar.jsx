import { useState } from 'react'
import Button from '../ui/Button'
import Icon from '../ui/Icon'

function SchemaExplorer({ schema, onAskAbout }) {
  const [open, setOpen] = useState(() => new Set())

  if (!schema) {
    return (
      <div className="schema__loading">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="skeleton" style={{ '--i': i }} />
        ))}
      </div>
    )
  }
  if (schema.error) return <p className="schema__error">{schema.error.message}</p>
  if (!schema.tables.length) return <p className="schema__empty">This database has no tables.</p>

  const toggle = (name) =>
    setOpen((prev) => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })

  return (
    <ul className="schema">
      {schema.tables.map((t) => {
        const isOpen = open.has(t.name)
        const fkCols = new Set(t.foreign_keys.flatMap((fk) => fk.columns))
        return (
          <li key={t.name} className={`schema__table ${isOpen ? 'is-open' : ''}`}>
            <div className="schema__row">
              <button type="button" className="schema__toggle" onClick={() => toggle(t.name)} aria-expanded={isOpen}>
                <Icon name="chevronRight" size={12} strokeWidth={2} className="schema__chev" />
                <span className="schema__name">{t.name}</span>
                <span className="schema__count">{t.columns.length}</span>
              </button>
              <button
                type="button"
                className="schema__ask"
                title={`Ask about ${t.name}`}
                aria-label={`Ask about ${t.name}`}
                onClick={() => onAskAbout(t.name)}
              >
                Ask
              </button>
            </div>
            <div className="schema__cols-wrap">
              <ul className="schema__cols">
                {t.columns.map((c) => (
                  <li key={c.name}>
                    <span className="schema__col">
                      <span className="schema__col-name">{c.name}</span>
                      {c.primary_key && <span className="key key--pk">PK</span>}
                      {fkCols.has(c.name) && <span className="key key--fk">FK</span>}
                    </span>
                    <span className="schema__type">{c.type.toLowerCase()}</span>
                  </li>
                ))}
              </ul>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export default function Sidebar({ db, onNewConnection, onAskAbout, open, onClose }) {
  const [removing, setRemoving] = useState(null)

  const remove = async (id) => {
    setRemoving(id)
    try {
      await db.removeConnection(id)
    } finally {
      setRemoving(null)
    }
  }

  return (
    <>
      <div className={`sidebar-overlay ${open ? 'is-open' : ''}`} onClick={onClose} aria-hidden="true" />
      <aside className={`sidebar ${open ? 'is-open' : ''}`} aria-label="Databases">
        <div className="sidebar__section">
          <div className="sidebar__title">
            <span>Connections</span>
            <Button size="sm" variant="ghost" onClick={onNewConnection}>
              New
            </Button>
          </div>

          {db.loading ? (
            <span className="skeleton skeleton--conn" />
          ) : db.connections.length === 0 ? (
            <button type="button" className="conn-empty" onClick={onNewConnection}>
              <strong>No connections yet</strong>
              <span>Connect a database to begin</span>
            </button>
          ) : (
            <ul className="conns">
              {db.connections.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    className={`conn ${c.id === db.selectedId ? 'is-active' : ''}`}
                    onClick={() => {
                      db.select(c.id)
                      onClose()
                    }}
                  >
                    <span className="conn__dot" aria-hidden="true" />
                    <span className="conn__name">{c.name}</span>
                    <span className="conn__meta">{c.dialect_label}</span>
                  </button>
                  <button
                    type="button"
                    className="conn__remove"
                    aria-label={`Disconnect ${c.name}`}
                    title="Disconnect"
                    disabled={removing === c.id}
                    onClick={() => remove(c.id)}
                  >
                    {removing === c.id ? <span className="spinner" /> : '×'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {db.selected && (
          <div className="sidebar__section sidebar__section--grow">
            <div className="sidebar__title">
              <span>Schema</span>
              <span className="sidebar__sub">{db.schema?.tables?.length ?? '…'}</span>
            </div>
            <p className="sidebar__url" title={db.selected.url}>
              {db.selected.url}
            </p>
            <SchemaExplorer key={db.selectedId} schema={db.schema} onAskAbout={onAskAbout} />
          </div>
        )}
      </aside>
    </>
  )
}

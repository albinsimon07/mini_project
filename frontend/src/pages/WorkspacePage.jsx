import { useCallback, useState } from 'react'
import { USE_MOCK } from '../api/client'
import ChatPanel from '../components/workspace/ChatPanel'
import ConnectDialog from '../components/workspace/ConnectDialog'
import Sidebar from '../components/workspace/Sidebar'
import Button from '../components/ui/Button'
import Logo from '../components/ui/Logo'
import { useChat } from '../hooks/useChat'
import { useConnections } from '../hooks/useConnections'
import '../styles/workspace.css'

export default function WorkspacePage() {
  const db = useConnections()
  const chat = useChat(db.selectedId)
  const [draft, setDraft] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const closeDialog = useCallback(() => setDialogOpen(false), [])
  const closeSidebar = useCallback(() => setSidebarOpen(false), [])

  return (
    <div className="ws">
      <header className="ws__header">
        <button type="button" className="ws__menu" onClick={() => setSidebarOpen(true)} aria-label="Open databases panel">
          <span aria-hidden="true" />
        </button>
        <a href="#/" className="ws__brand" aria-label="Back to home">
          <Logo />
        </a>

        {db.selected && (
          <span className="ws__current">
            <span className="ws__sep" aria-hidden="true">/</span>
            <span className="ws__current-name">{db.selected.name}</span>
            <span className="ws__current-meta">{db.selected.dialect_label}</span>
          </span>
        )}

        <div className="ws__actions">
          {USE_MOCK && (
            <span className="badge badge--amber" title="Responses come from src/api/mockApi.js. Set VITE_USE_MOCK=false to use the backend.">
              Demo data
            </span>
          )}
          {chat.messages.length > 0 && (
            <Button size="sm" onClick={chat.clear} disabled={chat.busy}>
              New session
            </Button>
          )}
          <Button size="sm" variant="ghost" href="#/" className="hide-sm">
            Home
          </Button>
        </div>
      </header>

      <div className="ws__body">
        <Sidebar
          db={db}
          open={sidebarOpen}
          onClose={closeSidebar}
          onNewConnection={() => {
            setSidebarOpen(false)
            setDialogOpen(true)
          }}
          onAskAbout={(table) => {
            setDraft(`Show me 10 rows from ${table}`)
            setSidebarOpen(false)
          }}
        />

        <main className="ws__main">
          {db.loadError ? (
            <div className="ws__fatal" role="alert">
              <span className="ws__fatal-code">{db.loadError.code || 'error'}</span>
              <h2>Could not load connections</h2>
              <p>{db.loadError.message}</p>
              <Button size="sm" onClick={() => window.location.reload()}>
                Retry
              </Button>
            </div>
          ) : (
            <ChatPanel connection={db.selected} chat={chat} draft={draft} setDraft={setDraft} />
          )}
        </main>
      </div>

      <footer className="ws__status" aria-label="Status">
        <span className={`ws__status-item ${db.selected ? 'is-live' : ''}`}>
          <span className="dot" aria-hidden="true" />
          {db.loading ? 'Loading' : db.selected ? 'Connected' : 'No connection'}
        </span>
        {db.selected && <span className="ws__status-item">{db.selected.dialect_label}</span>}
        {db.schema?.tables && <span className="ws__status-item hide-sm">{db.schema.tables.length} tables</span>}
        <span className="ws__status-item ws__status-item--end">Read-only · writes require confirmation</span>
        {chat.busy && (
          <span className="ws__status-item">
            <span className="spinner" aria-hidden="true" />
            Running
          </span>
        )}
      </footer>

      {dialogOpen && <ConnectDialog supported={db.supported} onConnect={db.addConnection} onClose={closeDialog} />}
    </div>
  )
}

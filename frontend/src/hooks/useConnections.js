import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../api/client'
import { useApiMode } from './useApiMode'

/** Database connections, the selected one, and its schema. */
export function useConnections() {
  const mode = useApiMode()
  const [connections, setConnections] = useState([])
  const [supported, setSupported] = useState([])
  const [chosenId, setChosenId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [schemas, setSchemas] = useState({}) // id -> {tables} | {error}
  // Connections opened in this tab. They hold credentials on the server, so they are
  // closed when the tab closes (the server also drops them after being idle).
  const openedHere = useRef(new Set())

  // Fall back to the first connection when nothing (or a removed one) is chosen.
  const selectedId = connections.some((c) => c.id === chosenId) ? chosenId : (connections[0]?.id ?? null)

  // Load (and reload whenever the app switches between the real backend and mock data,
  // since connection ids from one are unknown to the other).
  useEffect(() => {
    let alive = true
    Promise.all([api.listConnections(), api.getSupportedDatabases()])
      .then(([conns, dbs]) => {
        if (!alive) return
        setLoadError(null)
        setConnections(conns)
        setSupported(dbs)
        setSchemas({})
        openedHere.current.forEach((id) => conns.some((c) => c.id === id) || openedHere.current.delete(id))
      })
      .catch((err) => alive && setLoadError(err))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [mode])

  useEffect(() => {
    const release = () => api.releaseConnections([...openedHere.current])
    // When the user comes back to the tab, drop connections the server closed while idle.
    const refresh = () => {
      if (document.visibilityState !== 'visible') return
      api
        .listConnections()
        .then((conns) => {
          setConnections(conns)
          const alive = new Set(conns.map((c) => c.id))
          openedHere.current.forEach((id) => alive.has(id) || openedHere.current.delete(id))
        })
        .catch(() => {})
    }
    window.addEventListener('pagehide', release)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.removeEventListener('pagehide', release)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  // Load the schema the first time a connection is selected.
  useEffect(() => {
    if (!selectedId || schemas[selectedId]) return undefined
    let alive = true
    api
      .getSchema(selectedId)
      .then((s) => alive && setSchemas((prev) => ({ ...prev, [selectedId]: { tables: s.tables } })))
      .catch((err) => alive && setSchemas((prev) => ({ ...prev, [selectedId]: { error: err } })))
    return () => {
      alive = false
    }
  }, [selectedId, schemas])

  const addConnection = useCallback(async (body) => {
    const conn = await api.createConnection(body)
    openedHere.current.add(conn.id)
    setConnections((prev) => [...prev, conn])
    setChosenId(conn.id)
    return conn
  }, [])

  const removeConnection = useCallback(async (id) => {
    await api.deleteConnection(id)
    openedHere.current.delete(id)
    setConnections((prev) => prev.filter((c) => c.id !== id))
    setSchemas((prev) => {
      const next = { ...prev }
      delete next[id]
      return next
    })
  }, [])

  return {
    connections,
    supported,
    selected: connections.find((c) => c.id === selectedId) ?? null,
    selectedId,
    select: setChosenId,
    schema: selectedId ? (schemas[selectedId] ?? null) : null,
    loading,
    loadError,
    addConnection,
    removeConnection,
  }
}

import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { authApi, getToken, setToken, clearToken } from './auth'

const AuthContext = createContext(null)

export function useAuth() {
  return useContext(AuthContext)
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  // On load, capture a token returned by the Google OAuth redirect
  // (#token=...), persist it, then clean it out of the URL.
  useEffect(() => {
    const hash = window.location.hash
    if (hash.startsWith('#token=')) {
      const token = decodeURIComponent(hash.slice('#token='.length))
      if (token) setToken(token)
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
    }
  }, [])

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setUser(null)
      setLoading(false)
      return
    }
    try {
      const me = await authApi.me()
      setUser(me)
      if (!me) clearToken()
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const login = useCallback((token, nextUser) => {
    setToken(token)
    setUser(nextUser)
  }, [])

  const logout = useCallback(() => {
    clearToken()
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  )
}

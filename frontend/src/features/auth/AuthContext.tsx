import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, ApiError } from '../../lib/api'
import type { AuthCredentials, UserOut } from '../../types/api'

interface AuthContextValue {
  user: UserOut | null
  loading: boolean
  refresh: () => Promise<void>
  login: (credentials: AuthCredentials) => Promise<UserOut>
  register: (credentials: AuthCredentials) => Promise<UserOut>
  logout: () => Promise<void>
  clearSession: () => void
  updateUser: (user: UserOut) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserOut | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const current = await api.auth.me()
      setUser(current)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setUser(null)
      } else {
        setUser(null)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const login = useCallback(async (credentials: AuthCredentials) => {
    const logged = await api.auth.login(credentials)
    setUser(logged)
    return logged
  }, [])

  const register = useCallback(async (credentials: AuthCredentials) => {
    const created = await api.auth.register(credentials)
    setUser(created)
    return created
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.auth.logout()
    } finally {
      setUser(null)
    }
  }, [])

  const clearSession = useCallback(() => {
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider
      value={{ user, loading, refresh, login, register, logout, clearSession, updateUser: setUser }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth deve ser usado dentro de AuthProvider')
  }
  return ctx
}

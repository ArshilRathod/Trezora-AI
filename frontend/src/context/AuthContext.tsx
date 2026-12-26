import React, { createContext, useContext, useEffect, useState } from 'react'
import { api } from '../services/api'

export interface UserInfo {
  id: string
  email: string
  full_name: string
  role: string
  title?: string
}

interface AuthContextType {
  user: UserInfo | null
  isAuthenticated: boolean
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  switchDemoUser: (email: string) => Promise<UserInfo>
  logout: () => void
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  isAuthenticated: false,
  loading: true,
  login: async () => {},
  switchDemoUser: async () => {
    throw new Error('AuthProvider not initialized')
  },
  logout: () => {},
})

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserInfo | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const token = localStorage.getItem('trezora_token')
    if (!token) {
      setUser(null)
      setLoading(false)
      return
    }
    api
      .get('/auth/me')
      .then(({ data }) => setUser(data.user))
      .catch(() => {
        localStorage.removeItem('trezora_token')
        setUser(null)
      })
      .finally(() => setLoading(false))
  }, [])

  const login = async (email: string, password: string) => {
    const { data } = await api.post('/auth/login', { email: email.trim(), password })
    localStorage.setItem('trezora_token', data.access_token)
    setUser(data.user)
  }

  const switchDemoUser = async (email: string) => {
    const { data } = await api.post('/auth/demo-switch', { email: email.trim().toLowerCase() })
    localStorage.setItem('trezora_token', data.access_token)
    setUser(data.user)
    return data.user as UserInfo
  }

  const logout = () => {
    localStorage.removeItem('trezora_token')
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, isAuthenticated: !!user, loading, login, switchDemoUser, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)

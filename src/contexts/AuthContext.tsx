
import React, { createContext, useContext, useEffect, useState } from 'react'
import { AuthService, User, Session } from '@/lib/auth'

interface AuthContextType {
  user: User | null
  session: Session | null
  loading: boolean
  signUp: (email: string, password: string, fullName: string) => Promise<{ error: any }>
  signIn: (email: string, password: string) => Promise<{ error: any }>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // Check for existing session
    const checkSession = async () => {
      const token = localStorage.getItem('auth_token')
      if (token) {
        try {
          const user = await AuthService.validateSession(token)
          if (user) {
            setUser(user)
            setSession({
              id: '',
              user_id: user.id,
              token,
              expires_at: '',
              created_at: ''
            })
          } else {
            localStorage.removeItem('auth_token')
          }
        } catch (error) {
          console.error('Session validation error:', error)
          localStorage.removeItem('auth_token')
        }
      }
      setLoading(false)
    }

    checkSession()
  }, [])

  const signUp = async (email: string, password: string, fullName: string) => {
    try {
      const { user, session } = await AuthService.signUp(email, password, fullName)
      
      setUser(user)
      setSession(session)
      localStorage.setItem('auth_token', session.token)
      
      console.log('Sign up successful:', user)
      return { error: null }
    } catch (error: any) {
      console.error('Sign up error:', error)
      return { error }
    }
  }

  const signIn = async (email: string, password: string) => {
    try {
      const { user, session } = await AuthService.signIn(email, password)
      
      setUser(user)
      setSession(session)
      localStorage.setItem('auth_token', session.token)
      
      console.log('Sign in successful:', user)
      return { error: null }
    } catch (error: any) {
      console.error('Sign in error:', error)
      return { error }
    }
  }

  const signOut = async () => {
    try {
      const token = localStorage.getItem('auth_token')
      if (token) {
        await AuthService.signOut(token)
      }
    } catch (error) {
      console.error('Sign out error:', error)
    } finally {
      setUser(null)
      setSession(null)
      localStorage.removeItem('auth_token')
    }
  }

  const value = {
    user,
    session,
    loading,
    signUp,
    signIn,
    signOut
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

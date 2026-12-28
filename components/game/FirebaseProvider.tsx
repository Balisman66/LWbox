'use client'

import { onAuthStateChanged, type User } from 'firebase/auth'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { auth } from '@/lib/firebase/client'

interface FirebaseAuthContextValue {
  user: User | null
  authReady: boolean
}

const FirebaseAuthContext = createContext<FirebaseAuthContextValue>({
  user: null,
  authReady: false,
})

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [authReady, setAuthReady] = useState(false)

  useEffect(() => {
    try {
      const unsubscribe = onAuthStateChanged(
        auth,
        (nextUser) => {
          setUser(nextUser)
          setAuthReady(true)
        },
        (error) => {
          console.error('[firebase] auth state error:', error)
          setAuthReady(true)
        },
      )
      return unsubscribe
    } catch (error) {
      console.error('[firebase] failed to subscribe auth state:', error)
      setAuthReady(true)
      return undefined
    }
  }, [])

  return (
    <FirebaseAuthContext.Provider value={{ user, authReady }}>
      {children}
    </FirebaseAuthContext.Provider>
  )
}

export function useFirebaseAuth() {
  return useContext(FirebaseAuthContext)
}

import { createContext, useContext, useEffect, useState, type ReactNode } from "react"
import {
  DEMO_CREDENTIALS,
  STORAGE_KEY,
  type DemoUser,
} from "@/lib/demo-auth"
import { fetchMe } from "@/services/api/auth"
import { USE_BACKEND_API } from "@/services/api/client"

interface AuthContextType {
  user: DemoUser | null
  isAuthenticated: boolean
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>
  logout: () => void
  backendUserKind: "none" | "backend" | "demo"
}

const AuthContext = createContext<AuthContextType | null>(null)

function AuthProviderInner({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<DemoUser | null>(null)
  const [backendUserKind, setBackendUserKind] = useState<"none" | "backend" | "demo">("demo")

  useEffect(() => {
    let cancelled = false
    const stored = localStorage.getItem(STORAGE_KEY)
    let initialUser: DemoUser | null = null
    if (stored) {
      try {
        initialUser = JSON.parse(stored) as DemoUser
      } catch {
        localStorage.removeItem(STORAGE_KEY)
      }
    }
    if (initialUser) {
      setUser(initialUser)
    }
    if (!USE_BACKEND_API) {
      return
    }
    ;(async () => {
      try {
        const res = await fetchMe()
        if (cancelled) return
        setBackendUserKind(res.kind)
        if (res.user) {
          setUser((prev) => {
            if (res.kind === "backend") {
              const next: DemoUser = {
                name: res.user.name,
                email: res.user.email || prev?.email || DEMO_CREDENTIALS.email,
              }
              try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
              } catch {}
              return next
            }
            return prev ?? res.user
          })
        } else if (res.kind === "none") {
          setUser(null)
          try {
            localStorage.removeItem(STORAGE_KEY)
          } catch {}
        }
      } catch (err) {
        if (cancelled) return
        console.warn("[auth] backend me lookup failed, keeping current state", err)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const login = async (email: string, password: string) => {
    await new Promise((resolve) => setTimeout(resolve, 400))

    if (email !== DEMO_CREDENTIALS.email || password !== DEMO_CREDENTIALS.password) {
      return { success: false, error: "Invalid email or password." }
    }

    const demoUser: DemoUser = {
      name: "Staff User",
      email: DEMO_CREDENTIALS.email,
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(demoUser))
    setUser(demoUser)
    return { success: true }
  }

  const logout = () => {
    localStorage.removeItem(STORAGE_KEY)
    setUser(null)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        login,
        logout,
        backendUserKind,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function AuthProvider(props: { children: ReactNode }) {
  return <AuthProviderInner {...props} />
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error("useAuth must be used within AuthProvider")
  return ctx
}

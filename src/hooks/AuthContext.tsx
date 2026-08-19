import { createContext, useContext, useEffect, useState, type ReactNode } from "react"
import {
  DEMO_CREDENTIALS,
  STORAGE_KEY as DEMO_USER_STORAGE_KEY,
  type DemoUser,
} from "@/lib/demo-auth"
import {
  backendLogin,
  backendLogout,
  fetchMe,
  clearDemoUserStorage,
  persistDemoUser,
  getStoredDemoUser,
  type BackendLoginResult,
} from "@/services/api/auth"
import { USE_BACKEND_API, setOnUnauthorized } from "@/services/api/client"
import { useLocation, useNavigate } from "react-router-dom"

interface AuthContextType {
  user: DemoUser | null
  isAuthenticated: boolean
  authLoading: boolean
  login: (emailOrUsername: string, password: string) => Promise<{
    success: boolean
    error?: string
    backendDjangoSessionOk: boolean
    backendDjangoSessionStatus: "connected" | "missing" | "forbidden" | "unknown" | "error"
    backendDjangoSessionMessage?: string | undefined
  }>
  logout: () => void
  backendUserKind: "none" | "backend" | "demo"
}

const AuthContext = createContext<AuthContextType | null>(null)

function AuthProviderInner({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<DemoUser | null>(null)
  const [authLoading, setAuthLoading] = useState<boolean>(true)
  const [backendUserKind, setBackendUserKind] = useState<"none" | "backend" | "demo">("demo")
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    let cancelled = false
    let initialUser: DemoUser | null = getStoredDemoUser()
    if (initialUser) setUser(initialUser)

    setOnUnauthorized(() => {
      if (cancelled) return
      // Token invalide / expiré sur un appel API → logout et redirect /login
      clearDemoUserStorage()
      setUser(null)
      setBackendUserKind("none")
      try {
        navigate("/login", { replace: true, state: { from: location } })
      } catch {
        /* ignore navigate errors */
      }
    })

    if (!USE_BACKEND_API) {
      setAuthLoading(false)
      return () => {
        cancelled = true
        setOnUnauthorized(null)
      }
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
              persistDemoUser(next)
              return next
            }
            return prev ?? res.user
          })
        } else if (res.kind === "none") {
          setUser(null)
          clearDemoUserStorage()
        }
      } catch (err) {
        if (cancelled) return
        console.warn("[auth] backend me lookup failed, keeping current state", err)
      } finally {
        if (!cancelled) setAuthLoading(false)
      }
    })()
    // Fallback loading timeout au cas où fetchMe bloque
    const fallbackTimer = setTimeout(() => {
      if (!cancelled) setAuthLoading((cur) => (cur ? false : cur))
    }, 4000)
    return () => {
      cancelled = true
      clearTimeout(fallbackTimer)
      setOnUnauthorized(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const login = async (emailOrUsername: string, password: string) => {
    if (USE_BACKEND_API) {
      const res: BackendLoginResult = await backendLogin(emailOrUsername, password)
      if (res.success && res.kind === "backend") {
        setBackendUserKind("backend")
        setUser(res.user)
        return {
          success: true,
          backendDjangoSessionOk: res.django.ok,
          backendDjangoSessionStatus: res.django.status,
          backendDjangoSessionMessage: res.django.message,
        }
      }
      if (!res.success && res.kind === "backend") {
        return {
          success: false,
          error: res.error,
          backendDjangoSessionOk: res.django?.ok ?? false,
          backendDjangoSessionStatus: res.django?.status ?? "unknown",
          backendDjangoSessionMessage: res.django?.message,
        }
      }
      // Fallback demo uniquement si backend désactivé (ne devrait pas arriver ici)
    }

    // Legacy demo login (si USE_BACKEND_API=false ou fallback demo error non backend)
    await new Promise((resolve) => setTimeout(resolve, 400))
    if (emailOrUsername !== DEMO_CREDENTIALS.email || password !== DEMO_CREDENTIALS.password) {
      return {
        success: false,
        error: "Invalid email or password.",
        backendDjangoSessionOk: false,
        backendDjangoSessionStatus: "unknown" as const,
      }
    }
    const demoUser: DemoUser = {
      name: "Staff User",
      email: DEMO_CREDENTIALS.email,
    }
    persistDemoUser(demoUser)
    setBackendUserKind("demo")
    setUser(demoUser)
    return {
      success: true,
      backendDjangoSessionOk: false,
      backendDjangoSessionStatus: "unknown" as const,
      backendDjangoSessionMessage: "Demo mode login — Django backend session check skipped.",
    }
  }

  const logout = () => {
    ;(async () => {
      try {
        await backendLogout()
      } catch {
        /* déjà géré en interne */
      }
    })()
    setUser(null)
    setBackendUserKind("none")
    try {
      void DEMO_USER_STORAGE_KEY
    } catch {
      /* noop */
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        authLoading,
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

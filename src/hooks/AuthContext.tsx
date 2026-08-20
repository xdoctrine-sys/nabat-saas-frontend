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
  fetchMeWithSession,
  clearDemoUserStorage,
  persistDemoUser,
  getStoredDemoUser,
  type BackendLoginResult,
} from "@/services/api/auth"
import {
  USE_BACKEND_API,
  USE_DEMO_AUTH,
  clearStoredAuth,
  setOnUnauthorized,
} from "@/services/api/client"
import { useLocation, useNavigate } from "react-router-dom"

interface AuthContextType {
  user: DemoUser | null
  isAuthenticated: boolean
  authLoading: boolean
  backendSessionConnected: boolean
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
  const [backendSessionConnected, setBackendSessionConnected] = useState<boolean>(false)
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    let cancelled = false
    // -------- BUG FIX exigence #1 + #3 : JAMAIS setUser() AVANT /auth/me 200 --------
    // Anciennement : setUser(getStoredDemoUser()) immédiat → ProtectedRoute.isAuthenticated=true
    // → Settings / WhatsApp mount → useEffect → /saas/whatsapp/* 401 avant même login.
    //
    // Nouveau : on ne set PAS user depuis localStorage en mode backend avant vérification
    // /auth/me 200. backendSessionConnected est la SEULE source de vérité (avec user).
    //
    // En legacy/demo mode USE_DEMO_AUTH=true → on garde l'ancien comportement friendly.
    let initialUser: DemoUser | null = USE_DEMO_AUTH ? getStoredDemoUser() : null
    if (initialUser) {
      setUser(initialUser)
      if (!USE_BACKEND_API) setBackendSessionConnected(true)
    } else if (!USE_DEMO_AUTH) {
      // IMPORTANT : clear toute trace d'un ancien login DRF token stale en prod mode,
      // car sinon on a l'état "user non nul mais session cookie expirée" → ambigu.
      clearStoredAuth()
      clearDemoUserStorage()
    }

    setOnUnauthorized(() => {
      if (cancelled) return
      // Token invalide / expiré sur un appel API → logout et redirect /login
      clearDemoUserStorage()
      clearStoredAuth()
      setUser(null)
      setBackendSessionConnected(false)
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
      // -------- EXIGENCE #5 + #6 : MODE PRODUCTION (VITE_DEMO_AUTH=false) --------
      // La SEULE source d'authentification = SESSION DJANGO COOKIE (credentials:include).
      // localStorage ne sert qu'à cache infos UI non sensibles.
      //
      // On appelle fetchMeWithSession() → GET /auth/me/ credentials:include,
      // withAuth=false (pas de SaaS Token DRF fallback, on teste EXACTEMENT la
      // session cookie). Si OK → user authentifié dashboard ; si
      // 401 → redirect /login immédiatement.
      if (!USE_DEMO_AUTH) {
        try {
          const sessionRes = await fetchMeWithSession()
          if (cancelled) return
          if (sessionRes.ok) {
            // ---- Cookie session Django STAFF connectée → user authentifié ----
            setBackendUserKind("backend")
            setBackendSessionConnected(true)
            const demoLikeUser: DemoUser = sessionRes.raw
              ? {
                  name: sessionRes.raw.fullName || sessionRes.raw.username || "Staff User",
                  email: sessionRes.raw.email || sessionRes.raw.username || "",
                }
              : initialUser || { name: "Staff User", email: "" }
            persistDemoUser(demoLikeUser)
            setUser(demoLikeUser)
          } else {
            // ---- 401 session missing → nettoyer TOUTE trace d'auth local ----
            clearDemoUserStorage()
            clearStoredAuth()
            setUser(null)
            setBackendSessionConnected(false)
            setBackendUserKind("none")
            const curPath = location.pathname + location.search
            const isOnLogin =
              location.pathname === "/login" || location.pathname.startsWith("/login")
            if (!isOnLogin) {
              try {
                navigate("/login", {
                  replace: true,
                  state: {
                    from: location,
                    backendSessionMissing: true,
                    backendSessionMissingReason: sessionRes.message,
                  },
                })
              } catch {
                void 0
              }
            }
          }
        } catch (err) {
          if (cancelled) return
          clearDemoUserStorage()
          clearStoredAuth()
          setUser(null)
          setBackendSessionConnected(false)
          setBackendUserKind("none")
          const isOnLogin =
            location.pathname === "/login" || location.pathname.startsWith("/login")
          if (!isOnLogin) {
            try {
              navigate("/login", { replace: true, state: { from: location } })
            } catch {
              void 0
            }
          }
          if (typeof console !== "undefined") {
            try {
              console.warn("[auth] startup session cookie check threw, redirect /login", err)
            } catch {
              void 0
            }
          }
        } finally {
          if (!cancelled) setAuthLoading(false)
        }
        return
      }

      // -------- Legacy / DEV mode (VITE_DEMO_AUTH=true → par défaut) --------
      // On garde fetchMe() qui utilise SaaS Token DRF + fallback demo friendly
      // pour développer local sans backend.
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
          setBackendSessionConnected(true)
        } else if (res.kind === "none") {
          setUser(null)
          clearDemoUserStorage()
          setBackendSessionConnected(false)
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
    }, 6000)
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
        if (res.django?.ok) setBackendSessionConnected(true)
        setUser(res.user)
        return {
          success: true,
          backendDjangoSessionOk: res.django.ok,
          backendDjangoSessionStatus: res.django.status,
          backendDjangoSessionMessage: res.django.message,
        }
      }
      if (!res.success && res.kind === "backend") {
        if (!(res.django?.ok ?? false)) setBackendSessionConnected(false)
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
    setBackendSessionConnected(true)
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
    setBackendSessionConnected(false)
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
        isAuthenticated: USE_BACKEND_API
          ? backendSessionConnected && !!user
          : !!user,
        authLoading,
        backendSessionConnected,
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

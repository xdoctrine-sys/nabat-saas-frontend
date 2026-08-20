import { Navigate, useLocation } from "react-router-dom"
import { useAuth } from "@/hooks/AuthContext"
import type { ReactNode } from "react"
import { Loader2 } from "lucide-react"
import { USE_BACKEND_API } from "@/services/api/client"

function AuthLoadingScreen() {
  return (
    <div className="flex h-screen w-screen items-center justify-center bg-background text-muted-foreground">
      <div className="flex items-center gap-2 text-sm">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>Resuming session…</span>
      </div>
    </div>
  )
}

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, authLoading, backendSessionConnected, user } = useAuth()
  const location = useLocation()

  if (authLoading) {
    return <AuthLoadingScreen />
  }

  // -------- EXIGENCE #3 + #4 : AuthGate strict --------
  // Si USE_BACKEND_API=true : on autorise l'accès aux routes protégées
  // UNIQUEMENT si backendSessionConnected === true.
  //
  // backendSessionConnected est mis à true SEULEMENT APRES un appel
  // GET /api/auth/me/ credentials:include === 200 (dans AuthContext).
  //
  // Avantage : avant que /auth/me ne revienne, on est bloqué en
  // loading + /login → AUCUN composant WhatsApp / Settings / Orders
  // n'est monté → AUCUN appel /saas/whatsapp/* ne peut être lancé
  // avant une vraie session Django STAFF.
  const strictOk = USE_BACKEND_API
    ? backendSessionConnected && !!user && isAuthenticated
    : isAuthenticated && !!user

  if (!strictOk) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  return <>{children}</>
}

export function GuestRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, authLoading, backendSessionConnected, user } = useAuth()

  if (authLoading) {
    return <AuthLoadingScreen />
  }

  // Miroir du ProtectedGate : si backend session OK → déjà connecté → ne pas afficher /login
  const strictOk = USE_BACKEND_API
    ? backendSessionConnected && !!user && isAuthenticated
    : isAuthenticated && !!user

  if (strictOk) {
    return <Navigate to="/" replace />
  }

  return <>{children}</>
}

import { Navigate, useLocation } from "react-router-dom"
import { useAuth } from "@/hooks/AuthContext"
import type { ReactNode } from "react"
import { Loader2 } from "lucide-react"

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
  const { isAuthenticated, authLoading } = useAuth()
  const location = useLocation()

  if (authLoading) {
    return <AuthLoadingScreen />
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  return <>{children}</>
}

export function GuestRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, authLoading } = useAuth()

  if (authLoading) {
    return <AuthLoadingScreen />
  }
  if (isAuthenticated) {
    return <Navigate to="/" replace />
  }

  return <>{children}</>
}

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useState } from "react"
import { useAuth } from "@/hooks/AuthContext"
import { useNavigate } from "react-router-dom"
import { useToast } from "@/components/ui/toast"

export function LoginForm({
  className,
  ...props
}: React.ComponentPropsWithoutRef<"div">) {
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const { login } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    const result = await login(username, password)
    setLoading(false)
    if (result.success) {
      // EXIGENCE #4 : Si le login SaaS a marché MAIS que la session Django
      // STAFF cookie n'a pas été créée → afficher un toast EXPLICITE et
      // NE PAS FAIRE COMME SI TOUT ÉTAIT OK côté backend.
      if (!result.backendDjangoSessionOk) {
        try {
          toast({
            variant: "destructive",
            title:
              result.backendDjangoSessionStatus === "missing"
                ? "Backend Django Session Missing"
                : "Backend Django Session Incomplete",
            description:
              result.backendDjangoSessionMessage ??
              "Login accepted locally (DRF token OK), but backend Django session cookie was not created.",
            duration: 9000,
          })
        } catch {
          void 0
        }
      } else {
        // EXIGENCE #3 : Success backend session connectée
        try {
          toast({
            variant: "default",
            title: "Backend Staff Session Connected",
            description:
              result.backendDjangoSessionMessage ??
              "DRF token OK + Django session staff/superuser connectée.",
            duration: 4000,
          })
        } catch {
          void 0
        }
      }
      navigate("/", { replace: true })
    } else {
      setError(result.error ?? "Login failed.")
    }
  }

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card>
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex aspect-square size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <span className="text-lg font-bold">N</span>
          </div>
          <CardTitle className="text-xl">Welcome to Nabat</CardTitle>
          <p className="text-sm text-muted-foreground">Sign in to your staff account</p>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit}>
            <div className="grid gap-6">
              <div className="grid gap-2">
                <Label htmlFor="username">Username</Label>
                <Input
                  id="username"
                  type="text"
                  placeholder="Enter your Django username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                />
              </div>
              <div className="grid gap-2">
                <div className="flex items-center">
                  <Label htmlFor="password">Password</Label>
                </div>
                <Input
                  id="password"
                  type="password"
                  placeholder="demo123"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                />
              </div>
              {error && (
                <p className="text-sm font-medium text-destructive">{error}</p>
              )}
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Signing in..." : "Login"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
      <div className="text-balance text-center text-xs text-muted-foreground">
        Sign in with your Nabat staff account. Demo credentials (when enabled):{" "}
        <span className="font-medium text-foreground">staff@nabat.demo</span> /{" "}
        <span className="font-medium text-foreground">demo123</span>
      </div>
    </div>
  )
}

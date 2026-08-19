import * as React from "react"

export interface ToastItem {
  id: string
  variant?: "default" | "success" | "destructive" | "warning" | "info"
  title?: string
  description?: string
  duration?: number
}

interface ToastContextValue {
  toasts: ToastItem[]
  toast: (opts: Omit<ToastItem, "id">) => void
  dismiss: (id: string) => void
}

const ToastContext = React.createContext<ToastContextValue | null>(null)

function newId(): string {
  return `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`
}

export function ToasterProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastItem[]>([])
  const timers = React.useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map())

  const dismiss = React.useCallback((id: string) => {
    const t = timers.current.get(id)
    if (t) {
      clearTimeout(t)
      timers.current.delete(id)
    }
    setToasts((list) => list.filter((x) => x.id !== id))
  }, [])

  const toast = React.useCallback<ToastContextValue["toast"]>((opts) => {
    const id = newId()
    const duration = opts.duration ?? 4200
    const item: ToastItem = { id, ...opts }
    setToasts((list) => [...list, item])
    if (duration > 0) {
      const t = setTimeout(() => dismiss(id), duration)
      timers.current.set(id, t)
    }
  }, [dismiss])

  const value = React.useMemo<ToastContextValue>(() => ({ toasts, toast, dismiss }), [toasts, toast, dismiss])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToasterViewport />
    </ToastContext.Provider>
  )
}

export function useToast(): Pick<ToastContextValue, "toast" | "dismiss"> {
  const ctx = React.useContext(ToastContext)
  // EXIGENCE RÈGLES HOOKS REACT — hooks TOUJOURS appelés inconditionnellement.
  // On définit les versions fallback console en dehors de tout if.
  const fallbackToast = React.useCallback<ToastContextValue["toast"]>((opts) => {
    const line = [opts.title, opts.description].filter(Boolean).join(" — ")
    if (opts.variant === "destructive") console.error("[toast:error]", line)
    else if (opts.variant === "warning") console.warn("[toast:warn]", line)
    else if (opts.variant === "info") console.info("[toast:info]", line)
    else console.info("[toast]", line)
  }, [])
  const fallbackDismiss = React.useCallback((_id: string) => {
    // no-op : pas de toast provider, donc rien à dismiss
    void _id
  }, [])
  const fallbackMemo = React.useMemo(
    () => ({ toast: fallbackToast, dismiss: fallbackDismiss }),
    [fallbackToast, fallbackDismiss]
  )
  if (!ctx) {
    return fallbackMemo
  }
  return { toast: ctx.toast, dismiss: ctx.dismiss }
}

function ToasterViewport() {
  const ctx = React.useContext(ToastContext)
  if (!ctx) return null
  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed inset-0 z-[9999] flex flex-col items-end justify-end gap-2 p-4 sm:p-6"
    >
      {ctx.toasts.map((t) => (
        <ToastCard key={t.id} item={t} onClose={() => ctx.dismiss(t.id)} />
      ))}
    </div>
  )
}

function ToastCard({ item, onClose }: { item: ToastItem; onClose: () => void }) {
  const variant = item.variant ?? "default"
  const tone =
    variant === "destructive"
      ? "border-destructive/60 bg-destructive text-destructive-foreground"
      : variant === "success"
        ? "border-emerald-500/50 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-100"
        : variant === "warning"
          ? "border-amber-500/40 bg-amber-50 text-amber-900 dark:bg-amber-950/70 dark:text-amber-100"
          : variant === "info"
            ? "border-sky-500/40 bg-sky-50 text-sky-900 dark:bg-sky-950/70 dark:text-sky-100"
            : "border-border bg-background text-foreground"
  return (
    <div
      role="status"
      className={`pointer-events-auto max-w-sm w-full sm:w-80 overflow-hidden rounded-lg border shadow-lg backdrop-blur-sm ${tone}`}
    >
      <div className="flex items-start gap-3 p-3">
        <div className="min-w-0 flex-1">
          {item.title ? <div className="text-[13px] font-semibold leading-tight">{item.title}</div> : null}
          {item.description ? (
            <div className="mt-0.5 text-[12px] leading-snug opacity-90">{item.description}</div>
          ) : null}
        </div>
        <button
          type="button"
          aria-label="Dismiss"
          onClick={onClose}
          className="shrink-0 rounded p-1 text-current/70 opacity-80 transition hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>
    </div>
  )
}

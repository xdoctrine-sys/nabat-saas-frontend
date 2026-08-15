import * as React from "react"

export type PwaUpdatePrompt =
  | { state: "idle" }
  | { state: "prompt"; apply: () => void }

interface PwaContextValue {
  updatePrompt: PwaUpdatePrompt
  triggerUpdateCheck: () => void
  dismiss: () => void
  offlineReady: boolean
}

const PwaContext = React.createContext<PwaContextValue | null>(null)

declare global {
  interface WindowEventMap {
    beforeinstallprompt: Event & {
      prompt: () => Promise<void>
      userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
    }
  }
}

interface RegisterSWOptionsLike {
  immediate?: boolean
  onNeedRefresh?: () => void
  onOfflineReady?: () => void
  onRegisteredSW?: (
    scriptUrl: string,
    registration: ServiceWorkerRegistration | undefined
  ) => void
  onRegisterError?: (error: unknown) => void
}

type RegisterFn = (
  opts?: RegisterSWOptionsLike
) => (reloadPage?: boolean) => Promise<ServiceWorkerRegistration | undefined> | Promise<void>

interface PwaProviderProps {
  children: React.ReactNode
  register: RegisterFn
}

export function PwaProvider({ children, register }: PwaProviderProps) {
  const [updatePrompt, setUpdatePrompt] = React.useState<PwaUpdatePrompt>({
    state: "idle",
  })
  const [offlineReady, setOfflineReady] = React.useState(false)
  const regRef = React.useRef<ServiceWorkerRegistration | null>(null)
  const callbacksAttached = React.useRef(false)

  const triggerUpdateCheck = React.useCallback(() => {
    void (async () => {
      try {
        const reg =
          regRef.current ??
          ("serviceWorker" in navigator
            ? await navigator.serviceWorker.getRegistration()
            : undefined)
        if (reg && typeof (reg as { update?: () => Promise<unknown> }).update === "function") {
          await (reg as { update: () => Promise<unknown> }).update()
        }
      } catch {
        /* no-op */
      }
    })()
  }, [])

  const dismiss = React.useCallback(() => {
    setUpdatePrompt({ state: "idle" })
  }, [])

  const apply = React.useCallback(() => {
    void (async () => {
      try {
        const reg = regRef.current
        if (reg?.waiting && typeof reg.waiting.postMessage === "function") {
          ;(reg.waiting as ServiceWorker).postMessage({ type: "SKIP_WAITING" })
        }
        if (typeof location !== "undefined") {
          setTimeout(() => {
            try {
              location.reload()
            } catch {
              /* no-op */
            }
          }, 250)
        }
      } catch {
        /* no-op */
      }
    })()
  }, [])

  React.useEffect(() => {
    if (callbacksAttached.current) return
    callbacksAttached.current = true
    const updateFn = register({
      immediate: true,
      onNeedRefresh: () => {
        setUpdatePrompt({ state: "prompt", apply })
      },
      onOfflineReady: () => {
        setOfflineReady(true)
      },
      onRegisteredSW: (_url, registration) => {
        regRef.current = registration ?? null
        if (registration && typeof window !== "undefined") {
          try {
            registration.addEventListener("updatefound", () => {
              const installing = registration.installing
              if (!installing) return
              installing.addEventListener("statechange", () => {
                if (installing.state === "installed" && registration.active) {
                  setUpdatePrompt({ state: "prompt", apply })
                }
              })
            })
          } catch {
            /* no-op */
          }
        }
      },
      onRegisterError: () => {
        setUpdatePrompt({ state: "idle" })
      },
    })
    void (async () => {
      try {
        const res = await updateFn?.(false)
        if (res && typeof res === "object" && "installing" in res) {
          regRef.current = (res as ServiceWorkerRegistration) ?? regRef.current
        }
      } catch {
        /* no-op */
      }
    })()
  }, [register, apply])

  const value = React.useMemo<PwaContextValue>(
    () => ({
      updatePrompt,
      offlineReady,
      triggerUpdateCheck,
      dismiss,
    }),
    [updatePrompt, offlineReady, triggerUpdateCheck, dismiss]
  )

  return <PwaContext.Provider value={value}>{children}</PwaContext.Provider>
}

export function usePwa(): PwaContextValue {
  const ctx = React.useContext(PwaContext)
  if (!ctx) {
    return {
      updatePrompt: { state: "idle" },
      offlineReady: false,
      triggerUpdateCheck: () => {},
      dismiss: () => {},
    }
  }
  return ctx
}

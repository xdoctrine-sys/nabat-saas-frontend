import * as React from "react"

export type PwaUpdatePrompt =
  | { state: "idle" }
  | { state: "prompt"; apply: () => void }

export type PwaUpdateCheckResult =
  | { state: "no-update" }
  | { state: "update-available"; apply: () => void }
  | { state: "unsupported" }
  | { state: "error"; error: string }

interface PwaContextValue {
  updatePrompt: PwaUpdatePrompt
  triggerUpdateCheck: () => Promise<PwaUpdateCheckResult>
  triggerUpdateCheckFireForget: () => void
  dismiss: () => void
  offlineReady: boolean
  applyingUpdate: boolean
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
  const [applyingUpdate, setApplyingUpdate] = React.useState(false)
  const regRef = React.useRef<ServiceWorkerRegistration | null>(null)
  const callbacksAttached = React.useRef(false)

  const applyNow = React.useCallback(async (): Promise<void> => {
    try {
      setApplyingUpdate(true)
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
        }, 300)
      }
    } finally {
      setApplyingUpdate(false)
    }
  }, [])

  const triggerUpdateCheck = React.useCallback(async (): Promise<PwaUpdateCheckResult> => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
      return { state: "unsupported" }
    }
    try {
      const promptApply = (): PwaUpdateCheckResult => {
        const apply = () => { void applyNow() }
        setUpdatePrompt({ state: "prompt", apply })
        return { state: "update-available", apply }
      }
      const reg =
        regRef.current ??
        (await (navigator.serviceWorker.getRegistration().catch(() => undefined)))
      if (!reg) {
        return { state: "no-update" }
      }
      const hadWaiting = !!reg.waiting
      if (hadWaiting) return promptApply()
      const startInstalling = reg.installing ?? null
      let foundInstalling = !!startInstalling
      let didWaitForInstalling = false
      if (!foundInstalling && typeof (reg as unknown as { update?: () => Promise<unknown> }).update === "function") {
        try {
          await (reg as unknown as { update: () => Promise<unknown> }).update()
          if (reg.waiting) return promptApply()
          if (reg.installing) {
            foundInstalling = true
            didWaitForInstalling = true
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err)
          return { state: "error", error: msg }
        }
      }
      if (foundInstalling) {
        const installing = reg.installing ?? startInstalling
        if (installing) {
          const waitPromise = new Promise<boolean>((resolve) => {
            const onState = () => {
              try {
                if (installing.state === "installed") {
                  resolve(!!(reg.active || reg.waiting))
                  return
                }
                if (installing.state === "redundant") {
                  resolve(false)
                  return
                }
              } catch {
                resolve(false)
              }
            }
            onState()
            if (installing.state === "installing") {
              installing.addEventListener("statechange", onState, { once: false })
              setTimeout(() => {
                try { installing.removeEventListener("statechange", onState) } catch { /* no-op */ }
                resolve(!!(reg.waiting || reg.active))
              }, didWaitForInstalling ? 10000 : 3000)
            }
          })
          const available = await Promise.race([
            waitPromise,
            new Promise<boolean>((r) => setTimeout(() => r(false), 12000)),
          ])
          if (available || reg.waiting) return promptApply()
        }
      }
      return { state: "no-update" }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      return { state: "error", error: msg }
    }
  }, [applyNow])

  const triggerUpdateCheckFireForget = React.useCallback(() => {
    void triggerUpdateCheck()
  }, [triggerUpdateCheck])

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
        setUpdatePrompt({ state: "prompt", apply: () => { void applyNow() } })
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
                if (installing.state === "installed") {
                  try {
                    const claimNow = registration.active || registration.waiting
                    if (claimNow) {
                      setUpdatePrompt({ state: "prompt", apply: () => { void applyNow() } })
                    }
                  } catch {
                    /* no-op */
                  }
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
      triggerUpdateCheckFireForget,
      dismiss,
      applyingUpdate,
    }),
    [updatePrompt, offlineReady, triggerUpdateCheck, triggerUpdateCheckFireForget, dismiss, applyingUpdate]
  )

  return <PwaContext.Provider value={value}>{children}</PwaContext.Provider>
}

export function usePwa(): PwaContextValue {
  const ctx = React.useContext(PwaContext)
  if (!ctx) {
    return {
      updatePrompt: { state: "idle" },
      offlineReady: false,
      applyingUpdate: false,
      triggerUpdateCheck: async () => ({ state: "unsupported" }),
      triggerUpdateCheckFireForget: () => {},
      dismiss: () => {},
    }
  }
  return ctx
}

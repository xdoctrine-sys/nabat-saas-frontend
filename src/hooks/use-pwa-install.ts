import * as React from "react"

declare global {
  interface WindowEventMap {
    beforeinstallprompt: BeforeInstallPromptEvent
    appinstalled: Event
  }
}

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[]
  prompt(): Promise<void>
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>
}

export interface UsePwaInstallReturn {
  appVersion: string
  canInstall: boolean
  isStandalone: boolean
  serviceWorkerReady: boolean
  serviceWorkerState: "unsupported" | "installing" | "waiting" | "active" | "not-installed"
  manifestValid: boolean | null
  installPromptAvailable: boolean
  scope: string | null
  startUrl: string | null
  installApp: () => Promise<boolean>
  checkForUpdate: () => Promise<boolean>
  refreshStatus: () => Promise<void>
}

function getAppVersion(): string {
  try {
    const fromEnv = (import.meta as unknown as { env?: Record<string, unknown> })?.env
    if (fromEnv) {
      const v = fromEnv.VITE_APP_VERSION
      if (typeof v === "string" && v.trim()) return v.trim()
    }
  } catch {
    /* no-op */
  }
  try {
    const globalV = (globalThis as unknown as { __NABAT_APP_VERSION__?: unknown }).__NABAT_APP_VERSION__
    if (typeof globalV === "string" && globalV.trim()) return globalV.trim()
  } catch {
    /* no-op */
  }
  return "dev"
}

function getIsStandalone(): boolean {
  if (typeof window === "undefined") return false
  try {
    const nav = navigator as unknown as {
      standalone?: boolean
      getInstalledRelatedApps?: () => Promise<unknown[]>
    }
    if (typeof nav.standalone === "boolean") return nav.standalone
    if (typeof window.matchMedia === "function") {
      const mq = window.matchMedia("(display-mode: standalone)")
      if (mq && typeof mq.matches === "boolean") return mq.matches
    }
    if (typeof document !== "undefined") {
      const d = document as unknown as { isStandalone?: boolean }
      if (typeof d.isStandalone === "boolean") return d.isStandalone
    }
  } catch {
    /* no-op */
  }
  return false
}

function findManifestLink(): HTMLLinkElement | null {
  if (typeof document === "undefined") return null
  const links = document.querySelectorAll<HTMLLinkElement>('link[rel="manifest"], link[rel="pwa-manifest"]')
  for (let i = 0; i < links.length; i++) {
    const l = links.item(i)
    if (l && typeof l.href === "string" && l.href) return l
  }
  return null
}

async function probeManifestValid(): Promise<{ valid: boolean | null; startUrl: string | null; scope: string | null }> {
  const link = findManifestLink()
  if (!link) return { valid: false, startUrl: null, scope: null }
  try {
    const href = link.href
    const resp = await fetch(href, { credentials: "same-origin" })
    if (!resp.ok) return { valid: false, startUrl: null, scope: null }
    const text = await resp.text()
    if (!text || !text.trim()) return { valid: false, startUrl: null, scope: null }
    const obj = JSON.parse(text) as Record<string, unknown>
    const startUrl = typeof obj.start_url === "string" ? obj.start_url : (typeof location !== "undefined" ? "/" : null)
    const scope = typeof obj.scope === "string" ? obj.scope : (typeof location !== "undefined" ? "/" : null)
    const hasName = typeof obj.name === "string" || typeof obj.short_name === "string"
    const hasIcons = Array.isArray(obj.icons) && (obj.icons as unknown[]).length > 0
    const valid = hasName && hasIcons
    return { valid, startUrl, scope }
  } catch {
    return { valid: null, startUrl: null, scope: null }
  }
}

export function usePwaInstall(): UsePwaInstallReturn {
  const deferredPromptRef = React.useRef<BeforeInstallPromptEvent | null>(null)
  const [appVersion] = React.useState<string>(() => getAppVersion())
  const [canInstall, setCanInstall] = React.useState<boolean>(false)
  const [installPromptAvailable, setInstallPromptAvailable] = React.useState<boolean>(false)
  const [isStandalone, setIsStandalone] = React.useState<boolean>(() => getIsStandalone())
  const [serviceWorkerState, setServiceWorkerState] = React.useState<UsePwaInstallReturn["serviceWorkerState"]>("not-installed")
  const [manifestValid, setManifestValid] = React.useState<boolean | null>(null)
  const [scope, setScope] = React.useState<string | null>(null)
  const [startUrl, setStartUrl] = React.useState<string | null>(null)

  const refreshStatus = React.useCallback(async () => {
    setIsStandalone(getIsStandalone())
    const manifest = await probeManifestValid()
    setManifestValid(manifest.valid)
    setStartUrl(manifest.startUrl)
    setScope(manifest.scope)
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
      setServiceWorkerState("unsupported")
      return
    }
    try {
      const reg = await navigator.serviceWorker.getRegistration()
      if (!reg) {
        setServiceWorkerState("not-installed")
        return
      }
      if (reg.installing) setServiceWorkerState("installing")
      else if (reg.waiting) setServiceWorkerState("waiting")
      else if (reg.active) setServiceWorkerState("active")
      else setServiceWorkerState("not-installed")
    } catch {
      setServiceWorkerState("not-installed")
    }
  }, [])

  React.useEffect(() => {
    void refreshStatus()
    if (typeof window === "undefined") return
    const onBeforeInstall = (e: BeforeInstallPromptEvent) => {
      e.preventDefault()
      deferredPromptRef.current = e
      setInstallPromptAvailable(true)
      setCanInstall(!getIsStandalone())
    }
    const onAppInstalled = () => {
      deferredPromptRef.current = null
      setInstallPromptAvailable(false)
      setCanInstall(false)
      setIsStandalone(true)
      void refreshStatus()
    }
    window.addEventListener("beforeinstallprompt", onBeforeInstall as EventListener)
    window.addEventListener("appinstalled", onAppInstalled)
    let onMedia: ((e: MediaQueryListEvent) => void) | null = null
    try {
      const mql = window.matchMedia("(display-mode: standalone)")
      onMedia = () => setIsStandalone(getIsStandalone())
      if (typeof mql.addEventListener === "function") mql.addEventListener("change", onMedia)
      else if (typeof (mql as unknown as { addListener?: (f: () => void) => void }).addListener === "function") {
        (mql as unknown as { addListener: (f: () => void) => void }).addListener(onMedia)
      }
    } catch {
      /* no-op */
    }
    let controllerTimer: ReturnType<typeof setInterval> | null = null
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      controllerTimer = setInterval(() => {
        void (async () => {
          try {
            const reg = await navigator.serviceWorker.getRegistration()
            if (!reg) {
              setServiceWorkerState("not-installed")
              return
            }
            if (reg.installing) setServiceWorkerState("installing")
            else if (reg.waiting) setServiceWorkerState("waiting")
            else if (reg.active) setServiceWorkerState("active")
          } catch {
            /* no-op */
          }
        })()
      }, 2000)
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall as EventListener)
      window.removeEventListener("appinstalled", onAppInstalled)
      if (onMedia) {
        try {
          const mql = window.matchMedia("(display-mode: standalone)")
          if (typeof mql.removeEventListener === "function") mql.removeEventListener("change", onMedia)
          else if (typeof (mql as unknown as { removeListener?: (f: () => void) => void }).removeListener === "function") {
            (mql as unknown as { removeListener: (f: () => void) => void }).removeListener(onMedia)
          }
        } catch {
          /* no-op */
        }
      }
      if (controllerTimer) clearInterval(controllerTimer)
    }
  }, [refreshStatus])

  const installApp = React.useCallback(async (): Promise<boolean> => {
    if (isStandalone) return false
    const prompt = deferredPromptRef.current
    if (!prompt) return false
    try {
      await prompt.prompt()
      const choice = await prompt.userChoice
      const accepted = choice?.outcome === "accepted"
      if (accepted) {
        deferredPromptRef.current = null
        setInstallPromptAvailable(false)
        setCanInstall(false)
        setIsStandalone(true)
      }
      return accepted
    } catch {
      return false
    }
  }, [isStandalone])

  const checkForUpdate = React.useCallback(async (): Promise<boolean> => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return false
    try {
      const reg = await navigator.serviceWorker.getRegistration()
      if (!reg || typeof (reg as unknown as { update?: () => Promise<unknown> }).update !== "function") return false
      await (reg as unknown as { update: () => Promise<unknown> }).update()
      void refreshStatus()
      return true
    } catch {
      return false
    }
  }, [refreshStatus])

  const serviceWorkerReady = serviceWorkerState === "active"

  return {
    appVersion,
    canInstall,
    isStandalone,
    serviceWorkerReady,
    serviceWorkerState,
    manifestValid,
    installPromptAvailable,
    scope,
    startUrl,
    installApp,
    checkForUpdate,
    refreshStatus,
  }
}

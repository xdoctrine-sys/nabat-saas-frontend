export type DisplayMode = "standalone" | "fullscreen" | "minimal-ui" | "browser"

export interface PwaSettings {
  enabled: boolean
  appName: string
  shortName: string
  description: string
  themeColor: string
  backgroundColor: string
  iconDataUrl?: string | null
  maskableIconDataUrl?: string | null
  startUrl: string
  displayMode: DisplayMode
  versionTag?: string
}

const STORAGE_KEY = "nabat.settings.pwa.v1"

export const DEFAULT_PWA_SETTINGS: PwaSettings = {
  enabled: true,
  appName: "Nabat SaaS",
  shortName: "Nabat",
  description: "Nabat Plants, Pots and Garden Care SaaS — Qatar",
  themeColor: "#1E784B",
  backgroundColor: "#ffffff",
  iconDataUrl: null,
  maskableIconDataUrl: null,
  startUrl: "/",
  displayMode: "standalone",
  versionTag: "v0.0.0-demo",
}

function safeParse(raw: string | null): PwaSettings | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<PwaSettings>
    if (!parsed || typeof parsed !== "object") return null
    return { ...DEFAULT_PWA_SETTINGS, ...parsed }
  } catch {
    return null
  }
}

export function getPwaSettings(): PwaSettings {
  if (typeof window === "undefined") return { ...DEFAULT_PWA_SETTINGS }
  const fromStorage = safeParse(window.localStorage.getItem(STORAGE_KEY))
  return fromStorage ?? { ...DEFAULT_PWA_SETTINGS }
}

export function updatePwaSettings(patch: Partial<PwaSettings>): PwaSettings {
  const next: PwaSettings = { ...getPwaSettings(), ...patch }
  if (typeof window !== "undefined") {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  }
  return next
}

export function resetPwaSettings(): PwaSettings {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(STORAGE_KEY)
  }
  return { ...DEFAULT_PWA_SETTINGS }
}

export interface RuntimePwaStatus {
  serviceWorker: "unsupported" | "not-installed" | "installed"
  manifest: "unsupported" | "invalid" | "valid" | "not-applied"
  installable: boolean
  installPromptAvailable: boolean
  currentVersion: string
  canUpdate: boolean
  scope?: string
  scriptUrl?: string
  canSkipWaiting?: boolean
}

export async function readRuntimePwaStatus(): Promise<RuntimePwaStatus> {
  const settings = getPwaSettings()
  if (typeof navigator === "undefined") {
    return {
      serviceWorker: "unsupported",
      manifest: "unsupported",
      installable: false,
      installPromptAvailable: false,
      currentVersion: settings.versionTag ?? DEFAULT_PWA_SETTINGS.versionTag!,
      canUpdate: false,
    }
  }
  const hasServiceWorker = "serviceWorker" in navigator
  let sw: RuntimePwaStatus["serviceWorker"] = "unsupported"
  let scope: string | undefined
  let scriptUrl: string | undefined
  if (hasServiceWorker) {
    try {
      const reg = await navigator.serviceWorker.getRegistration()
      if (reg) {
        sw = "installed"
        scope = reg.scope
        scriptUrl = reg.active?.scriptURL || reg.waiting?.scriptURL || reg.installing?.scriptURL
      } else {
        sw = "not-installed"
      }
    } catch {
      sw = "not-installed"
    }
  }
  let manifest: RuntimePwaStatus["manifest"] = "unsupported"
  if (typeof document !== "undefined") {
    const link = document.querySelector('link[rel="manifest"]') as HTMLLinkElement | null
    if (!link) {
      manifest = "not-applied"
    } else {
      try {
        const r = await fetch(link.href, { credentials: "omit" })
        if (!r.ok) {
          manifest = "invalid"
        } else {
          const json = await r.json()
          manifest = json && typeof json.name === "string" ? "valid" : "invalid"
        }
      } catch {
        manifest = "invalid"
      }
    }
  }
  const installable =
    sw === "installed" && manifest === "valid" && settings.enabled
  const installPromptAvailable =
    typeof window !== "undefined" && Boolean((window as { __nabatBeforeInstallPromptEvent?: unknown }).__nabatBeforeInstallPromptEvent)
  const canUpdate = hasServiceWorker &&
    (() => {
      try {
        const r = (navigator.serviceWorker.controller
          ? ((navigator.serviceWorker as unknown as { controller?: { state?: string } }).controller?.state === "activated" || true)
          : false) as boolean
        void r
        return true
      } catch {
        return false
      }
    })()
  return {
    serviceWorker: sw,
    manifest,
    installable,
    installPromptAvailable,
    currentVersion: settings.versionTag ?? DEFAULT_PWA_SETTINGS.versionTag!,
    canUpdate,
    scope,
    scriptUrl,
  }
}

export interface PwaPublicConfigMeta {
  envKeys: {
    appName: string
    shortName: string
    description: string
    themeColor: string
    backgroundColor: string
    startUrl: string
    displayMode: string
    versionTag: string
  }
}

export function getPwaPublicConfigMeta(): PwaPublicConfigMeta {
  return {
    envKeys: {
      appName: "VITE_PWA_APP_NAME",
      shortName: "VITE_PWA_SHORT_NAME",
      description: "VITE_PWA_DESCRIPTION",
      themeColor: "VITE_PWA_THEME_COLOR",
      backgroundColor: "VITE_PWA_BG_COLOR",
      startUrl: "VITE_PWA_START_URL",
      displayMode: "VITE_PWA_DISPLAY",
      versionTag: "VITE_PWA_VERSION",
    },
  }
}

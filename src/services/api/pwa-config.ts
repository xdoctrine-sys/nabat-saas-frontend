import * as React from "react"
import { apiFetch, USE_BACKEND_API, getStoredToken } from "./client"
import type { BackendFetchError } from "./products"

export interface BuildTimePwaConfig {
  appName: string
  shortName: string
  description: string
  themeColor: string
  backgroundColor: string
  startUrl: string
  scope: string
  display: "standalone" | "fullscreen" | "minimal-ui" | "browser"
  displayOverride: string[]
  orientation: "any" | "landscape" | "portrait" | "natural" | string
  icon192Url: string
  icon512Url: string
  maskableIconUrl: string
  manifestUrl: string | null
  version: string
}

export interface BackendPwaConfigPayload {
  app_name?: string
  short_name?: string
  description?: string
  theme_color?: string
  background_color?: string
  start_url?: string
  scope?: string
  display?: string
  orientation?: string
  logo_url?: string
  icon_192_url?: string
  icon_512_url?: string
  maskable_icon_url?: string
  version?: string
}

export interface ResolvedPwaConfig {
  buildTime: BuildTimePwaConfig
  runtime: BackendPwaConfigPayload | null
  source: "build" | "runtime" | "merge"
}

function readBuildTimeEnv(): Record<string, string> {
  const raw = (globalThis as unknown as { importMeta?: unknown }).importMeta
  let env: Record<string, unknown> | undefined
  try {
    env = (import.meta as unknown as { env?: Record<string, unknown> }).env
  } catch {
    env = undefined
  }
  const out: Record<string, string> = {}
  if (env && typeof env === "object") {
    for (const [k, v] of Object.entries(env)) {
      if (typeof v === "string") out[k] = v
    }
  }
  if (typeof raw === "object" && raw != null) {
    const env2 = (raw as { env?: Record<string, unknown> }).env
    if (env2 && typeof env2 === "object") {
      for (const [k, v] of Object.entries(env2)) {
        if (typeof v === "string" && !(k in out)) out[k] = v
      }
    }
  }
  return out
}

export function readBuildTimePwaConfig(): BuildTimePwaConfig {
  const env = readBuildTimeEnv()
  const appVersion =
    env.VITE_APP_VERSION ||
    env.VITE_PWA_VERSION ||
    (typeof (globalThis as unknown as { __NABAT_APP_VERSION__?: string }).__NABAT_APP_VERSION__ === "string"
      ? (globalThis as unknown as { __NABAT_APP_VERSION__: string }).__NABAT_APP_VERSION__
      : "dev")
  const manifestUrl =
    typeof document !== "undefined"
      ? document.querySelector<HTMLLinkElement>('link[rel="manifest"]')?.href ?? null
      : null
  return {
    appName: env.VITE_PWA_APP_NAME ?? "Nabat SaaS",
    shortName: env.VITE_PWA_SHORT_NAME ?? "Nabat",
    description: env.VITE_PWA_DESCRIPTION ?? "Nabat Plants, Pots and Garden Care SaaS — Qatar",
    themeColor: env.VITE_PWA_THEME_COLOR ?? "#1E784B",
    backgroundColor: env.VITE_PWA_BG_COLOR ?? "#ffffff",
    startUrl: env.VITE_PWA_START_URL ?? "/",
    scope: "/",
    display: ((env.VITE_PWA_DISPLAY as BuildTimePwaConfig["display"]) ?? "standalone"),
    displayOverride: ["window-controls-overlay", "standalone"],
    orientation: env.VITE_PWA_ORIENTATION ?? "landscape",
    icon192Url: "/pwa/icon-192.png",
    icon512Url: "/pwa/icon-512.png",
    maskableIconUrl: "/pwa/maskable-512.png",
    manifestUrl,
    version: appVersion,
  }
}

function mergeConfigs(build: BuildTimePwaConfig, runtime: BackendPwaConfigPayload | null): ResolvedPwaConfig {
  if (!runtime) return { buildTime: build, runtime: null, source: "build" }
  const anyRuntime = Boolean(
    runtime.app_name ||
    runtime.short_name ||
    runtime.description ||
    runtime.theme_color ||
    runtime.background_color ||
    runtime.start_url ||
    runtime.scope ||
    runtime.display ||
    runtime.orientation ||
    runtime.logo_url ||
    runtime.icon_192_url ||
    runtime.icon_512_url ||
    runtime.maskable_icon_url ||
    runtime.version
  )
  return { buildTime: build, runtime, source: anyRuntime ? "merge" : "build" }
}

export async function fetchPwaConfigBackend(): Promise<BackendPwaConfigPayload | null> {
  if (!USE_BACKEND_API) return null
  if (typeof window === "undefined") return null
  const tok = getStoredToken()
  if (!tok) return null
  try {
    const resp = await apiFetch<BackendPwaConfigPayload>("/saas/pwa-config/", { method: "GET" })
    if (!resp || typeof resp !== "object") return null
    return resp
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    const status = (err as BackendFetchError | undefined)?.status
    if (status === 404 || status === 401 || status === 403) {
      return null
    }
    console.warn("[pwa-config] GET /api/saas/pwa-config/ failed:", message)
    return null
  }
}

export function useResolvedPwaConfig() {
  const [buildTime] = React.useState<BuildTimePwaConfig>(() => readBuildTimePwaConfig())
  const [runtime, setRuntime] = React.useState<BackendPwaConfigPayload | null>(null)
  const [loading, setLoading] = React.useState<boolean>(true)
  const nonceRef = React.useRef(0)

  React.useEffect(() => {
    let cancelled = false
    const reqId = ++nonceRef.current
    setLoading(true)
    void (async () => {
      const r = await fetchPwaConfigBackend()
      if (cancelled || reqId !== nonceRef.current) return
      setRuntime(r)
      setLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const resolved = React.useMemo(() => mergeConfigs(buildTime, runtime), [buildTime, runtime])

  const effective = React.useMemo(() => {
    const r = resolved.runtime
    const b = resolved.buildTime
    return {
      appName: r?.app_name ?? b.appName,
      shortName: r?.short_name ?? b.shortName,
      description: r?.description ?? b.description,
      themeColor: r?.theme_color ?? b.themeColor,
      backgroundColor: r?.background_color ?? b.backgroundColor,
      startUrl: r?.start_url ?? b.startUrl,
      scope: r?.scope ?? b.scope,
      display: (r?.display ?? b.display) as BuildTimePwaConfig["display"],
      orientation: r?.orientation ?? b.orientation,
      icon192Url: r?.icon_192_url ?? (r?.logo_url ? null : b.icon192Url),
      icon512Url: r?.icon_512_url ?? (r?.logo_url ? null : b.icon512Url),
      maskableIconUrl: r?.maskable_icon_url ?? b.maskableIconUrl,
      logoUrl: r?.logo_url ?? null,
      manifestUrl: b.manifestUrl,
      version: r?.version ?? b.version,
    }
  }, [resolved])

  return { resolved, effective, loading, runtime, buildTime }
}

export function readCurrentManifestUrl(): string | null {
  if (typeof document === "undefined") return null
  return document.querySelector<HTMLLinkElement>('link[rel="manifest"]')?.href ?? null
}

export function readCurrentDisplayMode(): string {
  if (typeof window === "undefined") return "browser"
  try {
    const nav = navigator as unknown as { standalone?: boolean }
    if (nav.standalone === true) return "standalone (navigator.standalone)"
  } catch {
    /* no-op */
  }
  try {
    const mq = window.matchMedia("(display-mode: standalone)")
    if (mq.matches) return "standalone"
    const mq2 = window.matchMedia("(display-mode: minimal-ui)")
    if (mq2.matches) return "minimal-ui"
    const mq3 = window.matchMedia("(display-mode: fullscreen)")
    if (mq3.matches) return "fullscreen"
    const mq4 = window.matchMedia("(display-mode: window-controls-overlay)")
    if (mq4.matches) return "window-controls-overlay"
  } catch {
    /* no-op */
  }
  return "browser"
}

export function readCurrentOrientation(): string {
  if (typeof screen !== "undefined" && screen.orientation && typeof screen.orientation.type === "string") {
    return screen.orientation.type
  }
  if (typeof window !== "undefined") {
    try {
      const inner = window.innerWidth
      const h = window.innerHeight
      return inner >= h ? "landscape" : "portrait"
    } catch {
      /* no-op */
    }
  }
  return "unknown"
}

export function extractManifestIconUrls(manifest: Record<string, unknown> | null): Array<{ sizes: string; src: string; type?: string; purpose?: string }> {
  if (!manifest || !Array.isArray((manifest as { icons?: unknown[] }).icons)) return []
  const out: Array<{ sizes: string; src: string; type?: string; purpose?: string }> = []
  for (const raw of (manifest as { icons: unknown[] }).icons) {
    if (!raw || typeof raw !== "object") continue
    const r = raw as Record<string, unknown>
    const src = typeof r.src === "string" ? r.src : ""
    const sizes = typeof r.sizes === "string" ? r.sizes : "any"
    if (!src) continue
    out.push({
      sizes,
      src,
      type: typeof r.type === "string" ? r.type : undefined,
      purpose: typeof r.purpose === "string" ? r.purpose : undefined,
    })
  }
  return out
}

export async function fetchParsedManifest(): Promise<Record<string, unknown> | null> {
  const url = readCurrentManifestUrl()
  if (!url) return null
  try {
    const resp = await fetch(url, { credentials: "same-origin" })
    if (!resp.ok) return null
    return (await resp.json()) as Record<string, unknown>
  } catch {
    return null
  }
}

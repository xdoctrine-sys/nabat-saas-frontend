import * as React from "react"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Separator } from "@/components/ui/separator"
import { Badge } from "@/components/ui/badge"
import { CheckCircle2, XCircle, Loader2, Upload, RotateCcw, Save, Download, FileJson, RefreshCcw, Smartphone, AlertTriangle, Info, X, AlertCircle } from "lucide-react"
import {
  getPwaSettings,
  updatePwaSettings,
  resetPwaSettings,
  readRuntimePwaStatus,
  DEFAULT_PWA_SETTINGS,
  type PwaSettings as PwaSettingsType,
  type RuntimePwaStatus,
} from "@/settings/pwa-settings"
import { usePwa } from "@/providers/PwaProvider"
import { usePwaInstall } from "@/hooks/use-pwa-install"
import {
  readCurrentManifestUrl,
  readCurrentDisplayMode,
  readCurrentOrientation,
  fetchParsedManifest,
  extractManifestIconUrls,
  useResolvedPwaConfig,
} from "@/services/api/pwa-config"
import { useToast } from "@/components/ui/toast"
import { cn } from "@/lib/utils"

type BeforeInstallPromptEvent = WindowEventMap["beforeinstallprompt"] | null

function readImageAsDataUrl(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ""))
    reader.onerror = () => resolve(null)
    reader.readAsDataURL(file)
  })
}

export function PwaSettings() {
  const [settings, setSettings] = React.useState<PwaSettingsType>(() =>
    getPwaSettings()
  )
  const [savedAt, setSavedAt] = React.useState<Date | null>(null)
  const [status, setStatus] = React.useState<RuntimePwaStatus | null>(null)
  const [statusBusy, setStatusBusy] = React.useState(false)
  const [manifestText, setManifestText] = React.useState<string | null>(null)
  const [showManifest, setShowManifest] = React.useState(false)

  const [refreshing, setRefreshing] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [checkingUpdate, setCheckingUpdate] = React.useState(false)
  const [pageAlert, setPageAlert] = React.useState<{ tone: "success" | "error" | "warning" | "info"; title: string; message?: string; expiresAt: number } | null>(null)

  const pageAlertTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const showPageAlert = React.useCallback((alert: Omit<NonNullable<typeof pageAlert>, "expiresAt"> & { ttlMs?: number }) => {
    const ttl = alert.ttlMs ?? 4200
    const expiresAt = Date.now() + ttl
    setPageAlert({ tone: alert.tone, title: alert.title, message: alert.message, expiresAt })
    if (pageAlertTimer.current) clearTimeout(pageAlertTimer.current)
    pageAlertTimer.current = setTimeout(() => setPageAlert((prev) => (prev && prev.expiresAt <= expiresAt ? null : prev)), ttl)
  }, [])
  React.useEffect(() => {
    return () => { if (pageAlertTimer.current) clearTimeout(pageAlertTimer.current) }
  }, [])

  const { triggerUpdateCheck, dismiss: dismissUpdate, applyingUpdate, updatePrompt } = usePwa()
  const pwa = usePwaInstall()
  const resolved = useResolvedPwaConfig()
  const { toast } = useToast()
  const [manifestUrl, setManifestUrl] = React.useState<string | null>(null)
  const [runtimeDisplayMode, setRuntimeDisplayMode] = React.useState<string>("browser")
  const [runtimeOrientation, setRuntimeOrientation] = React.useState<string>("unknown")
  const [runtimeIcons, setRuntimeIcons] = React.useState<
    Array<{ sizes: string; src: string; type?: string; purpose?: string }>
  >([])
  const versionIsDev = pwa.appVersion === "dev" || !pwa.appVersion || pwa.appVersion.startsWith("v0.0.0-dev")

  const doRefreshStatus = React.useCallback(async () => {
    setStatusBusy(true)
    try {
      const s = await readRuntimePwaStatus()
      setStatus(s)
      await pwa.refreshStatus()
      setManifestUrl(readCurrentManifestUrl())
      setRuntimeDisplayMode(readCurrentDisplayMode())
      setRuntimeOrientation(readCurrentOrientation())
      try {
        const parsed = await fetchParsedManifest()
        setRuntimeIcons(extractManifestIconUrls(parsed))
      } catch {
        setRuntimeIcons([])
      }
    } finally {
      setStatusBusy(false)
    }
  }, [pwa])

  const onRefreshStatus = React.useCallback(async () => {
    if (refreshing) return
    setRefreshing(true)
    const timeoutId = setTimeout(() => {
      setRefreshing(false)
      toast({
        variant: "destructive",
        title: "Unable to refresh PWA status",
        description: "Browser APIs did not respond within the timeout. Try again.",
        duration: 5000,
      })
      showPageAlert({ tone: "error", title: "Refresh timed out", message: "Browser API did not respond quickly enough.", ttlMs: 5000 })
    }, 5000)
    try {
      await doRefreshStatus()
      toast({
        variant: "success",
        title: "PWA status refreshed",
        description: "Manifest, service worker and install state are up to date.",
      })
      showPageAlert({ tone: "success", title: "Status refreshed successfully", ttlMs: 3200 })
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      toast({
        variant: "destructive",
        title: "Unable to refresh PWA status",
        description: msg || "Unexpected error.",
      })
      showPageAlert({ tone: "error", title: "Unable to refresh status", message: msg, ttlMs: 5000 })
    } finally {
      clearTimeout(timeoutId)
      setRefreshing(false)
    }
  }, [doRefreshStatus, refreshing, showPageAlert, toast])

  React.useEffect(() => {
    void doRefreshStatus()
  }, [doRefreshStatus])

  const patch = (p: Partial<PwaSettingsType>) =>
    setSettings((prev) => ({ ...prev, ...p }))

  const handleSave = async () => {
    if (saving) return
    setSaving(true)
    try {
      await new Promise<void>((resolve) => setTimeout(resolve, 120))
      updatePwaSettings(settings)
      const now = new Date()
      setSavedAt(now)
      const isLocalOnly = !resolved.runtime
      if (isLocalOnly) {
        toast({
          variant: "warning",
          title: "PWA settings saved locally",
          description: "Saved locally. Backend sync will be enabled later.",
          duration: 5200,
        })
        showPageAlert({
          tone: "warning",
          title: "Saved locally only",
          message: "localStorage demo — backend sync not enabled yet.",
          ttlMs: 5200,
        })
      } else {
        toast({
          variant: "success",
          title: "PWA settings saved",
          description: "Settings are persisted in your browser.",
        })
        showPageAlert({ tone: "success", title: "Saved successfully", ttlMs: 3200 })
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      toast({
        variant: "destructive",
        title: "Unable to save PWA settings",
        description: msg || "Unexpected error.",
      })
      showPageAlert({ tone: "error", title: "Save failed", message: msg, ttlMs: 5000 })
    } finally {
      setSaving(false)
    }
  }

  const handleReset = () => {
    const d = resetPwaSettings()
    setSettings(d)
    setSavedAt(new Date())
    toast({
      variant: "info",
      title: "PWA settings reset",
      description: "Reverted to defaults (local only).",
    })
  }

  const handleInstall = async () => {
    try {
      const ok = await pwa.installApp()
      if (pwa.isStandalone) {
        toast({ variant: "info", title: "App already installed", description: "Nabat SaaS is running in standalone mode." })
      } else if (ok) {
        toast({ variant: "success", title: "Installation launched", description: "Follow the browser prompts to install Nabat SaaS." })
      } else {
        toast({ variant: "warning", title: "Install prompt unavailable", description: installPromptMissingHint, duration: 6000 })
      }
    } catch {
      toast({ variant: "destructive", title: "Installation failed", description: "Try to install the app via the browser menu instead." })
    }
    void doRefreshStatus()
  }

  const handleCheckUpdate = async () => {
    if (checkingUpdate) return
    setCheckingUpdate(true)
    try {
      const result = await triggerUpdateCheck()
      switch (result.state) {
        case "update-available":
          toast({ variant: "success", title: "Update available", description: "A new version is ready. Apply from the banner above." })
          showPageAlert({ tone: "info", title: "Update found", message: "A new version is available — use Update now to reload.", ttlMs: 5200 })
          break
        case "no-update":
          toast({ variant: "info", title: "No update available", description: "You are already running the latest version." })
          showPageAlert({ tone: "info", title: "You’re up to date", message: "No new service worker detected right now.", ttlMs: 3200 })
          break
        case "unsupported":
          toast({ variant: "warning", title: "Service worker unavailable", description: "Updates are not supported in this environment." })
          break
        case "error":
        default:
          toast({ variant: "destructive", title: "Update check failed", description: result.state === "error" ? result.error : "Unexpected error." })
          showPageAlert({ tone: "error", title: "Update check failed", message: result.state === "error" ? result.error : "Unexpected error.", ttlMs: 5000 })
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      toast({ variant: "destructive", title: "Update check failed", description: msg })
      showPageAlert({ tone: "error", title: "Update check failed", message: msg, ttlMs: 5000 })
    } finally {
      setCheckingUpdate(false)
    }
  }

  const applyUpdate = () => {
    if (updatePrompt.state !== "prompt" || applyingUpdate) return
    try {
      toast({ variant: "info", title: "Applying update", description: "The page will reload to activate the new version." })
      updatePrompt.apply()
    } catch {
      toast({ variant: "destructive", title: "Unable to apply update", description: "Reload the page manually to update." })
    }
  }

  const handlePreviewManifest = async () => {
    if (showManifest) {
      setShowManifest(false)
      return
    }
    if (typeof document === "undefined") return
    const link = document.querySelector('link[rel="manifest"]') as HTMLLinkElement | null
    if (link?.href) {
      try {
        const r = await fetch(link.href, { credentials: "omit" })
        if (r.ok) {
          const json = await r.json()
          setManifestText(JSON.stringify(json, null, 2))
          setShowManifest(true)
          return
        }
      } catch {
        /* no-op */
      }
    }
    const fallback = {
      name: settings.appName,
      short_name: settings.shortName,
      description: settings.description,
      theme_color: settings.themeColor,
      background_color: settings.backgroundColor,
      start_url: settings.startUrl,
      display: settings.displayMode,
      icons: settings.iconDataUrl
        ? [
            {
              src: settings.iconDataUrl,
              sizes: "any",
              type: "image/png",
              purpose: "any",
            },
          ]
        : [],
    }
    setManifestText(JSON.stringify(fallback, null, 2))
    setShowManifest(true)
  }

  const handleIcon = async (e: React.ChangeEvent<HTMLInputElement>, field: "iconDataUrl" | "maskableIconDataUrl") => {
    const f = e.target.files?.[0]
    if (!f) return
    const url = await readImageAsDataUrl(f)
    if (!url) return
    patch({ [field]: url })
    e.target.value = ""
  }

  return (
    <div className="grid w-full gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(340px,0.9fr)]">
      <div className="flex min-w-0 flex-col gap-4">
        {updatePrompt.state === "prompt" ? (
          <div role="region" aria-live="polite" className={cn(
            "flex flex-wrap items-center gap-3 rounded-md border",
            "border-sky-500/40 bg-sky-50 text-sky-900",
            "dark:border-sky-500/40 dark:bg-sky-950/60 dark:text-sky-100",
            "shadow-sm px-3.5 py-3"
          )}>
            <RefreshCcw className="h-4 w-4 shrink-0 animate-spin" />
            <div className="flex flex-1 flex-col gap-0.5 min-w-0">
              <div className="text-[13px] font-semibold leading-tight">A new version is available</div>
              <div className="text-[11.5px] opacity-90">Click Update to reload and activate the latest service worker.</div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={dismissUpdate}
                className="h-8 text-[11px] bg-background/70"
              >
                Later
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={applyUpdate}
                disabled={applyingUpdate}
                className="h-8 text-[11px]"
              >
                {applyingUpdate ? (
                  <>
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    Reloading…
                  </>
                ) : (
                  <>
                    <RefreshCcw className="mr-1.5 h-3.5 w-3.5" />
                    Update now
                  </>
                )}
              </Button>
              <button
                type="button"
                aria-label="Dismiss update banner"
                onClick={dismissUpdate}
                className="shrink-0 rounded p-1 opacity-80 hover:bg-black/5 dark:hover:bg-white/10 hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : null}

        {pageAlert ? (
          <PageAlert tone={pageAlert.tone} title={pageAlert.title} message={pageAlert.message} onClose={() => setPageAlert(null)} />
        ) : null}

        {versionIsDev ? (
          <PageAlert
            tone="warning"
            title="VITE_APP_VERSION is missing"
            message="Make sure Railway variables expose VITE_APP_VERSION=0.1.0. Currently showing “dev”."
            onClose={() => setPageAlert(null)}
          />
        ) : null}
        <div className="flex flex-wrap items-start gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[15px] font-semibold leading-none">Progressive Web App</h3>
            <Badge variant="secondary" className="text-[10px]">
              vite-plugin-pwa
            </Badge>
          </div>
          {savedAt && (
            <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Saved {savedAt.toLocaleTimeString()}
            </span>
          )}
          <div className="mt-1 w-full text-[11.5px] text-muted-foreground">
            Controls manifest fields used for installability. Plugin generates the real manifest + service worker at build.
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <section className="space-y-3">
            <Heading label="App" />
            <div className="grid gap-2.5 sm:grid-cols-2">
              <SwitchRow
                label="Enable PWA"
                checked={settings.enabled}
                onCheckedChange={(c) => patch({ enabled: c })}
              />
              <div />
              <Field label="App Name">
                <Input value={settings.appName} onChange={(e) => patch({ appName: e.target.value })} />
              </Field>
              <Field label="Short Name">
                <Input value={settings.shortName} onChange={(e) => patch({ shortName: e.target.value })} />
              </Field>
              <Field label="Description" className="sm:col-span-2">
                <Input value={settings.description} onChange={(e) => patch({ description: e.target.value })} />
              </Field>
              <div className="grid gap-2.5 sm:grid-cols-2 sm:col-span-2">
                <Field label="App Icon">
                  <div className="flex items-center gap-3">
                    <label
                      htmlFor="pwa-icon"
                      className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-3 text-xs font-medium hover:bg-muted"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Upload icon
                    </label>
                    <input id="pwa-icon" type="file" accept="image/*" onChange={(e) => handleIcon(e, "iconDataUrl")} className="hidden" />
                    {settings.iconDataUrl ? (
                      <img src={settings.iconDataUrl} alt="icon" className="h-10 rounded border border-sidebar-border bg-card object-contain" />
                    ) : (
                      <span className="text-xs text-muted-foreground">Using build-time icons</span>
                    )}
                  </div>
                </Field>
                <Field label="Maskable Icon">
                  <div className="flex items-center gap-3">
                    <label
                      htmlFor="pwa-mask"
                      className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-3 text-xs font-medium hover:bg-muted"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Upload maskable
                    </label>
                    <input id="pwa-mask" type="file" accept="image/*" onChange={(e) => handleIcon(e, "maskableIconDataUrl")} className="hidden" />
                    {settings.maskableIconDataUrl ? (
                      <img src={settings.maskableIconDataUrl} alt="mask" className="h-10 rounded-full border border-sidebar-border bg-card object-cover" />
                    ) : (
                      <span className="text-xs text-muted-foreground">Using build-time icons</span>
                    )}
                  </div>
                </Field>
              </div>
            </div>
          </section>

          <Separator />
          <section className="space-y-3">
            <Heading label="Appearance" />
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Field label="Theme Color">
                <div className="flex items-center gap-2">
                  <div className="h-9 w-9 shrink-0 rounded-md border border-border" style={{ backgroundColor: settings.themeColor }} />
                  <Input type="color" value={settings.themeColor} onChange={(e) => patch({ themeColor: e.target.value })} className="h-9 px-2 py-1" />
                </div>
              </Field>
              <Field label="Background Color">
                <div className="flex items-center gap-2">
                  <div className="h-9 w-9 shrink-0 rounded-md border border-border" style={{ backgroundColor: settings.backgroundColor }} />
                  <Input type="color" value={settings.backgroundColor} onChange={(e) => patch({ backgroundColor: e.target.value })} className="h-9 px-2 py-1" />
                </div>
              </Field>
              <Field label="Start URL">
                <Input value={settings.startUrl} onChange={(e) => patch({ startUrl: e.target.value })} />
              </Field>
              <Field label="Display Mode">
                <Select
                  value={settings.displayMode}
                  onValueChange={(v) => patch({ displayMode: v as PwaSettingsType["displayMode"] })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="standalone">standalone</SelectItem>
                    <SelectItem value="fullscreen">fullscreen</SelectItem>
                    <SelectItem value="minimal-ui">minimal-ui</SelectItem>
                    <SelectItem value="browser">browser</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>
          </section>

          <Separator />
          <section className="space-y-3">
            <Heading label="Actions" />
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={handlePreviewManifest} className="h-8 px-2.5 text-[11px]">
                <FileJson className="mr-1.5 h-3.5 w-3.5" />
                {showManifest ? "Hide Manifest" : "Preview Manifest"}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!pwa.installPromptAvailable || pwa.isStandalone}
                onClick={handleInstall}
                className="h-8 px-2.5 text-[11px]"
              >
                <Smartphone className="mr-1.5 h-3.5 w-3.5" />
                {pwa.isStandalone ? "Installed" : "Install App"}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCheckUpdate}
                disabled={checkingUpdate}
                className="h-8 px-2.5 text-[11px]"
              >
                {checkingUpdate ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCcw className="mr-1.5 h-3.5 w-3.5" />
                )}
                Check for Update
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onRefreshStatus}
                disabled={refreshing}
                className="h-8 px-2.5 text-[11px]"
              >
                {refreshing ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="mr-1.5 h-3.5 w-3.5" />
                )}
                Refresh Status
              </Button>
            </div>
            {showManifest && manifestText && (
              <pre className="max-h-80 overflow-auto rounded-md border border-border bg-muted/30 p-3 text-[11px] leading-relaxed">
                {manifestText}
              </pre>
            )}
          </section>
        </div>

        <div className="sticky bottom-0 z-10 mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border bg-background/95 py-2.5 backdrop-blur">
          <div className="text-[11px] text-muted-foreground">
            Build-time defaults: <code className="rounded bg-muted px-1.5 py-0.5 text-[10px]">
              {DEFAULT_PWA_SETTINGS.displayMode} · {DEFAULT_PWA_SETTINGS.themeColor}
            </code>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={handleReset} disabled={saving} className="h-8 px-2.5 text-[11px]">
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              Reset
            </Button>
            <Button type="button" size="sm" onClick={handleSave} disabled={saving || refreshing} className="h-8 px-2.5 text-[11px]">
              {saving ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="mr-1.5 h-3.5 w-3.5" />
              )}
              {saving ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        <div>
          <div className="px-1 pb-2 text-[13px] font-semibold">PWA Status</div>
          <div className="text-[10.5px] text-muted-foreground px-1 -mt-1 mb-1.5">
            Real values from the current browser. No faking.
          </div>
          <div className="flex flex-col gap-1.5 rounded-md border border-border bg-card/40 p-2.5">
            <StatusRow
              label="Service Worker"
              value={
                pwa.serviceWorkerState === "active"
                  ? { label: "Installed", state: "ok" }
                  : pwa.serviceWorkerState === "installing" || pwa.serviceWorkerState === "waiting"
                    ? { label: pwa.serviceWorkerState, state: "warn" }
                    : pwa.serviceWorkerState === "not-installed"
                      ? { label: "Not installed", state: "warn" }
                      : { label: "Unsupported", state: "err" }
              }
              hint={pwa.scope ? `scope: ${pwa.scope}` : status?.scope ? `scope: ${status.scope}` : undefined}
            />
            <StatusRow
              label="Manifest"
              value={
                pwa.manifestValid === true
                  ? { label: "Valid", state: "ok" }
                  : pwa.manifestValid === false
                    ? { label: "Invalid", state: "err" }
                    : { label: "Checking…", state: "warn" }
              }
            />
            <StatusRow
              label="Installable"
              value={
                pwa.manifestValid === true && (pwa.installPromptAvailable || pwa.isStandalone)
                  ? { label: "Yes", state: "ok" }
                  : { label: "No", state: "warn" }
              }
            />
            {!(pwa.manifestValid === true && (pwa.installPromptAvailable || pwa.isStandalone)) ? (
              <div className="mt-1 flex flex-col gap-1 rounded-md border border-amber-500/30 bg-amber-50/60 dark:bg-amber-950/25 p-2.5 text-[11px] text-amber-800 dark:text-amber-200">
                <div className="flex items-start gap-1.5">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <div className="flex-1 leading-snug">
                    <div className="font-semibold">Install prompt not provided by browser</div>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[10.5px] opacity-95">
                      <li>The app may already be installed in standalone mode.</li>
                      <li>Delete any old Chrome shortcut “Create shortcut” first, then reinstall from this page.</li>
                      <li>Try Clear site data (DevTools → Application → Clear storage) then reload.</li>
                      <li>Manifest / service worker may have just been updated — reload once.</li>
                    </ul>
                  </div>
                </div>
              </div>
            ) : null}
            <StatusRow
              label="Standalone mode"
              value={pwa.isStandalone ? { label: "Yes", state: "ok" } : { label: "No", state: "info" }}
            />
            <StatusRow
              label="Install prompt"
              value={
                pwa.installPromptAvailable
                  ? { label: "Available", state: "ok" }
                  : { label: "Install prompt not provided by browser", state: "warn" }
              }
              hint="Only browsers that support native install flows fire this event."
            />
            <StatusRow
              label="Current Version"
              value={{
                label: pwa.appVersion ?? status?.currentVersion ?? "dev",
                state: versionIsDev ? "warn" : "info",
              }}
              hint={
                status?.scriptUrl
                  ? `sw: ${status.scriptUrl.split("/").pop() ?? ""}`
                  : versionIsDev
                    ? "VITE_APP_VERSION missing (Railway variables?)"
                    : undefined
              }
            />
            {pwa.startUrl ? (
              <StatusRow
                label="Start URL"
                value={{ label: pwa.startUrl, state: "info" }}
              />
            ) : null}
            <StatusRow
              label="Manifest URL"
              value={manifestUrl ? { label: manifestUrl, state: "info" } : { label: "Not found", state: "warn" }}
              hint={manifestUrl ? manifestUrl.split("/").pop() : "No link[rel=manifest] in <head>."}
            />
            <StatusRow
              label="Display mode"
              value={{ label: runtimeDisplayMode, state: runtimeDisplayMode.includes("standalone") || runtimeDisplayMode.includes("overlay") ? "ok" : "info" }}
            />
            <StatusRow
              label="Orientation"
              value={{ label: runtimeOrientation, state: runtimeOrientation.includes("landscape") ? "ok" : "info" }}
            />
            <div className="flex flex-col gap-1 rounded-md border border-border bg-background/50 px-3 py-2">
              <div className="mb-1 flex items-center gap-2">
                <span className="text-[11px] text-muted-foreground">Manifest icons</span>
              </div>
              {runtimeIcons.length === 0 ? (
                <div className="text-[11px] text-muted-foreground">No icons detected yet. Press Refresh Status.</div>
              ) : (
                <div className="grid gap-1.5">
                  {runtimeIcons.map((ic, idx) => (
                    <div key={`${ic.sizes}-${idx}`} className="flex items-center gap-2 text-[11px]">
                      <Badge variant="outline" className="h-5 px-1.5 text-[10px] font-medium">
                        {ic.sizes}
                      </Badge>
                      <span className="truncate text-muted-foreground">
                        {ic.purpose ?? "any"}
                      </span>
                      <span className="ml-auto truncate text-muted-foreground font-mono">
                        {ic.src.split("/").pop()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {resolved.runtime ? (
              <div className="flex flex-col gap-1 rounded-md border border-border bg-background/50 px-3 py-2">
                <div className="mb-0.5 flex items-center gap-2">
                  <span className="text-[11px] text-muted-foreground">Backend config</span>
                  <Badge variant="outline" className="ml-auto h-5 px-1.5 text-[9.5px]">
                    source: {resolved.source}
                  </Badge>
                </div>
                <div className="grid gap-1 text-[10.5px]">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Name</span>
                    <span className="font-medium">{resolved.effective.appName}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Theme</span>
                    <span className="inline-flex items-center gap-1 font-medium">
                      <span className="h-3 w-3 rounded border border-sidebar-border" style={{ backgroundColor: resolved.effective.themeColor }} />
                      {resolved.effective.themeColor}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Version</span>
                    <span className="font-medium">{resolved.effective.version}</span>
                  </div>
                </div>
              </div>
            ) : null}
            <div className="flex flex-col gap-1.5 rounded-md border border-border bg-card/40 p-2.5">
              <div className="px-1 pb-1.5 text-[12px] font-semibold">Persistence</div>
              <div className="flex items-start gap-2 rounded-md border border-border bg-background/60 px-3 py-2">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <div className="flex-1 min-w-0 text-[10.5px] leading-snug text-muted-foreground">
                  <span className="font-medium text-foreground">localStorage demo — backend sync not enabled yet.</span>{" "}
                  Save currently writes browser-local settings only; later this will sync with <code className="rounded bg-muted px-1 py-0.5 text-[9.5px]">/api/saas/pwa-config/</code>.
                </div>
              </div>
            </div>
          </div>
        </div>

        <div>
          <div className="px-1 py-1.5 text-[12.5px] font-semibold">Environment</div>
          <div className="text-[10.5px] text-muted-foreground px-1 -mt-0.5 mb-1.5">
            Future build-time VITE_* keys that feed the plugin manifest.
          </div>
          <div className="flex flex-col gap-1.5 rounded-md border border-border bg-card/40 p-2.5">
            <EnvBadge name="VITE_PWA_APP_NAME" value={settings.appName} />
            <EnvBadge name="VITE_PWA_SHORT_NAME" value={settings.shortName} />
            <EnvBadge name="VITE_PWA_DESCRIPTION" value={settings.description} />
            <EnvBadge name="VITE_PWA_THEME_COLOR" value={settings.themeColor} />
            <EnvBadge name="VITE_PWA_BG_COLOR" value={settings.backgroundColor} />
            <EnvBadge name="VITE_PWA_START_URL" value={settings.startUrl} />
            <EnvBadge name="VITE_PWA_DISPLAY" value={settings.displayMode} />
            <EnvBadge name="VITE_PWA_VERSION" value={pwa.appVersion ?? status?.currentVersion ?? "dev"} />
          </div>
        </div>
      </div>
    </div>
  )
}

function Heading({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="text-sm font-semibold">{label}</div>
      <div className="h-px flex-1 bg-border" />
    </div>
  )
}

function Field({
  label,
  children,
  className,
}: {
  label: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <label className={`flex flex-col gap-1.5 ${className ?? ""}`}>
      <Label className="text-[11px] font-medium text-muted-foreground">{label}</Label>
      {children}
    </label>
  )
}

function SwitchRow({
  label,
  checked,
  onCheckedChange,
}: {
  label: string
  checked: boolean
  onCheckedChange: (c: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-background/60 px-3 py-2">
      <span className="text-xs">{label}</span>
      <Switch checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  )
}

type StatusState = "ok" | "warn" | "err" | "info"
function StatusRow({
  label,
  value,
  hint,
}: {
  label: string
  value: { label: string; state: StatusState }
  hint?: string
}) {
  const color =
    value.state === "ok"
      ? "text-emerald-700 dark:text-emerald-400"
      : value.state === "err"
        ? "text-destructive"
        : value.state === "warn"
          ? "text-amber-700 dark:text-amber-400"
          : "text-muted-foreground"
  return (
    <div className="flex flex-col gap-1 rounded-md border border-border bg-background/50 px-3 py-2">
      <div className="flex items-center gap-2">
        <span className="text-[11px] text-muted-foreground">{label}</span>
        <span className={`ml-auto inline-flex items-center gap-1.5 text-[12px] font-medium ${color}`}>
          {value.state === "ok" ? (
            <CheckCircle2 className="h-3.5 w-3.5" />
          ) : value.state === "err" ? (
            <XCircle className="h-3.5 w-3.5" />
          ) : value.state === "warn" ? (
            <AlertCircle className="h-3.5 w-3.5" />
          ) : null}
          {value.label}
        </span>
      </div>
      {hint && <div className="truncate text-[10px] text-muted-foreground">{hint}</div>}
    </div>
  )
}

const installPromptMissingHint =
  "Install prompt not provided by browser. This may be because the app is already installed, the old Chrome shortcut must be removed, or manifest/SW just updated."

function PageAlert({
  tone,
  title,
  message,
  onClose,
}: {
  tone: "success" | "error" | "warning" | "info"
  title: string
  message?: string
  onClose: () => void
}) {
  const toneClass =
    tone === "success"
      ? "border-emerald-500/40 bg-emerald-50 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-950/50 dark:text-emerald-100"
      : tone === "error"
        ? "border-destructive/60 bg-destructive/10 text-destructive"
        : tone === "warning"
          ? "border-amber-500/40 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/50 dark:text-amber-100"
          : "border-sky-500/40 bg-sky-50 text-sky-900 dark:border-sky-500/40 dark:bg-sky-950/50 dark:text-sky-100"
  const Icon =
    tone === "success" ? CheckCircle2 : tone === "error" ? XCircle : tone === "warning" ? AlertTriangle : Info
  return (
    <div role="status" className={cn("flex items-start gap-2.5 rounded-md border px-3.5 py-3 shadow-sm", toneClass)}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="text-[13px] font-semibold leading-tight">{title}</div>
        {message ? <div className="mt-0.5 text-[11.5px] leading-snug opacity-95">{message}</div> : null}
      </div>
      <button
        type="button"
        aria-label="Dismiss alert"
        onClick={onClose}
        className="shrink-0 rounded p-1 opacity-80 hover:bg-black/5 dark:hover:bg-white/10 hover:opacity-100"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}

function EnvBadge({ name, value }: { name: string; value: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-background/50 px-2.5 py-1.5 text-[11px]">
      <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
        {name}
      </code>
      <span className="truncate text-foreground">{value || "(unset)"}</span>
    </div>
  )
}

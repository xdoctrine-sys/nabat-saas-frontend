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
import { CheckCircle2, XCircle, Loader2, Upload, RotateCcw, Save, Download, FileJson, RefreshCcw, Smartphone } from "lucide-react"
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
  const [installPrompt, setInstallPrompt] = React.useState<BeforeInstallPromptEvent>(null)
  const [manifestText, setManifestText] = React.useState<string | null>(null)
  const [showManifest, setShowManifest] = React.useState(false)

  const { triggerUpdateCheck } = usePwa()

  const refreshStatus = React.useCallback(async () => {
    setStatusBusy(true)
    try {
      const s = await readRuntimePwaStatus()
      setStatus(s)
    } finally {
      setStatusBusy(false)
    }
  }, [])

  React.useEffect(() => {
    void refreshStatus()
  }, [refreshStatus])

  React.useEffect(() => {
    if (typeof window === "undefined") return
    const handler = (ev: WindowEventMap["beforeinstallprompt"]) => {
      ev.preventDefault()
      ;(window as { __nabatBeforeInstallPromptEvent?: BeforeInstallPromptEvent }).__nabatBeforeInstallPromptEvent =
        ev
      setInstallPrompt(ev)
      void refreshStatus()
    }
    const existing = (window as { __nabatBeforeInstallPromptEvent?: BeforeInstallPromptEvent }).__nabatBeforeInstallPromptEvent ?? null
    if (existing) setInstallPrompt(existing)
    window.addEventListener("beforeinstallprompt", handler)
    return () => {
      window.removeEventListener("beforeinstallprompt", handler)
    }
  }, [refreshStatus])

  const patch = (p: Partial<PwaSettingsType>) =>
    setSettings((prev) => ({ ...prev, ...p }))

  const handleSave = () => {
    updatePwaSettings(settings)
    setSavedAt(new Date())
  }

  const handleReset = () => {
    const d = resetPwaSettings()
    setSettings(d)
    setSavedAt(new Date())
  }

  const handleInstall = async () => {
    if (!installPrompt) return
    try {
      await (installPrompt as WindowEventMap["beforeinstallprompt"]).prompt()
      void refreshStatus()
    } catch {
      /* no-op */
    } finally {
      setInstallPrompt(null)
      if (typeof window !== "undefined") {
        delete (window as { __nabatBeforeInstallPromptEvent?: unknown }).__nabatBeforeInstallPromptEvent
      }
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
                disabled={!installPrompt}
                onClick={handleInstall}
                className="h-8 px-2.5 text-[11px]"
              >
                <Smartphone className="mr-1.5 h-3.5 w-3.5" />
                Install App
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={triggerUpdateCheck} className="h-8 px-2.5 text-[11px]">
                <RefreshCcw className="mr-1.5 h-3.5 w-3.5" />
                Check for Update
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={refreshStatus} className="h-8 px-2.5 text-[11px]">
                {statusBusy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Download className="mr-1.5 h-3.5 w-3.5" />}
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
            <Button type="button" variant="outline" size="sm" onClick={handleReset} className="h-8 px-2.5 text-[11px]">
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              Reset
            </Button>
            <Button type="button" size="sm" onClick={handleSave} className="h-8 px-2.5 text-[11px]">
              <Save className="mr-1.5 h-3.5 w-3.5" />
              Save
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
                !status
                  ? { label: "Checking…", state: "warn" }
                  : status.serviceWorker === "installed"
                    ? { label: "Installed", state: "ok" }
                    : status.serviceWorker === "not-installed"
                      ? { label: "Not installed", state: "warn" }
                      : { label: "Unsupported", state: "err" }
              }
              hint={status?.scope ? `scope: ${status.scope}` : undefined}
            />
            <StatusRow
              label="Manifest"
              value={
                !status
                  ? { label: "Checking…", state: "warn" }
                  : status.manifest === "valid"
                    ? { label: "Valid", state: "ok" }
                    : status.manifest === "invalid"
                      ? { label: "Invalid", state: "err" }
                      : status.manifest === "not-applied"
                        ? { label: "Not applied", state: "warn" }
                        : { label: "Unsupported", state: "err" }
              }
            />
            <StatusRow
              label="Installable"
              value={
                !status
                  ? { label: "Checking…", state: "warn" }
                  : status.installable
                    ? { label: "Yes", state: "ok" }
                    : { label: "No", state: "warn" }
              }
            />
            <StatusRow
              label="Install prompt"
              value={
                installPrompt
                  ? { label: "Available", state: "ok" }
                  : { label: "Not provided by browser", state: "warn" }
              }
              hint="Only browsers that support native install flows fire this event."
            />
            <StatusRow
              label="Current Version"
              value={{ label: status?.currentVersion ?? (typeof __NABAT_APP_VERSION__ === "string" ? __NABAT_APP_VERSION__ : "—"), state: "info" }}
              hint={status?.scriptUrl ? `sw: ${status.scriptUrl.split("/").pop() ?? ""}` : undefined}
            />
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
            <EnvBadge name="VITE_PWA_VERSION" value={status?.currentVersion ?? (typeof __NABAT_APP_VERSION__ === "string" ? __NABAT_APP_VERSION__ : "dev")} />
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
            <XCircle className="h-3.5 w-3.5 opacity-0" />
          ) : null}
          {value.label}
        </span>
      </div>
      {hint && <div className="truncate text-[10px] text-muted-foreground">{hint}</div>}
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

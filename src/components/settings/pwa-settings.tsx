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
import { usePwaInstall } from "@/hooks/use-pwa-install"
import {
  readCurrentManifestUrl,
  readCurrentDisplayMode,
  readCurrentOrientation,
  fetchParsedManifest,
  extractManifestIconUrls,
  useResolvedPwaConfig,
} from "@/services/api/pwa-config"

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

  const { triggerUpdateCheck } = usePwa()
  const pwa = usePwaInstall()
  const resolved = useResolvedPwaConfig()
  const [manifestUrl, setManifestUrl] = React.useState<string | null>(null)
  const [runtimeDisplayMode, setRuntimeDisplayMode] = React.useState<string>("browser")
  const [runtimeOrientation, setRuntimeOrientation] = React.useState<string>("unknown")
  const [runtimeIcons, setRuntimeIcons] = React.useState<
    Array<{ sizes: string; src: string; type?: string; purpose?: string }>
  >([])

  const refreshStatus = React.useCallback(async () => {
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

  React.useEffect(() => {
    void refreshStatus()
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
    await pwa.installApp()
    void refreshStatus()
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
                disabled={!pwa.installPromptAvailable || pwa.isStandalone}
                onClick={handleInstall}
                className="h-8 px-2.5 text-[11px]"
              >
                <Smartphone className="mr-1.5 h-3.5 w-3.5" />
                {pwa.isStandalone ? "Installed" : "Install App"}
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
              value={{ label: pwa.appVersion ?? status?.currentVersion ?? "dev", state: "info" }}
              hint={status?.scriptUrl ? `sw: ${status.scriptUrl.split("/").pop() ?? ""}` : undefined}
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

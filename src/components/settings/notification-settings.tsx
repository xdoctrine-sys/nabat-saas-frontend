import * as React from "react"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Separator } from "@/components/ui/separator"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  CheckCircle2,
  RotateCcw,
  Save,
  Volume2,
  Shield,
  ShieldAlert,
  Eye,
  EyeOff,
  Bell,
  Send,
  Lock,
  Info,
  Smartphone,
} from "lucide-react"
import {
  getNotificationSettings,
  updateNotificationSettings,
  resetNotificationSettings,
  getFcmPublicConfig,
  updateFcmPublicConfig,
  resetFcmPublicConfig,
  DEFAULT_NOTIFICATION_SETTINGS,
  DEFAULT_SERVER_SECRET_STATUSES,
  readBrowserNotificationPermission,
  requestNotificationPermission,
  sendDemoBrowserNotification,
  playDemoNotificationSound,
  PUBLIC_FCM_ENV_KEYS,
  BACKEND_SECRET_ENV_KEYS,
  DEFAULT_NOTIFICATION_PREVIEW,
  type NotificationCategory,
  type NotificationSettings as NotificationSettingsType,
  type FcmPublicWebConfig,
  type BrowserNotificationPermission,
  type NotificationSound,
} from "@/settings/notification-settings"

const CATEGORY_ROWS: Array<{ id: NotificationCategory; label: string; hint: string }> = [
  { id: "new_order", label: "New Order", hint: "Incoming new orders" },
  { id: "order_updated", label: "Order Updated", hint: "Any change to an existing order" },
  { id: "order_cancelled", label: "Order Cancelled", hint: "Cancelled by staff or customer" },
  { id: "payment", label: "Payment", hint: "Payment received, failed, refunded" },
  { id: "delivery", label: "Delivery", hint: "Driver assigned, out for delivery, delivered" },
  { id: "system_alert", label: "System Alert", hint: "Operational warnings" },
]

const SOUND_OPTIONS: Array<{ id: NotificationSound; label: string }> = [
  { id: "default", label: "Default" },
  { id: "soft", label: "Soft" },
  { id: "none", label: "None" },
]

function SectionHeader({
  label,
  right,
}: {
  label: string
  right?: React.ReactNode
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="text-sm font-semibold">{label}</div>
      <div className="h-px flex-1 bg-border" />
      {right}
    </div>
  )
}

function Field({
  label,
  children,
  hint,
  className,
}: {
  label: string
  children: React.ReactNode
  hint?: string
  className?: string
}) {
  return (
    <label className={`flex flex-col gap-1.5 ${className ?? ""}`}>
      <Label className="text-[11px] font-medium text-muted-foreground">{label}</Label>
      {children}
      {hint && <span className="text-[10px] text-muted-foreground">{hint}</span>}
    </label>
  )
}

function SwitchRow({
  label,
  hint,
  checked,
  onCheckedChange,
}: {
  label: string
  hint?: string
  checked: boolean
  onCheckedChange: (c: boolean) => void
}) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-md border border-border bg-background/60 px-3 py-2">
      <div className="min-w-0 flex-1">
        <div className="text-xs">{label}</div>
        {hint && <div className="truncate text-[10px] text-muted-foreground">{hint}</div>}
      </div>
      <Switch checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  )
}

function MaskedField({
  label,
  value,
  onChange,
  env,
  description,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  env: string
  description: string
}) {
  const [revealed, setRevealed] = React.useState(false)
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <Label className="text-[11px] font-medium text-muted-foreground">{label}</Label>
        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
          {env}
        </code>
        <button
          type="button"
          onClick={() => setRevealed((v) => !v)}
          className="ml-auto inline-flex h-6 w-6 items-center justify-center rounded border border-border text-muted-foreground hover:bg-muted"
          aria-label={revealed ? "Hide value" : "Reveal value"}
        >
          {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
        </button>
      </div>
      <Input
        type={revealed ? "text" : "password"}
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={description}
      />
    </div>
  )
}

function PermissionBadge({
  permission,
}: {
  permission: BrowserNotificationPermission
}) {
  const theme =
    permission === "Granted"
      ? { cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300", icon: <CheckCircle2 className="h-3.5 w-3.5" /> }
      : permission === "Denied"
        ? { cls: "bg-red-100 text-red-700 dark:bg-red-500/10 dark:text-red-300", icon: <ShieldAlert className="h-3.5 w-3.5" /> }
        : permission === "Default"
          ? { cls: "bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300", icon: <Info className="h-3.5 w-3.5" /> }
          : { cls: "bg-muted text-muted-foreground", icon: <Smartphone className="h-3.5 w-3.5" /> }
  return (
    <Badge variant="secondary" className={`inline-flex items-center gap-1.5 text-[11px] ${theme.cls}`}>
      {theme.icon}
      {permission}
    </Badge>
  )
}

export function NotificationSettings() {
  const [settings, setSettings] = React.useState<NotificationSettingsType>(() =>
    getNotificationSettings()
  )
  const [fcm, setFcm] = React.useState<FcmPublicWebConfig>(() =>
    getFcmPublicConfig()
  )
  const [permission, setPermission] = React.useState<BrowserNotificationPermission>(() =>
    readBrowserNotificationPermission()
  )
  const [savedAt, setSavedAt] = React.useState<Date | null>(null)
  const [testResult, setTestResult] = React.useState<string | null>(null)

  const patchSetting = (p: Partial<NotificationSettingsType>) =>
    setSettings((prev) => ({ ...prev, ...p }))

  const patchCategory = (id: NotificationCategory, v: boolean) =>
    setSettings((prev) => ({
      ...prev,
      categories: { ...prev.categories, [id]: v },
    }))

  const patchFcm = (p: Partial<FcmPublicWebConfig>) =>
    setFcm((prev) => ({ ...prev, ...p }))

  const handleSave = () => {
    updateNotificationSettings(settings)
    updateFcmPublicConfig(fcm)
    setSavedAt(new Date())
  }

  const handleReset = () => {
    setSettings(resetNotificationSettings())
    setFcm(resetFcmPublicConfig())
    setSavedAt(new Date())
  }

  const handleRequestPermission = async () => {
    const res = await requestNotificationPermission()
    setPermission(res)
  }

  const handleTestSound = async () => {
    if (!settings.enableSound) return
    await playDemoNotificationSound(settings.sound)
  }

  const handleSendTest = () => {
    const canSendNative = settings.enabled && settings.enableNativeNotifications
    const res = canSendNative
      ? sendDemoBrowserNotification(DEFAULT_NOTIFICATION_PREVIEW, {
          sound: settings.sound,
          playSound: settings.enableSound,
        })
      : { ok: false, reason: "permission" as const }
    if (res.ok) {
      setTestResult("Demo Browser Notification sent — check your browser / OS.")
    } else {
      if (res.reason === "permission") {
        setTestResult(
          "Demo Browser Notification blocked. Browser permission is not Granted."
        )
      } else {
        setTestResult(
          "Demo Browser Notification unsupported in this browser context."
        )
      }
    }
    setTimeout(() => setTestResult(null), 4500)
  }

  return (
    <div className="grid w-full gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(340px,0.8fr)]">
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-start gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[15px] font-semibold leading-none">Notifications & Keys</h3>
            <Badge variant="secondary" className="text-[10px]">
              Demo frontend · Browser API
            </Badge>
          </div>
          {savedAt && (
            <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Saved {savedAt.toLocaleTimeString()}
            </span>
          )}
          <div className="mt-1 w-full text-[11.5px] text-muted-foreground">
            Backend integration (Django + FCM) will replace demo stores with
            <span className="font-mono mx-1">GET / PATCH /settings/notifications</span>.
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <section className="space-y-3">
            <SectionHeader label="Global" />
            <div className="grid gap-2 sm:grid-cols-2">
              <SwitchRow
                label="Enable Notifications"
                checked={settings.enabled}
                onCheckedChange={(c) => patchSetting({ enabled: c })}
              />
              <SwitchRow
                label="Enable Native Notifications"
                hint="Browser / OS native notifications"
                checked={settings.enableNativeNotifications}
                onCheckedChange={(c) => patchSetting({ enableNativeNotifications: c })}
              />
              <SwitchRow
                label="Enable Push Notifications"
                hint="FCM push (backend only)"
                checked={settings.enablePushNotifications}
                onCheckedChange={(c) => patchSetting({ enablePushNotifications: c })}
              />
              <SwitchRow
                label="Enable Notification Sound"
                checked={settings.enableSound}
                onCheckedChange={(c) => patchSetting({ enableSound: c })}
              />
            </div>
          </section>

          <Separator />
          <section className="space-y-3">
            <SectionHeader label="Categories" />
            <div className="grid gap-2 sm:grid-cols-2">
              {CATEGORY_ROWS.map((row) => (
                <SwitchRow
                  key={row.id}
                  label={row.label}
                  hint={row.hint}
                  checked={settings.categories[row.id]}
                  onCheckedChange={(v) => patchCategory(row.id, v)}
                />
              ))}
            </div>
          </section>

          <Separator />
          <section className="space-y-3">
            <SectionHeader label="Sound" />
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Field label="Notification Sound">
                <Select
                  value={settings.sound}
                  onValueChange={(v) => patchSetting({ sound: v as NotificationSound })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SOUND_OPTIONS.map((o) => (
                      <SelectItem key={o.id} value={o.id}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <div className="flex flex-col justify-end gap-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground invisible">
                  Button
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleTestSound}
                  disabled={!settings.enableSound || settings.sound === "none"}
                  className="h-9 px-2.5 text-[11px]"
                >
                  <Volume2 className="mr-1.5 h-3.5 w-3.5" />
                  Test Sound
                </Button>
              </div>
            </div>
          </section>

          <Separator />
          <section className="space-y-3">
            <SectionHeader label="Browser Permission" />
            <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-background/50 px-3 py-2.5">
              <PermissionBadge permission={permission} />
              <div className="min-w-0 flex-1 text-[11px] text-muted-foreground">
                {permission === "Granted"
                  ? "Nabat can show browser notifications."
                  : permission === "Denied"
                    ? "Notification access was denied. Open browser site permissions to restore."
                    : permission === "Default"
                      ? "Permission has not been requested yet."
                      : "This browser does not support the Notifications API."}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRequestPermission}
                disabled={permission === "Denied" || permission === "Unsupported"}
                className="h-8 px-2.5 text-[11px]"
              >
                <Bell className="mr-1.5 h-3.5 w-3.5" />
                Request Permission
              </Button>
            </div>
          </section>

          <Separator />
          <section className="space-y-3">
            <SectionHeader
              label="Firebase Cloud Messaging · Web Public"
              right={
                <Badge variant="outline" className="text-[10px] text-muted-foreground">
                  Public keys only
                </Badge>
              }
            />
            <div className="grid gap-2.5 sm:grid-cols-2">
              {PUBLIC_FCM_ENV_KEYS.map((row) => (
                <MaskedField
                  key={row.field}
                  label={
                    row.field === "apiKey"
                      ? "API Key"
                      : row.field === "authDomain"
                        ? "Auth Domain"
                        : row.field === "projectId"
                          ? "Project ID"
                          : row.field === "storageBucket"
                            ? "Storage Bucket"
                            : row.field === "messagingSenderId"
                              ? "Messaging Sender ID"
                              : row.field === "appId"
                                ? "App ID"
                                : "VAPID Public Key"
                  }
                  value={fcm[row.field]}
                  onChange={(v) => patchFcm({ [row.field]: v })}
                  env={row.env}
                  description={row.description}
                />
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Values saved here are non-sensitive web config only. In production, these are usually
              injected as <code className="rounded bg-muted px-1">VITE_*</code> env vars at build time.
            </p>
          </section>

          <Separator />
          <section className="space-y-3">
            <SectionHeader
              label="Server Secrets"
              right={
                <Badge className="bg-muted text-muted-foreground text-[10px]">
                  Backend only
                </Badge>
              }
            />
            <div className="rounded-md border border-amber-200/60 bg-amber-50/60 p-3 text-[11px] text-amber-900 dark:border-amber-700/40 dark:bg-amber-500/10 dark:text-amber-200">
              <div className="flex items-start gap-2">
                <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <div className="space-y-1">
                  <div className="font-medium">
                    Server secrets are stored only on the backend and are never exposed to the browser.
                  </div>
                  <div className="opacity-90">
                    Django / Railway env vars hold <code className="rounded bg-amber-100 px-1 dark:bg-amber-500/20">FIREBASE_ADMIN_*</code>,
                    <code className="mx-1 rounded bg-amber-100 px-1 dark:bg-amber-500/20">FCM_SERVER_*</code>, service account JSON, and signing keys.
                  </div>
                </div>
              </div>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {(
                Object.entries(DEFAULT_SERVER_SECRET_STATUSES) as Array<
                  [keyof typeof DEFAULT_SERVER_SECRET_STATUSES, (typeof DEFAULT_SERVER_SECRET_STATUSES)[keyof typeof DEFAULT_SERVER_SECRET_STATUSES]]
                >
              ).map(([k, s]) => (
                <div key={k} className="flex items-start justify-between gap-3 rounded-md border border-border bg-background/50 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-xs">
                      <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                      {s.label}
                    </div>
                    <div className="truncate text-[10px] text-muted-foreground">{s.hint}</div>
                  </div>
                  <Badge
                    variant="secondary"
                    className={
                      s.configured
                        ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
                        : "bg-muted text-muted-foreground"
                    }
                  >
                    {s.configured ? "Configured on backend" : "Not configured"}
                  </Badge>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {BACKEND_SECRET_ENV_KEYS.map((k) => (
                <code key={k} className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                  {k}
                </code>
              ))}
            </div>
          </section>
        </div>

        <div className="sticky bottom-0 z-10 mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border bg-background/95 py-2.5 backdrop-blur">
          <div className="text-[11px] text-muted-foreground">
            Demo defaults: <code className="rounded bg-muted px-1.5 py-0.5 text-[10px]">
              Sound {DEFAULT_NOTIFICATION_SETTINGS.sound} · Native enabled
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

      <div className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-4">
        <div>
          <div className="px-1 py-1.5 text-[12.5px] font-semibold">Test & Preview</div>
          <div className="text-[10.5px] text-muted-foreground px-1 -mt-0.5 mb-1.5">
            Browser-only demo notification. No FCM backend is being called.
          </div>
          <div className="flex flex-col gap-3 rounded-md border border-border bg-card/40 p-3">
            <div className="rounded-xl border border-border bg-gradient-to-b from-sidebar/40 to-sidebar-accent/30 p-3 shadow-sm">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground shadow-sm">
                  <Bell className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-muted-foreground">Nabat</div>
                  <div className="mt-0.5 text-sm font-semibold leading-tight">New Order</div>
                  <div className="mt-1 text-xs text-muted-foreground whitespace-pre-line">
                    {DEFAULT_NOTIFICATION_PREVIEW.body}
                  </div>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <Badge variant="secondary" className="text-[10px]">
                  Sound: {settings.sound}
                </Badge>
                <Badge variant="secondary" className="text-[10px]">
                  {settings.enableNativeNotifications ? "Native enabled" : "Native disabled"}
                </Badge>
                <Badge variant="secondary" className="text-[10px]">
                  {settings.enablePushNotifications ? "Push enabled" : "Push disabled"}
                </Badge>
              </div>
            </div>

            {testResult && (
              <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
                {testResult}
              </div>
            )}

            <Button type="button" className="w-full text-[12px]" onClick={handleSendTest}>
              <Send className="mr-2 h-4 w-4" />
              Send Test Notification
            </Button>

            <div className="rounded-md border border-border bg-background/60 p-3 text-[11px] text-muted-foreground">
              <div className="mb-1 flex items-center gap-1.5 font-medium text-foreground">
                <Info className="h-3.5 w-3.5" />
                Demo only
              </div>
              This invokes <code className="rounded bg-muted px-1">new Notification(…)</code>
              in the browser. It is not a real FCM push. Future backend route:
              <code className="mx-1 rounded bg-muted px-1">POST /settings/notifications/test</code>.
            </div>
          </div>
        </div>

        <div>
          <div className="px-1 py-1.5 text-[12.5px] font-semibold">Environment split</div>
          <div className="text-[10.5px] text-muted-foreground px-1 -mt-0.5 mb-1.5">
            Clear separation between what the browser may see and what stays server-side.
          </div>
          <div className="flex flex-col gap-2 rounded-md border border-border bg-card/40 p-3">
            <div className="rounded-md border border-emerald-200/60 bg-emerald-50/60 p-2.5 dark:border-emerald-700/40 dark:bg-emerald-500/10">
              <div className="mb-1 flex items-center gap-2 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                PUBLIC WEB CONFIG · VITE_*
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PUBLIC_FCM_ENV_KEYS.map((row) => (
                  <code
                    key={row.env}
                    className="rounded border border-emerald-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-emerald-800 dark:border-emerald-800/40 dark:bg-emerald-900/30 dark:text-emerald-200"
                  >
                    {row.env}
                  </code>
                ))}
              </div>
            </div>
            <div className="rounded-md border border-red-200/60 bg-red-50/60 p-2.5 dark:border-red-700/40 dark:bg-red-500/10">
              <div className="mb-1 flex items-center gap-2 text-[11px] font-semibold text-red-800 dark:text-red-300">
                <ShieldAlert className="h-3.5 w-3.5" />
                BACKEND SECRET · Django / Railway
              </div>
              <div className="flex flex-wrap gap-1.5">
                {BACKEND_SECRET_ENV_KEYS.map((k) => (
                  <code
                    key={k}
                    className="rounded border border-red-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-red-800 dark:border-red-800/40 dark:bg-red-900/30 dark:text-red-200"
                  >
                    {k}
                  </code>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div>
          <div className="px-1 py-1.5 text-[12.5px] font-semibold">Future routes</div>
          <div className="text-[10.5px] text-muted-foreground px-1 -mt-0.5 mb-1.5">
            Reserved endpoints for Django.
          </div>
          <div className="rounded-md border border-border bg-card/40 p-3 font-mono text-[11px]">
            <div className="space-y-1">
              <div><span className="text-emerald-700 dark:text-emerald-400">GET</span>    /settings/invoice</div>
              <div><span className="text-amber-700 dark:text-amber-400">PATCH</span>  /settings/invoice</div>
              <div><span className="text-emerald-700 dark:text-emerald-400">GET</span>    /settings/pwa</div>
              <div><span className="text-amber-700 dark:text-amber-400">PATCH</span>  /settings/pwa</div>
              <div><span className="text-emerald-700 dark:text-emerald-400">GET</span>    /settings/notifications</div>
              <div><span className="text-amber-700 dark:text-amber-400">PATCH</span>  /settings/notifications</div>
              <div><span className="text-blue-700 dark:text-blue-400">POST</span>   /settings/notifications/test</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

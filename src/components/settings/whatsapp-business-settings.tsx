import * as React from "react"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose,
} from "@/components/ui/dialog"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"
import {
  CheckCircle2,
  XCircle,
  ShieldAlert,
  Shield,
  Lock,
  RefreshCw,
  Plus,
  Play,
  FileText,
  Zap,
  Webhook,
  ListOrdered,
  AlertTriangle,
  Copy,
  Clock,
  Info,
  Send,
  Phone,
  Check,
  X,
  AlertOctagon,
  Eye,
} from "lucide-react"
import { cn } from "@/lib/utils"
import {
  DEMO_WHATSAPP_TEMPLATES,
  DEFAULT_WHATSAPP_CONNECTION,
  DEFAULT_WHATSAPP_BACKEND_SECRETS,
  DEFAULT_WHATSAPP_WEBHOOK,
  DEFAULT_WHATSAPP_AUTOMATIONS,
  DEMO_WHATSAPP_MESSAGE_LOGS,
  WHATSAPP_CATEGORIES,
  WHATSAPP_LANGUAGES,
  getTemplateStatusTheme,
  getMessageStatusTheme,
  getTemplateAvailabilityError,
  type WhatsAppTemplate,
  type WhatsAppTemplateStatus,
  type WhatsAppTemplateCategory,
  type WhatsAppAutomationRule,
  type WhatsAppLanguageCode,
  type WhatsAppWebhookStatus,
  type WhatsAppMessageLog,
  type WhatsAppWebhookEventType,
} from "@/settings/whatsapp-settings"

type WaSectionId = "connection" | "templates" | "automations" | "webhooks" | "logs"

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
    <div className={`flex flex-col gap-1.5 ${className ?? ""}`}>
      <Label className="text-[11px] font-medium text-muted-foreground">{label}</Label>
      {children}
      {hint && <span className="text-[10px] text-muted-foreground">{hint}</span>}
    </div>
  )
}

function RowField({
  label,
  value,
  mono,
  emptyLabel = "—",
  hint,
  badge,
}: {
  label: string
  value?: string
  mono?: boolean
  emptyLabel?: string
  hint?: string
  badge?: React.ReactNode
}) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-md border border-border bg-background/60 px-3 py-2">
      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-medium text-muted-foreground">{label}</div>
        <div
          className={cn(
            "mt-0.5 text-xs",
            mono && "font-mono tracking-tight",
            !value && "text-muted-foreground italic"
          )}
        >
          {value || emptyLabel}
        </div>
        {hint && <div className="mt-0.5 text-[10px] text-muted-foreground">{hint}</div>}
      </div>
      {badge}
    </div>
  )
}

function formatDate(s?: string) {
  if (!s) return "—"
  try {
    return new Date(s).toLocaleString()
  } catch {
    return s
  }
}

function TemplateStatusBadge({ status }: { status: WhatsAppTemplateStatus }) {
  const theme = getTemplateStatusTheme(status)
  return (
    <Badge variant={theme.variant} className={cn("text-[10.5px]", theme.cls)}>
      {theme.label}
    </Badge>
  )
}

function MessageStatusBadge({ status }: { status: WhatsAppMessageLog["status"] }) {
  const theme = getMessageStatusTheme(status)
  return (
    <Badge variant="secondary" className={cn("text-[10.5px]", theme.cls)}>
      {theme.label}
    </Badge>
  )
}

/* =========================================================
   CONNECTION
   ========================================================= */
function ConnectionSection() {
  const connection = DEFAULT_WHATSAPP_CONNECTION
  const secrets = DEFAULT_WHATSAPP_BACKEND_SECRETS
  const [testRunning, setTestRunning] = React.useState(false)
  const [testResult, setTestResult] = React.useState<string | null>(null)

  const handleTest = async () => {
    setTestRunning(true)
    setTestResult(null)
    await new Promise((r) => setTimeout(r, 800))
    setTestResult("Demo / Backend not connected. WhatsApp credentials live only on Django/Railway. No Meta API call was made.")
    setTestRunning(false)
    setTimeout(() => setTestResult(null), 5500)
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="space-y-3">
        <SectionHeader
          label="WhatsApp Business Connection"
          right={
            <Badge
              variant="secondary"
              className={cn(
                "text-[10.5px]",
                connection.connected
                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
                  : "bg-muted text-muted-foreground"
              )}
            >
              {connection.connected ? (
                <>
                  <CheckCircle2 className="h-3 w-3" /> Connected
                </>
              ) : (
                <>
                  <XCircle className="h-3 w-3" /> Not Configured
                </>
              )}
            </Badge>
          }
        />
        <div className="grid gap-2 sm:grid-cols-2">
          <RowField label="Connection Status" value={connection.connected ? "Connected" : "Not Configured"} />
          <RowField
            label="Webhook Status"
            value={connection.webhookConfigured ? "Configured" : "Not Configured"}
          />
          <RowField label="Business Number" value={connection.businessNumber} hint="Phone number registered with Meta" />
          <RowField label="Graph API Version" value={connection.graphApiVersion} mono />
          <RowField label="WABA ID" value={connection.wabaIdMasked} mono emptyLabel="— (masked by backend)" />
          <RowField label="Phone Number ID" value={connection.phoneNumberIdMasked} mono emptyLabel="— (masked by backend)" />
          <RowField label="Meta App ID" value={connection.metaAppIdMasked} mono emptyLabel="— (masked by backend)" />
          <RowField
            label="Last Connection"
            value={connection.lastConnectedAt ? formatDate(connection.lastConnectedAt) : "—"}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-background/60 px-3 py-2.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleTest}
            disabled={testRunning}
            className="h-8 px-2.5 text-[11px]"
          >
            {testRunning ? (
              <>
                <RefreshCw className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                Testing…
              </>
            ) : (
              <>
                <Play className="mr-1.5 h-3.5 w-3.5" />
                Test Connection
              </>
            )}
          </Button>
          <div className="text-[11px] text-muted-foreground">
            Demo UI only — will call <code className="rounded bg-muted px-1">GET /settings/whatsapp/status</code> later.
          </div>
        </div>
        {testResult && (
          <div className="rounded-md border border-amber-200/60 bg-amber-50/60 p-2.5 text-[11px] text-amber-900 dark:border-amber-700/40 dark:bg-amber-500/10 dark:text-amber-200">
            <div className="flex items-start gap-2">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div>{testResult}</div>
            </div>
          </div>
        )}
      </section>

      <Separator />
      <section className="space-y-3">
        <SectionHeader
          label="Backend / Railway Secrets"
          right={
            <Badge variant="outline" className="bg-muted/60 text-[10px] text-muted-foreground">
              <Lock className="h-3 w-3 mr-1" />
              Backend only
            </Badge>
          }
        />
        <div className="rounded-md border border-amber-200/60 bg-amber-50/60 p-3 text-[11px] text-amber-900 dark:border-amber-700/40 dark:bg-amber-500/10 dark:text-amber-200">
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <div className="space-y-1">
              <div className="font-medium">
                WhatsApp private credentials are stored only on the Django/Railway backend and are never exposed to the browser.
              </div>
              <div className="opacity-90">
                Do not add Meta Access Token, App Secret, System User Token, or signing keys to React source or <code className="rounded bg-amber-100 px-1 dark:bg-amber-500/20">localStorage</code>.
              </div>
            </div>
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {secrets.map((s) => (
            <div key={s.key} className="flex items-start justify-between gap-3 rounded-md border border-border bg-background/60 px-3 py-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-xs">
                  <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                  <code className="font-mono text-[11px] tracking-tight">{s.key}</code>
                </div>
                <div className="text-[10px] text-muted-foreground mt-0.5">
                  {s.key.includes("VERIFY")
                    ? "Webhook verify token (shared secret)"
                    : s.key.includes("APP_SECRET")
                      ? "Meta App secret"
                      : s.key.includes("WABA")
                        ? "Meta WhatsApp Business Account ID"
                        : s.key.includes("PHONE_NUMBER")
                          ? "Meta Phone Number ID"
                          : "Meta System User Access Token"}
                </div>
              </div>
              <Badge
                variant="secondary"
                className={
                  s.configured
                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300 text-[10.5px]"
                    : "bg-muted text-muted-foreground text-[10.5px]"
                }
              >
                {s.configured ? "Configured" : "Not Configured"}
              </Badge>
            </div>
          ))}
        </div>
        <div className="text-[11px] text-muted-foreground">
          Future backend route concept:
          <code className="mx-1 rounded bg-muted px-1 font-mono text-[10.5px]">
            GET /settings/whatsapp/status
          </code>
          → returns <code className="rounded bg-muted px-1 font-mono text-[10.5px]">{`{ connected, phoneNumber, wabaIdMasked, phoneNumberIdMasked, webhookConfigured }`}</code>.
        </div>
      </section>
    </div>
  )
}

/* =========================================================
   TEMPLATES
   ========================================================= */
type NewTemplateForm = {
  name: string
  language: WhatsAppLanguageCode
  category: WhatsAppTemplateCategory
  headerType: "NONE" | "TEXT" | "IMAGE"
  headerText: string
  body: string
  footer: string
  buttons: { type: "URL" | "PHONE_NUMBER" | "QUICK_REPLY"; text: string; value: string }[]
}

const NEW_TPL_DEFAULTS: NewTemplateForm = {
  name: "",
  language: "en",
  category: "UTILITY",
  headerType: "NONE",
  headerText: "",
  body: "",
  footer: "",
  buttons: [],
}

function TemplatesSection() {
  const [templates, setTemplates] = React.useState<WhatsAppTemplate[]>(DEMO_WHATSAPP_TEMPLATES)
  const [syncing, setSyncing] = React.useState(false)
  const [syncResult, setSyncResult] = React.useState<string | null>(null)
  const [selectedTemplate, setSelectedTemplate] = React.useState<WhatsAppTemplate | null>(null)
  const [createOpen, setCreateOpen] = React.useState(false)
  const [form, setForm] = React.useState<NewTemplateForm>(NEW_TPL_DEFAULTS)
  const [createResult, setCreateResult] = React.useState<string | null>(null)

  const handleSync = async () => {
    setSyncing(true)
    setSyncResult(null)
    await new Promise((r) => setTimeout(r, 900))
    setTemplates((prev) =>
      prev.map((t) => ({ ...t, lastSyncedAt: new Date().toISOString() }))
    )
    setSyncResult(`Demo sync complete — ${templates.length} templates refreshed. Will call POST /settings/whatsapp/templates/sync in production.`)
    setSyncing(false)
    setTimeout(() => setSyncResult(null), 5500)
  }

  const patchForm = (p: Partial<NewTemplateForm>) => setForm((f) => ({ ...f, ...p }))

  const handleCreateSubmit = () => {
    if (!form.name.trim() || !form.body.trim()) {
      setCreateResult("Template Name and Body are required.")
      return
    }
    const newTpl: WhatsAppTemplate = {
      id: `tpl-local-${Date.now()}`,
      name: form.name,
      language: form.language,
      category: form.category,
      status: "PENDING",
      components: {
        ...(form.headerType === "TEXT" && form.headerText ? { HEADER: form.headerText } : {}),
        BODY: form.body,
        ...(form.footer.trim() ? { FOOTER: form.footer } : {}),
      },
      lastSyncedAt: new Date().toISOString(),
    }
    setTemplates((prev) => [newTpl, ...prev])
    setCreateResult("Demo: Template submitted to Meta. Status is PENDING until Meta review. No real API call.")
    setTimeout(() => {
      setCreateResult(null)
      setForm(NEW_TPL_DEFAULTS)
      setCreateOpen(false)
    }, 2200)
  }

  const langLabel = (code: string) =>
    WHATSAPP_LANGUAGES.find((l) => l.value === code)?.label || code

  return (
    <div className="flex flex-col gap-4">
      <section className="space-y-3">
        <SectionHeader
          label="WhatsApp Templates"
          right={
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSync}
                disabled={syncing}
                className="h-8 px-2.5 text-[11px]"
              >
                <RefreshCw className={cn("mr-1.5 h-3.5 w-3.5", syncing && "animate-spin")} />
                Sync Templates
              </Button>
              <Dialog open={createOpen} onOpenChange={setCreateOpen}>
                <DialogTrigger asChild>
                  <Button type="button" size="sm" className="h-8 px-2.5 text-[11px]">
                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                    New Template
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-2xl">
                  <DialogHeader>
                    <DialogTitle>Create WhatsApp Template</DialogTitle>
                    <DialogDescription>
                      Meta review required. Demo only — submission is local. Future call:
                      <code className="mx-1 rounded bg-muted px-1 font-mono text-[10.5px]">POST /settings/whatsapp/templates</code>.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Template Name">
                      <Input
                        value={form.name}
                        onChange={(e) => patchForm({ name: e.target.value })}
                        placeholder="order_ready"
                      />
                    </Field>
                    <Field label="Language">
                      <Select value={form.language} onValueChange={(v) => patchForm({ language: v as WhatsAppLanguageCode })}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {WHATSAPP_LANGUAGES.map((l) => (
                            <SelectItem key={l.value} value={l.value}>
                              {l.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field label="Category" className="sm:col-span-2">
                      <Select value={form.category} onValueChange={(v) => patchForm({ category: v as WhatsAppTemplateCategory })}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {WHATSAPP_CATEGORIES.map((c) => (
                            <SelectItem key={c.value} value={c.value}>
                              {c.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field label="Header Type">
                      <Select
                        value={form.headerType}
                        onValueChange={(v) =>
                          patchForm({
                            headerType: v as NewTemplateForm["headerType"],
                            headerText: v === "NONE" ? "" : form.headerText,
                          })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="NONE">None</SelectItem>
                          <SelectItem value="TEXT">Text</SelectItem>
                          <SelectItem value="IMAGE">Image (future)</SelectItem>
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field label="Header Text" hint="Visible only if Header Type = Text">
                      <Input
                        value={form.headerText}
                        disabled={form.headerType !== "TEXT"}
                        onChange={(e) => patchForm({ headerText: e.target.value })}
                        placeholder="Your order is ready"
                      />
                    </Field>
                    <Field label="Body" className="sm:col-span-2" hint="Use {{1}}, {{2}}, etc. for variables.">
                      <Textarea
                        rows={4}
                        value={form.body}
                        onChange={(e) => patchForm({ body: e.target.value })}
                        placeholder="Hi {{1}}, your order {{2}} is ready."
                      />
                    </Field>
                    <Field label="Footer" className="sm:col-span-2">
                      <Input
                        value={form.footer}
                        onChange={(e) => patchForm({ footer: e.target.value })}
                        placeholder="Nabat Qatar"
                      />
                    </Field>
                  </div>
                  {createResult && (
                    <div className="rounded-md border border-amber-200/60 bg-amber-50/60 p-2.5 text-[11px] text-amber-900 dark:border-amber-700/40 dark:bg-amber-500/10 dark:text-amber-200">
                      {createResult}
                    </div>
                  )}
                  <DialogFooter>
                    <DialogClose asChild>
                      <Button variant="outline" size="sm" className="text-[11px] h-8">
                        Cancel
                      </Button>
                    </DialogClose>
                    <Button type="button" size="sm" onClick={handleCreateSubmit} className="text-[11px] h-8">
                      <Send className="mr-1.5 h-3.5 w-3.5" />
                      Submit to Meta
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          }
        />

        {syncResult && (
          <div className="rounded-md border border-emerald-200/60 bg-emerald-50/60 p-2.5 text-[11px] text-emerald-800 dark:border-emerald-700/40 dark:bg-emerald-500/10 dark:text-emerald-200">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div>{syncResult}</div>
            </div>
          </div>
        )}

        <div className="overflow-hidden rounded-md border border-border bg-background">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-[11.5px]">
              <thead className="bg-muted/40">
                <tr>
                  <th className="h-8 w-[170px] px-3 text-left font-medium text-muted-foreground">Name</th>
                  <th className="h-8 w-[110px] px-3 text-left font-medium text-muted-foreground">Language</th>
                  <th className="h-8 w-[120px] px-3 text-left font-medium text-muted-foreground">Category</th>
                  <th className="h-8 w-[110px] px-3 text-left font-medium text-muted-foreground">Status</th>
                  <th className="h-8 px-3 text-left font-medium text-muted-foreground">Last Sync</th>
                  <th className="h-8 w-[100px] px-3 text-right font-medium text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody>
                {templates.map((t) => (
                  <tr
                    key={t.id}
                    className="border-t border-border hover:bg-muted/30 cursor-pointer"
                    onClick={() => setSelectedTemplate(t)}
                  >
                    <td className="px-3 py-2 font-medium">{t.name}</td>
                    <td className="px-3 py-2">
                      <Badge variant="outline" className="text-[10.5px]">
                        {langLabel(t.language)}
                      </Badge>
                    </td>
                    <td className="px-3 py-2">
                      {WHATSAPP_CATEGORIES.find((c) => c.value === t.category)?.label || t.category}
                    </td>
                    <td className="px-3 py-2">
                      <TemplateStatusBadge status={t.status} />
                    </td>
                    <td className="px-3 py-2 text-muted-foreground text-[10.5px]">
                      {formatDate(t.lastSyncedAt)}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-[10.5px]"
                        onClick={(e) => {
                          e.stopPropagation()
                          setSelectedTemplate(t)
                        }}
                      >
                        <Eye className="mr-1 h-3.5 w-3.5" />
                        Details
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {selectedTemplate && (
        <Dialog open={!!selectedTemplate} onOpenChange={(o) => !o && setSelectedTemplate(null)}>
          <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
              <div className="flex flex-wrap items-center gap-2">
                <DialogTitle>Template · {selectedTemplate.name}</DialogTitle>
                <TemplateStatusBadge status={selectedTemplate.status} />
              </div>
              <DialogDescription>
                Meta WhatsApp Cloud API template — read-only details.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-3 sm:grid-cols-2 text-[11.5px]">
              <RowField label="Template Name" value={selectedTemplate.name} />
              <RowField label="Meta ID" value={selectedTemplate.metaTemplateId} mono emptyLabel="—" />
              <RowField label="Language" value={langLabel(selectedTemplate.language)} />
              <RowField
                label="Category"
                value={WHATSAPP_CATEGORIES.find((c) => c.value === selectedTemplate.category)?.label || selectedTemplate.category}
              />
              <RowField
                label="Quality"
                value={selectedTemplate.qualityRating || "—"}
                badge={
                  selectedTemplate.qualityRating === "GREEN" ? (
                    <Badge variant="secondary" className="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300 text-[10.5px]">Green</Badge>
                  ) : selectedTemplate.qualityRating === "YELLOW" ? (
                    <Badge variant="secondary" className="bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300 text-[10.5px]">Yellow</Badge>
                  ) : selectedTemplate.qualityRating === "RED" ? (
                    <Badge variant="destructive" className="text-[10.5px]">Red</Badge>
                  ) : undefined
                }
              />
              <RowField label="Last Sync" value={formatDate(selectedTemplate.lastSyncedAt)} />
            </div>
            <Separator />
            <div className="space-y-2">
              {selectedTemplate.components?.HEADER && (
                <Field label="Header">
                  <div className="rounded-md border border-border bg-background/60 px-3 py-2 text-xs whitespace-pre-wrap">
                    {selectedTemplate.components.HEADER}
                  </div>
                </Field>
              )}
              <Field label="Body">
                <div className="rounded-md border border-border bg-background/60 px-3 py-2 text-xs whitespace-pre-wrap min-h-[60px]">
                  {selectedTemplate.components?.BODY || "—"}
                </div>
              </Field>
              {selectedTemplate.components?.FOOTER && (
                <Field label="Footer">
                  <div className="rounded-md border border-border bg-background/60 px-3 py-2 text-xs whitespace-pre-wrap">
                    {selectedTemplate.components.FOOTER}
                  </div>
                </Field>
              )}
              {selectedTemplate.variables && selectedTemplate.variables.length > 0 && (
                <Field label="Variables">
                  <div className="flex flex-wrap gap-1.5">
                    {selectedTemplate.variables.map((v, idx) => (
                      <Badge key={idx} variant="outline" className="text-[10.5px]">
                        {`{{${idx + 1}}}`} <span className="text-muted-foreground ml-1">{v.name}</span>
                        {v.example && (
                          <span className="text-muted-foreground ml-1">ex: {v.example}</span>
                        )}
                      </Badge>
                    ))}
                  </div>
                </Field>
              )}
            </div>
            {selectedTemplate.status === "REJECTED" && selectedTemplate.rejectionReason && (
              <div className="rounded-md border border-red-200/60 bg-red-50/60 p-3 text-[11.5px] text-red-900 dark:border-red-700/40 dark:bg-red-500/10 dark:text-red-200">
                <div className="mb-1 flex items-center gap-1.5 font-medium">
                  <AlertOctagon className="h-3.5 w-3.5" /> Rejection Reason
                </div>
                {selectedTemplate.rejectionReason}
              </div>
            )}
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline" size="sm" className="text-[11px] h-8">
                  Close
                </Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}

/* =========================================================
   AUTOMATIONS
   ========================================================= */
function AutomationsSection() {
  const [automations, setAutomations] = React.useState<WhatsAppAutomationRule[]>(
    DEFAULT_WHATSAPP_AUTOMATIONS
  )
  const templatesById = React.useMemo(() => {
    const m = new Map<string, WhatsAppTemplate>()
    DEMO_WHATSAPP_TEMPLATES.forEach((t) => m.set(t.id, t))
    return m
  }, [])

  const patchAuto = (id: string, p: Partial<WhatsAppAutomationRule>) =>
    setAutomations((prev) => prev.map((a) => (a.id === id ? { ...a, ...p } : a)))

  return (
    <div className="flex flex-col gap-4">
      <section className="space-y-3">
        <SectionHeader
          label="WhatsApp Automations"
          right={
            <Badge variant="secondary" className="text-[10.5px] bg-muted text-muted-foreground">
              <Zap className="h-3 w-3 mr-1" />
              {automations.filter((a) => a.enabled).length}/{automations.length} enabled
            </Badge>
          }
        />
        <div className="text-[11.5px] text-muted-foreground">
          A template must be <span className="text-emerald-700 dark:text-emerald-400 font-medium">Approved</span> for the automation to send.
          Frontend validation is UX only — Django re-validates before calling Meta.
        </div>
        <div className="flex flex-col gap-2">
          {automations.map((a) => {
            const tpl = a.templateId ? templatesById.get(a.templateId) : undefined
            const error = a.enabled ? getTemplateAvailabilityError(tpl) : null
            return (
              <div
                key={a.id}
                className={cn(
                  "rounded-md border px-3 py-2.5",
                  error
                    ? "border-amber-200/60 bg-amber-50/40 dark:border-amber-700/40 dark:bg-amber-500/5"
                    : "border-border bg-background/60"
                )}
              >
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="text-[12.5px] font-medium">{a.label}</div>
                      {a.enabled && !error && (
                        <Badge variant="secondary" className="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300 text-[10.5px]">
                          <CheckCircle2 className="h-3 w-3 mr-1" /> Active
                        </Badge>
                      )}
                      {error && (
                        <Badge variant="secondary" className="bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300 text-[10.5px]">
                          <AlertTriangle className="h-3 w-3 mr-1" /> {error}
                        </Badge>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] text-muted-foreground">{a.description}</div>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2 max-w-xl">
                      <Field label="Template" hint={tpl ? `Meta status: ${getTemplateStatusTheme(tpl.status).label}` : "No template selected"}>
                        <Select
                          value={a.templateId || ""}
                          onValueChange={(v) => patchAuto(a.id, { templateId: v || null })}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select approved template…" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="">— None —</SelectItem>
                            {DEMO_WHATSAPP_TEMPLATES.map((t) => {
                              const statusTheme = getTemplateStatusTheme(t.status)
                              const disabled = t.status !== "APPROVED"
                              return (
                                <SelectItem key={t.id} value={t.id} disabled={disabled} className="py-2">
                                  <div className="flex items-center gap-2">
                                    <span>{t.name}</span>
                                    <span className={cn("ml-1 text-[10px]", statusTheme.cls)}>
                                      ({WHATSAPP_LANGUAGES.find((l) => l.value === t.language)?.label || t.language})
                                    </span>
                                    <Badge variant={statusTheme.variant} className={cn("ml-auto text-[10px]", statusTheme.cls)}>
                                      {statusTheme.label}
                                    </Badge>
                                  </div>
                                </SelectItem>
                              )
                            })}
                          </SelectContent>
                        </Select>
                      </Field>
                      <Field label="Language">
                        <Select
                          value={a.language}
                          onValueChange={(v) => patchAuto(a.id, { language: v as WhatsAppLanguageCode })}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {WHATSAPP_LANGUAGES.map((l) => (
                              <SelectItem key={l.value} value={l.value}>
                                {l.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </Field>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1 pt-0.5 shrink-0">
                    <Switch checked={a.enabled} onCheckedChange={(c) => patchAuto(a.id, { enabled: c })} />
                    <div className="text-[10px] text-muted-foreground w-12 text-right">
                      {a.enabled ? "ON" : "OFF"}
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}

/* =========================================================
   WEBHOOKS
   ========================================================= */
function WebhooksSection() {
  const [wh, setWh] = React.useState<WhatsAppWebhookStatus>(DEFAULT_WHATSAPP_WEBHOOK)
  const [copyResult, setCopyResult] = React.useState<string | null>(null)

  const toggleEvent = (ev: WhatsAppWebhookEventType) =>
    setWh((prev) => ({
      ...prev,
      events: { ...prev.events, [ev]: !prev.events[ev] },
    }))

  const handleCopy = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(wh.url)
      }
      setCopyResult("Webhook URL copied.")
      setTimeout(() => setCopyResult(null), 2500)
    } catch {
      setCopyResult("Clipboard not available in this context.")
      setTimeout(() => setCopyResult(null), 2500)
    }
  }

  const verificationTheme = (v: WhatsAppWebhookStatus["verificationStatus"]) => {
    switch (v) {
      case "VERIFIED":
        return {
          cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300",
          label: "Verified",
          icon: <Check className="h-3.5 w-3.5" />,
        }
      case "PENDING":
        return {
          cls: "bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300",
          label: "Pending",
          icon: <Clock className="h-3.5 w-3.5" />,
        }
      case "FAILED":
        return {
          cls: "bg-red-100 text-red-700 dark:bg-red-500/10 dark:text-red-300",
          label: "Failed",
          icon: <X className="h-3.5 w-3.5" />,
        }
      default:
        return {
          cls: "bg-muted text-muted-foreground",
          label: "Not Configured",
          icon: <XCircle className="h-3.5 w-3.5" />,
        }
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="space-y-3">
        <SectionHeader
          label="Webhooks"
          right={
            <Badge variant="secondary" className={cn("text-[10.5px]", verificationTheme(wh.verificationStatus).cls)}>
              {verificationTheme(wh.verificationStatus).icon}
              <span className="ml-1">{verificationTheme(wh.verificationStatus).label}</span>
            </Badge>
          }
        />
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="sm:col-span-2 rounded-md border border-border bg-background/60 px-3 py-2">
            <div className="flex items-center gap-2">
              <Label className="text-[11px] font-medium text-muted-foreground shrink-0">Webhook URL</Label>
              <code className="flex-1 truncate rounded bg-muted px-2 py-1 font-mono text-[11.5px] tracking-tight">
                {wh.url}
              </code>
              <Button type="button" variant="outline" size="sm" onClick={handleCopy} className="h-7 px-2 text-[10.5px] shrink-0">
                <Copy className="h-3.5 w-3.5" />
                <span className="ml-1 hidden sm:inline">Copy</span>
              </Button>
            </div>
            {copyResult && <div className="mt-1.5 text-[10.5px] text-emerald-700 dark:text-emerald-400">{copyResult}</div>}
            <div className="mt-1.5 text-[10.5px] text-muted-foreground">
              Future Django route: Django implements this URL. Verify token lives only on backend.
            </div>
          </div>
          <RowField label="Verification Status" value={verificationTheme(wh.verificationStatus).label} />
          <RowField label="Last Webhook Received" value={formatDate(wh.lastReceivedAt)} />
        </div>
      </section>
      <Separator />
      <section className="space-y-3">
        <SectionHeader label="Events" />
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {([
            { id: "messages", label: "Messages", hint: "Inbound customer messages" },
            { id: "message_statuses", label: "Message Status", hint: "sent / delivered / read / failed" },
            { id: "template_status_updates", label: "Template Status", hint: "Meta review status changes" },
          ] as Array<{ id: WhatsAppWebhookEventType; label: string; hint: string }>).map((e) => (
            <div key={e.id} className="flex items-start justify-between gap-3 rounded-md border border-border bg-background/60 px-3 py-2">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium">{e.label}</div>
                <div className="truncate text-[10px] text-muted-foreground">{e.hint}</div>
              </div>
              <Switch checked={!!wh.events[e.id]} onCheckedChange={() => toggleEvent(e.id)} />
            </div>
          ))}
        </div>
        <div className="text-[11px] text-muted-foreground">
          Demo only — message status events power the timeline:
          <code className="mx-1 rounded bg-muted px-1 font-mono text-[10.5px]">whatsapp_message_sent</code>,
          <code className="mx-1 rounded bg-muted px-1 font-mono text-[10.5px]">whatsapp_message_delivered</code>,
          <code className="mx-1 rounded bg-muted px-1 font-mono text-[10.5px]">whatsapp_message_read</code>,
          <code className="mx-1 rounded bg-muted px-1 font-mono text-[10.5px]">whatsapp_message_failed</code>,
          <code className="mx-1 rounded bg-muted px-1 font-mono text-[10.5px]">whatsapp_template_changed</code>.
        </div>
      </section>
    </div>
  )
}

/* =========================================================
   MESSAGE LOGS
   ========================================================= */
function MessageLogsSection() {
  const [logs] = React.useState<WhatsAppMessageLog[]>(DEMO_WHATSAPP_MESSAGE_LOGS)
  return (
    <div className="flex flex-col gap-4">
      <section className="space-y-3">
        <SectionHeader
          label="Message Logs"
          right={
            <Badge variant="outline" className="text-[10.5px] text-muted-foreground">
              <ListOrdered className="h-3 w-3 mr-1" />
              {logs.length} rows · Demo
            </Badge>
          }
        />
        <div className="overflow-hidden rounded-md border border-border bg-background">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-[11.5px]">
              <thead className="bg-muted/40">
                <tr>
                  <th className="h-8 w-[170px] px-3 text-left font-medium text-muted-foreground">Date</th>
                  <th className="h-8 w-[100px] px-3 text-left font-medium text-muted-foreground">Order</th>
                  <th className="h-8 px-3 text-left font-medium text-muted-foreground">Customer</th>
                  <th className="h-8 w-[150px] px-3 text-left font-medium text-muted-foreground">Template</th>
                  <th className="h-8 w-[130px] px-3 text-left font-medium text-muted-foreground">Phone</th>
                  <th className="h-8 w-[110px] px-3 text-left font-medium text-muted-foreground">Status</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id} className="border-t border-border hover:bg-muted/30">
                    <td className="px-3 py-2 text-muted-foreground">{formatDate(l.sentAt)}</td>
                    <td className="px-3 py-2 font-mono text-[11px]">{l.orderNumber || "—"}</td>
                    <td className="px-3 py-2">{l.customerName || "—"}</td>
                    <td className="px-3 py-2">
                      {l.templateName ? (
                        <Badge variant="outline" className="text-[10.5px]">
                          <FileText className="h-3 w-3 mr-1" /> {l.templateName}
                        </Badge>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3 w-3 text-muted-foreground" />
                        <span className="font-mono text-[11px]">{l.phoneNumberMasked}</span>
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-col gap-1">
                        <MessageStatusBadge status={l.status} />
                        {l.errorMessage && (
                          <div className="text-[10px] text-red-700 dark:text-red-400 max-w-[240px] truncate" title={l.errorMessage}>
                            {l.errorMessage}
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="text-[11px] text-muted-foreground">
          Future Order Details action: <span className="font-medium">Send WhatsApp</span> → select Approved template → preview → send via Django.
        </div>
      </section>
    </div>
  )
}

/* =========================================================
   WHATSAPP BUSINESS SETTINGS ROOT
   ========================================================= */
export function WhatsAppBusinessSettings() {
  const [section, setSection] = React.useState<WaSectionId>("connection")

  const sectionItems: Array<{
    id: WaSectionId
    label: string
    icon: React.ComponentType<{ className?: string }>
    hint: string
  }> = [
    { id: "connection", label: "Connection", icon: Shield, hint: "Meta credentials status" },
    { id: "templates", label: "Templates", icon: FileText, hint: "Template library + sync" },
    { id: "automations", label: "Automations", icon: Zap, hint: "Event → template rules" },
    { id: "webhooks", label: "Webhooks", icon: Webhook, hint: "Meta callbacks URL" },
    { id: "logs", label: "Message Logs", icon: ListOrdered, hint: "Delivery audit trail" },
  ]

  return (
    <div className="flex h-full w-full flex-col gap-5">
      <div className="flex flex-wrap items-start gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-[15px] font-semibold leading-none">WhatsApp Business</h3>
          <Badge variant="secondary" className="text-[10px]">
            Meta Cloud API · Frontend demo
          </Badge>
        </div>
        <div className="mt-1 w-full text-[11.5px] text-muted-foreground">
          Architecture: React → Django → Meta WhatsApp Cloud API. No Cartley, no Twilio, no intermediate provider.
          Backend (Django/Railway) stores all credentials and secrets.
        </div>
      </div>

      <Tabs
        value={section}
        onValueChange={(v) => setSection(v as WaSectionId)}
        className="flex h-full min-h-0 w-full flex-1 flex-col"
      >
        <TabsList className="flex w-full flex-wrap gap-1 rounded-md border border-border bg-sidebar/40 p-1.5">
          {sectionItems.map((s) => (
            <TabsTrigger
              key={s.id}
              value={s.id}
              className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11.5px] data-[state=active]:bg-sidebar-accent data-[state=active]:text-sidebar-accent-foreground data-[state=active]:shadow-none"
            >
              <s.icon className="h-3.5 w-3.5 opacity-80" />
              <span>{s.label}</span>
            </TabsTrigger>
          ))}
        </TabsList>

        <div className="mt-3 flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden">
          <TabsContent value="connection" className="mt-0 h-full overflow-y-auto">
            <ConnectionSection />
          </TabsContent>
          <TabsContent value="templates" className="mt-0 h-full overflow-y-auto">
            <TemplatesSection />
          </TabsContent>
          <TabsContent value="automations" className="mt-0 h-full overflow-y-auto">
            <AutomationsSection />
          </TabsContent>
          <TabsContent value="webhooks" className="mt-0 h-full overflow-y-auto">
            <WebhooksSection />
          </TabsContent>
          <TabsContent value="logs" className="mt-0 h-full overflow-y-auto">
            <MessageLogsSection />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  )
}

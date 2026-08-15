import * as React from "react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Upload, Download, RotateCcw, Save, Eye, CheckCircle2 } from "lucide-react"
import { Separator } from "@/components/ui/separator"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import {
  getInvoiceSettings,
  updateInvoiceSettings,
  resetInvoiceSettings,
  DEFAULT_INVOICE_SETTINGS,
  type InvoiceSettings,
  type InvoicePaperSize,
} from "@/settings/invoice-settings"
import {
  generateInvoicePdf,
  downloadInvoicePdf,
} from "@/services/invoice-pdf"
import type { CreatedOrder } from "@/services/demo-orders-create"
import type { AvailableDiscount } from "@/services/demo-discount"
import { demoOrders } from "@/data/demo-orders"
import { buildDemoOrderDetail } from "@/data/demo-order-details"

const PREVIEW_ORDER_BASE = demoOrders[0]
const PREVIEW_ORDER_DETAIL = buildDemoOrderDetail(PREVIEW_ORDER_BASE)

const PREVIEW_ORDER: CreatedOrder = {
  orderNumber: PREVIEW_ORDER_DETAIL.orderNumber,
  customerName: PREVIEW_ORDER_DETAIL.customerName,
  mobileNumber: PREVIEW_ORDER_DETAIL.mobileNumber,
  createdAt: PREVIEW_ORDER_DETAIL.createdAt,
  address: PREVIEW_ORDER_DETAIL.address,
  lines: PREVIEW_ORDER_DETAIL.lines.map((l) => ({
    productId: l.productId,
    productName: l.productName,
    quantity: l.quantity,
    unitPrice: l.unitPrice,
    addons: l.addons,
    lineTotal: l.lineTotal,
  })),
  subtotal: PREVIEW_ORDER_DETAIL.subtotal,
  selectedDiscount:
    PREVIEW_ORDER_DETAIL.discountPercentage > 0
      ? ({
          id: "preview",
          label: `${PREVIEW_ORDER_DETAIL.discountPercentage}%`,
          percentage: PREVIEW_ORDER_DETAIL.discountPercentage,
        } as AvailableDiscount)
      : null,
  discountPercentage: PREVIEW_ORDER_DETAIL.discountPercentage,
  discountAmount: PREVIEW_ORDER_DETAIL.discountAmount,
  total: PREVIEW_ORDER_DETAIL.total,
}

function readImageAsDataUrl(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ""))
    reader.onerror = () => resolve(null)
    reader.readAsDataURL(file)
  })
}

export function InvoiceTemplateSettings() {
  const [settings, setSettings] = React.useState<InvoiceSettings>(() =>
    getInvoiceSettings()
  )
  const [pdfUrl, setPdfUrl] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [savedAt, setSavedAt] = React.useState<Date | null>(null)
  const pdfPreviewRef = React.useRef<HTMLIFrameElement | null>(null)

  const patch = (p: Partial<InvoiceSettings>) =>
    setSettings((prev) => ({ ...prev, ...p }))

  React.useEffect(() => {
    let cancelled = false
    const next = settings
    ;(async () => {
      setBusy(true)
      try {
        const result = await generateInvoicePdf(PREVIEW_ORDER, {
          settings: next,
        })
        if (cancelled) return
        if (pdfUrl) URL.revokeObjectURL(pdfUrl)
        const url = URL.createObjectURL(result.blob)
        setPdfUrl(url)
      } catch {
        /* no-op */
      } finally {
        setBusy(false)
      }
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings])

  React.useEffect(() => {
    return () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl)
    }
  }, [pdfUrl])

  const handleSave = () => {
    updateInvoiceSettings(settings)
    setSavedAt(new Date())
  }

  const handleReset = () => {
    const d = resetInvoiceSettings()
    setSettings(d)
    setSavedAt(new Date())
  }

  const handleDownload = async () => {
    const result = await generateInvoicePdf(PREVIEW_ORDER, { settings })
    downloadInvoicePdf(result.file)
  }

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    const url = await readImageAsDataUrl(f)
    if (!url) return
    patch({ logoDataUrl: url })
    e.target.value = ""
  }

  return (
    <div className="grid w-full gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(380px,0.9fr)]">
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-start gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[15px] font-semibold leading-none">Invoice Template</h3>
            <Badge variant="secondary" className="text-[10px]">
              localStorage demo
            </Badge>
          </div>
          {savedAt && (
            <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Saved {savedAt.toLocaleTimeString()}
            </span>
          )}
          <div className="mt-1 w-full text-[11.5px] text-muted-foreground">
            Preview updates live. Save commits to local demo storage. Future: <span className="font-mono">GET / PATCH /settings/invoice</span>.
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <section className="space-y-3">
            <Heading label="Business" />
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Field label="Company Name">
                <Input
                  value={settings.companyName}
                  onChange={(e) => patch({ companyName: e.target.value })}
                />
              </Field>
              <Field label="Company Name Arabic" dir="rtl">
                <Input
                  dir="rtl"
                  value={settings.companyNameArabic}
                  onChange={(e) => patch({ companyNameArabic: e.target.value })}
                />
              </Field>
              <Field label="Address" className="sm:col-span-2">
                <Input
                  value={settings.address}
                  onChange={(e) => patch({ address: e.target.value })}
                />
              </Field>
              <div className="grid grid-cols-2 gap-2.5 sm:col-span-2">
                <Field label="Phone">
                  <Input
                    value={settings.phone}
                    onChange={(e) => patch({ phone: e.target.value })}
                  />
                </Field>
                <Field label="Email">
                  <Input
                    value={settings.email}
                    onChange={(e) => patch({ email: e.target.value })}
                  />
                </Field>
              </div>
              <Field label="Website">
                <Input
                  value={settings.website}
                  onChange={(e) => patch({ website: e.target.value })}
                />
              </Field>
              <Field label="Logo">
                <div className="flex items-center gap-3">
                  <label
                    htmlFor="inv-logo"
                    className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-3 text-xs font-medium hover:bg-muted"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Upload
                  </label>
                  <input
                    id="inv-logo"
                    type="file"
                    accept="image/*"
                    onChange={handleUploadLogo}
                    className="hidden"
                  />
                  {settings.logoDataUrl ? (
                    <img
                      src={settings.logoDataUrl}
                      alt="logo"
                      className="h-10 rounded border border-sidebar-border bg-card object-contain"
                    />
                  ) : (
                    <span className="text-xs text-muted-foreground">No logo</span>
                  )}
                  {settings.logoDataUrl && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => patch({ logoDataUrl: null })}
                      className="h-8 px-2 text-[11px]"
                    >
                      Clear
                    </Button>
                  )}
                </div>
              </Field>
            </div>
          </section>

          <Separator />
          <section className="space-y-3">
            <Heading label="Invoice" />
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Field label="Invoice Title">
                <Input
                  value={settings.invoiceTitle}
                  onChange={(e) => patch({ invoiceTitle: e.target.value })}
                />
              </Field>
              <Field label="Invoice Prefix">
                <Input
                  value={settings.invoicePrefix}
                  onChange={(e) => patch({ invoicePrefix: e.target.value })}
                />
              </Field>
            </div>
          </section>

          <Separator />
          <section className="space-y-3">
            <Heading label="Display Options" />
            <div className="grid gap-2 sm:grid-cols-2">
              <SwitchRow
                label="Show logo"
                checked={settings.showLogo}
                onCheckedChange={(c) => patch({ showLogo: c })}
              />
              <SwitchRow
                label="Show customer mobile"
                checked={settings.showCustomerMobile}
                onCheckedChange={(c) => patch({ showCustomerMobile: c })}
              />
              <SwitchRow
                label="Show delivery address"
                checked={settings.showDeliveryAddress}
                onCheckedChange={(c) => patch({ showDeliveryAddress: c })}
              />
              <SwitchRow
                label="Show discount"
                checked={settings.showDiscount}
                onCheckedChange={(c) => patch({ showDiscount: c })}
              />
              <SwitchRow
                label="Show order date"
                checked={settings.showOrderDate}
                onCheckedChange={(c) => patch({ showOrderDate: c })}
              />
              <SwitchRow
                label="Show order number"
                checked={settings.showOrderNumber}
                onCheckedChange={(c) => patch({ showOrderNumber: c })}
              />
            </div>
          </section>

          <Separator />
          <section className="space-y-3">
            <Heading label="Footer" />
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Field label="Footer English">
                <Textarea
                  rows={2}
                  value={settings.footerText}
                  onChange={(e) => patch({ footerText: e.target.value })}
                />
              </Field>
              <Field label="Footer Arabic" dir="rtl">
                <Textarea
                  rows={2}
                  dir="rtl"
                  value={settings.footerTextArabic}
                  onChange={(e) => patch({ footerTextArabic: e.target.value })}
                />
              </Field>
            </div>
          </section>

          <Separator />
          <section className="space-y-3">
            <Heading label="Paper & Color" />
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Field label="Paper Size">
                <Select
                  value={settings.paperSize}
                  onValueChange={(v) =>
                    patch({ paperSize: v as InvoicePaperSize })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="A4">A4</SelectItem>
                    <SelectItem value="80mm">80mm Thermal</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Primary Color">
                <div className="flex items-center gap-2">
                  <div
                    className="h-9 w-9 shrink-0 rounded-md border border-border"
                    style={{ backgroundColor: settings.primaryColor }}
                  />
                  <Input
                    type="color"
                    value={settings.primaryColor}
                    onChange={(e) => patch({ primaryColor: e.target.value })}
                    className="h-9 px-2 py-1"
                  />
                  <code className="text-xs text-muted-foreground">
                    {settings.primaryColor}
                  </code>
                </div>
              </Field>
            </div>
          </section>
        </div>

        <div className="sticky bottom-0 z-10 mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border bg-background/95 py-2.5 backdrop-blur">
          <div className="text-[11px] text-muted-foreground">
            Defaults: <code className="rounded bg-muted px-1.5 py-0.5 text-[10px]">
              {DEFAULT_INVOICE_SETTINGS.companyName} · {DEFAULT_INVOICE_SETTINGS.paperSize}
            </code>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleReset}
              className="h-8 px-2.5 text-[11px]"
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              Reset
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownload}
              disabled={busy}
              className="h-8 px-2.5 text-[11px]"
            >
              <Download className="mr-1.5 h-3.5 w-3.5" />
              Download PDF
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSave}
              className="h-8 px-2.5 text-[11px]"
            >
              <Save className="mr-1.5 h-3.5 w-3.5" />
              Save
            </Button>
          </div>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex items-center gap-2 px-1 py-1.5">
          <Eye className="h-4 w-4 text-primary" />
          <div className="text-[13px] font-semibold">Invoice Preview</div>
          <div className="text-[10.5px] text-muted-foreground">
            Live update · Uses order {PREVIEW_ORDER.orderNumber}
          </div>
        </div>
        <div className="h-full min-h-[540px] w-full overflow-hidden rounded-md border border-border bg-muted/20">
          {busy ? (
            <div className="flex h-full min-h-[540px] items-center justify-center text-xs text-muted-foreground">
              Rendering preview…
            </div>
          ) : pdfUrl ? (
            <iframe
              ref={pdfPreviewRef}
              title="Invoice Preview"
              src={pdfUrl}
              className={cn(
                "h-full w-full min-h-[540px] border-0 bg-background"
              )}
            />
          ) : (
            <div className="flex h-full min-h-[540px] items-center justify-center text-xs text-muted-foreground">
              Preview unavailable.
            </div>
          )}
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
  dir,
  className,
}: {
  label: string
  children: React.ReactNode
  dir?: "rtl" | "ltr"
  className?: string
}) {
  return (
    <label className={`flex flex-col gap-1.5 ${className ?? ""}`} dir={dir}>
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

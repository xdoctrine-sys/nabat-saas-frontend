import * as DialogPrimitive from "@radix-ui/react-dialog"
import {
  CircleCheck,
  Printer,
  Share2,
  X,
  MessageCircle,
  Download,
} from "lucide-react"
import {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { formatQAR } from "@/data/demo-products"
import type { CreatedOrder } from "@/services/demo-orders-create"
import { formatOrderDate } from "@/services/demo-orders-create"
import { DEMO_QATAR_ZONES } from "@/data/demo-qatar-zones"
import { cn } from "@/lib/utils"

interface OrderSuccessDialogProps {
  open: boolean
  order: CreatedOrder | null
  onPrint: () => void
  onShare: () => void
  onWhatsApp: () => void
  onDownloadPdf: () => void
  onClose: () => void
}

const resolveZoneLabel = (value: string | null | undefined): string | null => {
  if (!value) return null
  return DEMO_QATAR_ZONES.find((z) => z.value === value)?.label || value
}

export function OrderSuccessDialog({
  open,
  order,
  onPrint,
  onShare,
  onWhatsApp,
  onDownloadPdf,
  onClose,
}: OrderSuccessDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogPortal>
        <DialogOverlay className="!z-[75] bg-black/30" />
        <DialogPrimitive.Content
          aria-describedby={order ? `success-desc-${order.orderNumber}` : undefined}
          className={cn(
            "fixed top-1/2 left-1/2 !z-[80] grid max-h-[calc(100dvh-2rem)] w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-xl bg-background p-4 text-sm text-foreground ring-1 ring-border shadow-2xl duration-100 outline-none pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-md sm:p-6 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
          )}
        >
          {order ? (
            <div className="flex flex-col items-center text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary ring-1 ring-primary/20">
                <CircleCheck className="size-9" strokeWidth={2} />
              </div>

              <DialogTitle className="mt-4 text-base font-semibold text-foreground">
                Order created successfully
              </DialogTitle>
              <DialogDescription
                id={`success-desc-${order.orderNumber}`}
                className="mt-1 sr-only"
              >
                Order {order.orderNumber} created.
              </DialogDescription>

              <div className="mt-2 inline-flex items-center gap-2 rounded-lg bg-muted px-3 py-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Order Number
                </span>
                <span className="text-sm font-semibold tracking-wide text-foreground">
                  {order.orderNumber}
                </span>
              </div>

              <dl className="mt-5 w-full space-y-2.5 text-sm">
                <div className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2">
                  <dt className="text-xs font-medium text-muted-foreground">
                    Date
                  </dt>
                  <dd className="text-xs text-foreground">
                    {formatOrderDate(order.createdAt)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2">
                  <dt className="shrink-0 text-xs font-medium text-muted-foreground">
                    Customer
                  </dt>
                  <dd className="min-w-0 break-words text-right text-sm font-medium text-foreground">
                    {order.customerName}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2">
                  <dt className="shrink-0 text-xs font-medium text-muted-foreground">
                    Mobile
                  </dt>
                  <dd className="min-w-0 break-words text-right text-sm tabular-nums text-foreground">
                    {order.mobileNumber}
                  </dd>
                </div>

                {(() => {
                  const rows: { label: string; value: string }[] = []
                  const zoneLabel = resolveZoneLabel(order.address.zone)
                  if (zoneLabel) rows.push({ label: "Zone", value: zoneLabel })
                  if (order.address.street)
                    rows.push({ label: "Street", value: order.address.street })
                  if (order.address.buildingNumber)
                    rows.push({
                      label: "Building",
                      value: order.address.buildingNumber,
                    })
                  if (
                    order.address.location?.locationLabel ||
                    (order.address.location?.latitude != null &&
                      order.address.location?.longitude != null)
                  ) {
                    const loc = order.address.location
                    const label =
                      loc.locationLabel ||
                      `${loc.latitude?.toFixed(5)}, ${loc.longitude?.toFixed(5)}`
                    rows.push({ label: "Location", value: label })
                  }
                  if (rows.length === 0) return null
                  return (
                    <div className="rounded-lg border border-border bg-card px-3 py-2 text-left">
                      <div className="mb-1 text-xs font-medium text-muted-foreground">
                        Delivery Address
                      </div>
                      <dl className="space-y-1">
                        {rows.map((r) => (
                          <div
                            key={r.label}
                            className="flex items-start justify-between gap-3"
                          >
                            <dt className="shrink-0 text-[11px] font-medium text-muted-foreground/80">
                              {r.label}
                            </dt>
                            <dd className="text-right text-xs text-foreground break-all">
                              {r.value}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )
                })()}

                {order.discountPercentage > 0 ? (
                  <div className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2">
                    <dt className="text-xs font-medium text-muted-foreground">
                      Discount
                    </dt>
                    <dd className="text-sm text-primary">
                      {order.discountPercentage}%
                    </dd>
                  </div>
                ) : null}
                <div className="flex items-center justify-between rounded-lg border border-primary/20 bg-primary/5 px-3 py-2.5">
                  <dt className="text-xs font-semibold text-foreground">
                    Total
                  </dt>
                  <dd className="text-base font-bold tabular-nums text-primary">
                    {formatQAR(order.total)}
                  </dd>
                </div>
              </dl>

              <div className="mt-6 grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
                <Button
                  type="button"
                  variant="default"
                  onClick={onPrint}
                  className="h-10 font-medium"
                >
                  <Printer className="size-4" />
                  Print Invoice
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={onShare}
                  className="h-10 font-medium"
                >
                  <Share2 className="size-4" />
                  Share Invoice
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={onWhatsApp}
                  className="h-10 font-medium"
                >
                  <MessageCircle className="size-4" />
                  Open WhatsApp
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={onDownloadPdf}
                  className="h-10 font-medium"
                >
                  <Download className="size-4" />
                  Download PDF
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={onClose}
                  className="h-10 font-medium sm:col-span-2"
                >
                  <X className="size-4" />
                  Close
                </Button>
              </div>
            </div>
          ) : null}
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  )
}

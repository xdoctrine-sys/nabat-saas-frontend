import { FileText, Eye, Download, Send, Share2, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import type { PaymentStatus } from "@/data/demo-orders"
import { paymentStatusMeta } from "@/components/orders/details/order-payment-section"

export interface OrderInvoiceSectionProps {
  orderNumber: string
  /**
   * Canonical payment status from the order (order.paymentStatus).
   * Displayed as a badge next to the invoice number. Never derived from
   * payment verification.
   */
  paymentStatus?: PaymentStatus | null
  onView?: () => void
  onDownload?: () => void
  onSend?: () => void
  onShare?: () => void
  busyView?: boolean
  busyDownload?: boolean
  busySend?: boolean
  busyShare?: boolean
  disabled?: boolean
  className?: string
  onPrint?: () => void
  busyPrint?: boolean
}

export function OrderInvoiceSection({
  orderNumber,
  paymentStatus,
  onView,
  onDownload,
  onSend,
  onShare,
  busyView,
  busyDownload,
  busySend,
  busyShare,
  disabled = false,
  className,
  onPrint,
  busyPrint,
}: OrderInvoiceSectionProps) {
  const handleView = onView ?? onPrint
  const isBusyView = busyView ?? busyPrint ?? false
  const statusMeta = paymentStatus ? paymentStatusMeta(paymentStatus) : null
  return (
    <section className={cn("space-y-0 p-0 sm:p-0", className)}>
      <div className="flex items-center gap-2 border-y border-sidebar-border bg-sidebar-accent/70 px-4 py-3 sm:px-6">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-sidebar text-sidebar-foreground">
          <FileText className="h-3.5 w-3.5" />
        </div>
        <h3 className="text-sm font-semibold">Invoice</h3>
      </div>
      <div className="space-y-3 p-4 sm:p-6">
        <div>
          <div className="text-xs text-sidebar-foreground/60">Invoice</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">Invoice {orderNumber}</span>
            {statusMeta ? (
              <Badge variant={statusMeta.variant} className="shrink-0">
                <span className="inline-flex items-center gap-1">
                  {statusMeta.icon}
                  {statusMeta.label}
                </span>
              </Badge>
            ) : null}
          </div>
        </div>
        {disabled ? (
          <div className="rounded-md border border-dashed border-sidebar-border px-3 py-2 text-xs text-sidebar-foreground/60">
            Save changes before generating the updated invoice.
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleView}
              disabled={isBusyView}
            >
              <Eye className="mr-1.5 h-4 w-4" />
              View Invoice
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onDownload}
              disabled={busyDownload}
            >
              <Download className="mr-1.5 h-4 w-4" />
              Download Invoice PDF
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onSend}
              disabled={busySend}
            >
              {busySend ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Send className="mr-1.5 h-4 w-4" />
              )}
              Send Invoice
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onShare}
              disabled={busyShare}
            >
              <Share2 className="mr-1.5 h-4 w-4" />
              Share
            </Button>
          </div>
        )}
      </div>
    </section>
  )
}

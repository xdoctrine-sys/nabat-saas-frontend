import { FileText, Printer, Download, Share2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export interface OrderInvoiceSectionProps {
  orderNumber: string
  onPrint?: () => void
  onDownload?: () => void
  onShare?: () => void
  busyPrint?: boolean
  busyDownload?: boolean
  busyShare?: boolean
  disabled?: boolean
  className?: string
}

export function OrderInvoiceSection({
  orderNumber,
  onPrint,
  onDownload,
  onShare,
  busyPrint,
  busyDownload,
  busyShare,
  disabled = false,
  className,
}: OrderInvoiceSectionProps) {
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
          <div className="mt-0.5 text-sm font-semibold">Invoice {orderNumber}</div>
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
              onClick={onPrint}
              disabled={busyPrint}
            >
              <Printer className="mr-1.5 h-4 w-4" />
              Print
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onDownload}
              disabled={busyDownload}
            >
              <Download className="mr-1.5 h-4 w-4" />
              Download PDF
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

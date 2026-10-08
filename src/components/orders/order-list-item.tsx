import * as React from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { DemoOrder, OrderStatus, PaymentStatus } from "@/data/demo-orders"
import {
  buildBackendSaasOrderInvoicePdfUrl,
  openBackendInvoiceInNewTab,
} from "@/services/api/invoice-settings"
import { USE_BACKEND_API } from "@/services/api/client"
import { isPaymentVerificationApproved } from "@/services/api/orders"
import { FileText, Download, CheckCircle2, Clock, AlertCircle } from "lucide-react"

const statusVariant: Record<OrderStatus, "default" | "secondary" | "outline" | "destructive"> = {
  New: "default",
  Confirmed: "default",
  Preparing: "secondary",
  Ready: "secondary",
  "Out for Delivery": "outline",
  Delivered: "outline",
  Cancelled: "destructive",
}

function paymentBadgeMeta(
  paymentStatus: PaymentStatus | null | undefined,
  verification: DemoOrder["paymentVerification"]
): {
  label: string
  variant: "default" | "secondary" | "outline" | "destructive"
  icon: React.ReactNode
} | null {
  const s = paymentStatus
  const verificationApproved = isPaymentVerificationApproved(verification)
  if (verificationApproved) {
    return {
      label: "Verified",
      variant: "default",
      icon: <CheckCircle2 className="h-2.5 w-2.5" />,
    }
  }
  if (s === "verified" || s === "paid") {
    return {
      label: "Paid · Not verified",
      variant: "secondary",
      icon: <Clock className="h-2.5 w-2.5" />,
    }
  }
  if (s === "partially_paid") {
    return {
      label: "Partially paid",
      variant: "secondary",
      icon: <Clock className="h-2.5 w-2.5" />,
    }
  }
  if (s === "pending") {
    return {
      label: "Pending",
      variant: "secondary",
      icon: <Clock className="h-2.5 w-2.5" />,
    }
  }
  if (s === "unpaid" || s == null) {
    return {
      label: "Unpaid",
      variant: "outline",
      icon: <AlertCircle className="h-2.5 w-2.5" />,
    }
  }
  return {
    label: "Unpaid",
    variant: "outline",
    icon: <AlertCircle className="h-2.5 w-2.5" />,
  }
}

function formatTime(d: Date): string {
  const hh = d.getHours() % 12 === 0 ? 12 : d.getHours() % 12
  const mm = d.getMinutes().toString().padStart(2, "0")
  const ap = d.getHours() >= 12 ? "PM" : "AM"
  return `${hh}:${mm} ${ap}`
}

function formatDateLabel(date: Date): string {
  const now = new Date()
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const n = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const diffDays = Math.round((d.getTime() - n.getTime()) / 86400000)
  const time = formatTime(date)
  if (diffDays === 0) return `Today · ${time}`
  if (diffDays === -1) return `Yesterday · ${time}`
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ]
  return `${date.getDate()} ${months[date.getMonth()]} · ${time}`
}

export interface OrderListItemProps {
  order: DemoOrder
  selected: boolean
  onSelect: (order: DemoOrder) => void
}

export function OrderListItem({ order, selected, onSelect }: OrderListItemProps) {
  const createdAt = order.createdAt instanceof Date && !isNaN(order.createdAt.getTime()) ? order.createdAt : null
  const dateLabel = createdAt ? formatDateLabel(createdAt) : formatTimeOrFallback(order)

  const orderId = (order.id ?? order.orderNumber) as string | number
  const invoicePdfUrl = buildBackendSaasOrderInvoicePdfUrl(orderId)

  const handleViewInvoice = (e: React.MouseEvent) => {
    e.stopPropagation()
    openBackendInvoiceInNewTab(invoicePdfUrl)
  }
  const handleDownloadInvoice = (e: React.MouseEvent) => {
    e.stopPropagation()
    openBackendInvoiceInNewTab(invoicePdfUrl)
  }

  return (
    <div
      className={cn(
        "flex w-full flex-col items-start border-b last:border-b-0 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
        selected && "bg-sidebar-accent text-sidebar-accent-foreground"
      )}
    >
      <button
        type="button"
        onClick={() => onSelect(order)}
        className="flex w-full flex-col items-start gap-2 p-4 text-left text-sm leading-tight"
      >
        <div className="flex w-full items-start gap-2">
          <span className="truncate font-medium text-foreground">{order.customerName}</span>
          <span className="ml-auto shrink-0 text-[11px] text-muted-foreground leading-5">
            {dateLabel}
          </span>
        </div>
        <div className="w-full">
          <div className="font-semibold text-sidebar-foreground">{order.orderNumber}</div>
          <div className="mt-1 flex w-full flex-wrap items-center gap-2">
            <span className="truncate text-xs text-muted-foreground">
              {order.itemsCount} items · QAR {order.total}
            </span>
            {(() => {
              const p = paymentBadgeMeta(order.paymentStatus, order.paymentVerification)
              if (!p) return null
              return (
                <Badge
                  variant={p.variant}
                  className="ml-auto shrink-0 h-5 px-1.5 text-[10px]"
                >
                  <span className="inline-flex items-center gap-1">
                    {p.icon}
                    {p.label}
                  </span>
                </Badge>
              )
            })()}
            <Badge variant={statusVariant[order.status]} className="shrink-0">
              {order.status}
            </Badge>
          </div>
        </div>
      </button>
      {USE_BACKEND_API && orderId != null && String(orderId).trim().length > 0 ? (
        <div className="flex w-full items-center gap-2 px-4 pb-4 pt-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleViewInvoice}
            className="h-7 flex-1 px-2 text-[10.5px]"
          >
            <FileText className="mr-1 h-3 w-3" />
            View Invoice
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleDownloadInvoice}
            className="h-7 flex-1 px-2 text-[10.5px]"
          >
            <Download className="mr-1 h-3 w-3" />
            Download Invoice PDF
          </Button>
        </div>
      ) : null}
    </div>
  )
}

function formatTimeOrFallback(order: DemoOrder): string {
  const anyOrder = order as DemoOrder & {
    created_at?: unknown
    date?: unknown
    placedAt?: unknown
    updatedAt?: unknown
  }
  const candidates = [
    order.createdAt,
    anyOrder.created_at,
    anyOrder.placedAt,
    anyOrder.updatedAt,
    anyOrder.date,
  ]
  for (const raw of candidates) {
    if (raw == null) continue
    const d = raw instanceof Date ? raw : new Date(raw as any)
    if (d instanceof Date && !isNaN(d.getTime())) return formatTime(d)
  }
  return "—"
}

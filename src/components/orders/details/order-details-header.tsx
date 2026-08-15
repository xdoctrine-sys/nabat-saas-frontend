import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { OrderStatus } from "@/data/demo-orders"
import { cn } from "@/lib/utils"
import { Pencil, X, Check } from "lucide-react"
import * as React from "react"

const statusVariant: Record<OrderStatus, "default" | "secondary" | "outline" | "destructive"> = {
  New: "default",
  Confirmed: "default",
  Preparing: "secondary",
  Ready: "secondary",
  "Out for Delivery": "outline",
  Delivered: "outline",
  Cancelled: "destructive",
}

export interface OrderDetailsHeaderProps {
  orderNumber: string
  createdAt: Date
  status: OrderStatus
  editing: boolean
  canEditStatus?: boolean
  onEdit?: () => void
  onCancelEdit?: () => void
  onSave?: () => void
  onStatusChange?: (s: OrderStatus) => void
  statusOptions?: OrderStatus[]
  className?: string
}

function formatDateTime(d: Date): string {
  const today = new Date()
  const sameDay =
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate()
  const dayLabel = sameDay ? "Today" : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" })
  const hh = d.getHours() % 12 === 0 ? 12 : d.getHours() % 12
  const mm = d.getMinutes().toString().padStart(2, "0")
  const ap = d.getHours() >= 12 ? "PM" : "AM"
  return `${dayLabel} · ${hh}:${mm} ${ap}`
}

export function OrderDetailsHeader({
  orderNumber,
  createdAt,
  status,
  editing,
  canEditStatus = true,
  onEdit,
  onCancelEdit,
  onSave,
  onStatusChange,
  statusOptions,
  className,
}: OrderDetailsHeaderProps) {
  const [statusMenu, setStatusMenu] = React.useState(false)
  const options = statusOptions ?? [
    "New",
    "Confirmed",
    "Preparing",
    "Ready",
    "Out for Delivery",
    "Delivered",
    "Cancelled",
  ]
  return (
    <div
      className={cn(
        "flex flex-col gap-4 border-b border-border bg-background p-0 pb-4 pt-0 sm:pb-5",
        className
      )}
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold tracking-tight text-foreground">
          Order {orderNumber}
        </h2>
        <p className="text-sm text-muted-foreground">{formatDateTime(createdAt)}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 sm:justify-between">
        <div className="flex items-center gap-2">
          {editing && canEditStatus ? (
            <div className="relative">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setStatusMenu((v) => !v)}
                className="pr-7"
              >
                <Badge variant={statusVariant[status]} className="mr-2">
                  {status}
                </Badge>
                Change
              </Button>
              {statusMenu && (
                <div className="absolute left-0 z-30 mt-1 flex min-w-[160px] flex-col rounded-md border border-border bg-popover p-1 text-sm shadow-md">
                  {options.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        onStatusChange?.(opt)
                        setStatusMenu(false)
                      }}
                      className={cn(
                        "flex items-center justify-between rounded-sm px-2 py-1.5 text-left hover:bg-accent hover:text-accent-foreground",
                        status === opt && "bg-accent text-accent-foreground"
                      )}
                    >
                      <span className="flex items-center gap-2">
                        <Badge variant={statusVariant[opt]} className="text-[11px]">
                          {opt}
                        </Badge>
                      </span>
                      {status === opt && <Check className="h-3.5 w-3.5" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <Badge variant={statusVariant[status]}>{status}</Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          {editing ? (
            <>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onCancelEdit}
              >
                <X className="mr-1.5 h-4 w-4" />
                Cancel
              </Button>
              <Button type="button" size="sm" onClick={onSave}>
                <Check className="mr-1.5 h-4 w-4" />
                Save Changes
              </Button>
            </>
          ) : (
            <Button type="button" variant="outline" size="sm" onClick={onEdit}>
              <Pencil className="mr-1.5 h-4 w-4" />
              Edit Order
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import type { DemoOrder, OrderStatus } from "@/data/demo-orders"

const statusVariant: Record<OrderStatus, "default" | "secondary" | "outline" | "destructive"> = {
  New: "default",
  Confirmed: "default",
  Preparing: "secondary",
  Ready: "secondary",
  "Out for Delivery": "outline",
  Delivered: "outline",
  Cancelled: "destructive",
}

function formatTime(d: Date): string {
  const hh = d.getHours() % 12 === 0 ? 12 : d.getHours() % 12
  const mm = d.getMinutes().toString().padStart(2, "0")
  const ap = d.getHours() >= 12 ? "PM" : "AM"
  return `${hh}:${mm} ${ap}`
}

export interface OrderListItemProps {
  order: DemoOrder
  selected: boolean
  onSelect: (order: DemoOrder) => void
}

export function OrderListItem({ order, selected, onSelect }: OrderListItemProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(order)}
      className={cn(
        "flex w-full flex-col items-start gap-2 border-b p-4 text-left text-sm leading-tight last:border-b-0 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
        selected && "bg-sidebar-accent text-sidebar-accent-foreground"
      )}
    >
      <div className="flex w-full items-center gap-2">
        <span className="truncate font-medium text-foreground">{order.customerName}</span>
        <span className="ml-auto shrink-0 text-xs text-muted-foreground">
          {formatTime(order.createdAt)}
        </span>
      </div>
      <div className="w-full">
        <div className="font-semibold text-sidebar-foreground">{order.orderNumber}</div>
        <div className="mt-1 flex w-full items-center gap-2">
          <span className="truncate text-xs text-muted-foreground">
            {order.itemsCount} items · QAR {order.total}
          </span>
          <Badge variant={statusVariant[order.status]} className="ml-auto shrink-0">
            {order.status}
          </Badge>
        </div>
      </div>
    </button>
  )
}

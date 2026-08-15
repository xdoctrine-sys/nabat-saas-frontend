import * as React from "react"
import { ArrowLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { DemoOrderDetail } from "@/data/demo-order-details"
import type { OrderActivityEvent } from "@/data/demo-order-details"
import type { Driver } from "@/lib/delivery-permissions"
import {
  getDemoDrivers,
  type DeliveryCurrentUser,
} from "@/lib/delivery-permissions"
import DeliveryOverview from "./delivery-overview"
import { DeliveryDetails } from "./delivery-details"

interface Entry {
  orderId: string
  orderNumber: string
  customerName: string
  delivery: import("@/lib/delivery-permissions").Delivery
}

export interface DeliveryDashboardProps {
  currentUser?: DeliveryCurrentUser | null
  orders: Map<string, { detail: DemoOrderDetail; activity: OrderActivityEvent[] }>
  drivers?: Driver[]
  onUpdateOrder: (
    id: string,
    updater: (draft: DemoOrderDetail) => void | Partial<DemoOrderDetail>
  ) => void
  onPushActivity: (
    id: string,
    data: Omit<OrderActivityEvent, "id" | "orderId" | "createdAt"> & {
      createdAt?: Date
    }
  ) => string
  selectedOrderId?: string | null
  onClearSelected?: () => void
  onSelectDelivery?: (detail: DemoOrderDetail) => void
  onViewOrder?: (detail: DemoOrderDetail) => void
  onSyncOrderStatus?: (id: string, status: DemoOrderDetail["status"]) => void
}

export function DeliveryDashboard(props: DeliveryDashboardProps) {
  const demo = React.useMemo(() => getDemoDrivers(), [])
  const currentUser: DeliveryCurrentUser | null =
    props.currentUser ?? demo.currentAsDeliveryUser
  const drivers: Driver[] = props.drivers ?? demo.drivers

  const entries: Entry[] = React.useMemo(() => {
    const list: Entry[] = []
    for (const item of props.orders.values()) {
      const d = item.detail as DemoOrderDetail & {
        orderNumber?: string
        customerName?: string
      }
      if (!d?.delivery) continue
      list.push({
        orderId: d.id,
        orderNumber: (d as any).orderNumber ?? d.id,
        customerName: (d as any).customerName ?? "Customer",
        delivery: d.delivery,
      })
    }
    return list
  }, [props.orders])

  const selected = props.selectedOrderId
    ? props.orders.get(props.selectedOrderId)?.detail ?? null
    : null

  if (!selected) {
    return <DeliveryOverview entries={entries} />
  }

  return (
    <div className="flex h-full w-full flex-col gap-4">
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => props.onClearSelected?.()}
          className="h-8 px-2 text-xs"
        >
          <ArrowLeft className="mr-1 size-3.5" aria-hidden />
          Overview
        </Button>
      </div>
      <DeliveryDetails
        detail={selected}
        delivery={selected.delivery}
        currentUser={currentUser}
        drivers={drivers}
        onUpdateDelivery={(updater) => {
          props.onUpdateOrder(selected.id, (draft) => {
            updater((draft as any).delivery)
          })
        }}
        onPushActivity={(data) => props.onPushActivity(selected.id, data)}
        onClose={() => props.onClearSelected?.()}
        onViewOrder={() => props.onViewOrder?.(selected)}
        onSyncOrderStatus={(status) =>
          props.onSyncOrderStatus?.(selected.id, status)
        }
      />
    </div>
  )
}

export default DeliveryDashboard

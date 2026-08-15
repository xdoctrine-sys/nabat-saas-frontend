import { OrderDetailsView } from "@/components/orders/details/order-details-view"
import { HomePage } from "@/pages/HomePage"
import { useOrdersWorkspace } from "@/contexts/orders-workspace"
import type { DemoOrderDetail } from "@/data/demo-order-details"
import type { OrderActivityEvent } from "@/data/demo-order-details"

function OrdersWorkspaceContent() {
  const { orders, selectedOrderId, updateOrder, pushActivity } = useOrdersWorkspace()
  const selected = selectedOrderId ? orders.get(selectedOrderId) ?? null : null

  if (!selected) {
    return (
      <div className="h-full min-h-0 w-full">
        <HomePage compact />
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 w-full flex-col">
      <OrderDetailsViewDirect
        detail={selected.detail}
        activity={selected.activity}
        onUpdate={(updater) => updateOrder(selected.detail.id, updater)}
        onPushActivity={(evt) => pushActivity(selected.detail.id, evt)}
      />
    </div>
  )
}

interface OrderDetailsViewDirectProps {
  detail: DemoOrderDetail
  activity: OrderActivityEvent[]
  onUpdate: (
    updater: (draft: DemoOrderDetail) => void | Partial<DemoOrderDetail>
  ) => void
  onPushActivity: (
    evt: Omit<OrderActivityEvent, "id" | "orderId" | "createdAt"> & {
      createdAt?: Date
    }
  ) => string
}

function OrderDetailsViewDirect({
  detail,
  activity,
  onUpdate,
  onPushActivity,
}: OrderDetailsViewDirectProps) {
  return (
    <OrderDetailsView
      key={detail.id}
      order={detail}
      initialActivity={activity}
      onUpdate={onUpdate as any}
      onPushActivity={onPushActivity}
      className="h-full w-full"
    />
  )
}

export function OrdersPage() {
  return <OrdersWorkspaceContent />
}

export default OrdersPage

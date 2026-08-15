import { useNavigate } from "react-router-dom"
import { useOrdersWorkspace } from "@/contexts/orders-workspace"
import { getDemoDrivers } from "@/lib/delivery-permissions"
import type { DemoOrderDetail } from "@/data/demo-order-details"
import { DeliveryDashboard } from "@/components/delivery/delivery-dashboard"

export function DeliveryPage() {
  const {
    orders,
    selectedOrderId,
    clearSelection,
    updateOrder,
    pushActivity,
  } = useOrdersWorkspace()
  const navigate = useNavigate()
  const { drivers, currentAsDeliveryUser } = getDemoDrivers()

  const handleViewOrder = (detail: DemoOrderDetail) => {
    navigate(`/orders`, { state: { focusOrderId: detail.id } })
  }

  const handleSyncOrderStatus = (id: string, status: DemoOrderDetail["status"]) => {
    updateOrder(id, (draft) => {
      draft.status = status
    })
  }

  return (
    <div className="flex h-full min-h-0 w-full flex-col">
      <DeliveryDashboard
        currentUser={currentAsDeliveryUser}
        orders={orders}
        drivers={drivers}
        selectedOrderId={selectedOrderId}
        onClearSelected={clearSelection}
        onViewOrder={handleViewOrder}
        onUpdateOrder={updateOrder}
        onPushActivity={pushActivity}
        onSyncOrderStatus={handleSyncOrderStatus}
      />
    </div>
  )
}

export default DeliveryPage

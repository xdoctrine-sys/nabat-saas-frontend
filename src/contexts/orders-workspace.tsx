import * as React from "react"
import {
  buildDemoOrderDetail,
  buildDemoOrderActivity,
  type DemoOrderDetail,
  type OrderActivityEvent,
} from "@/data/demo-order-details"
import { demoOrders as defaultDemoOrders } from "@/data/demo-orders"
import type { DemoOrder } from "@/data/demo-orders"
import { fetchOrderDetail } from "@/services/api/orders"
import { USE_BACKEND_API } from "@/services/api/client"

interface OrderDetailState {
  detail: DemoOrderDetail
  activity: OrderActivityEvent[]
}

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

interface OrdersWorkspaceContextValue {
  orders: Map<string, OrderDetailState>
  selectedOrderId: string | null
  selectOrder: (orderOrId: DemoOrder | string) => void
  clearSelection: () => void
  updateOrder: (
    id: string,
    updater: (draft: DemoOrderDetail) => void | Partial<DemoOrderDetail>
  ) => void
  pushActivity: (
    id: string,
    data: Omit<OrderActivityEvent, "id" | "orderId" | "createdAt"> & {
      createdAt?: Date
    }
  ) => string
}

export const OrdersWorkspaceContext =
  React.createContext<OrdersWorkspaceContextValue | null>(null)

export function useOrdersWorkspace(): OrdersWorkspaceContextValue {
  const ctx = React.useContext(OrdersWorkspaceContext)
  if (!ctx) {
    throw new Error("useOrdersWorkspace must be used within OrdersWorkspaceProvider")
  }
  return ctx
}

function buildInitialMap(): Map<string, OrderDetailState> {
  const map = new Map<string, OrderDetailState>()
  for (const base of defaultDemoOrders) {
    const detail = buildDemoOrderDetail(base)
    const activity = buildDemoOrderActivity(detail)
    map.set(base.id, { detail, activity })
  }
  return map
}

export function OrdersWorkspaceProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const initialMap = React.useMemo(buildInitialMap, [])
  const [orders, setOrders] = React.useState(initialMap)
  const [selectedOrderId, setSelectedOrderId] = React.useState<string | null>(null)
  const ordersRef = React.useRef(orders)
  const hydratedFromBackendRef = React.useRef<Set<string>>(new Set())
  React.useEffect(() => {
    ordersRef.current = orders
  }, [orders])

  React.useEffect(() => {
    if (!USE_BACKEND_API) return
    let cancelled = false
    if (!selectedOrderId) return
    if (hydratedFromBackendRef.current.has(selectedOrderId)) return
    hydratedFromBackendRef.current.add(selectedOrderId)
    ;(async () => {
      try {
        const fetched = await fetchOrderDetail(selectedOrderId)
        if (cancelled || !fetched) return
        setOrders((prev) => {
          const next = new Map(prev)
          next.set(selectedOrderId, {
            detail: fetched.detail,
            activity:
              fetched.activity.length > 0
                ? fetched.activity
                : next.get(selectedOrderId)?.activity ?? [],
          })
          return next
        })
      } catch (err) {
        if (cancelled) return
        console.warn(`[workspace] failed to hydrate order detail from backend`, err)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [selectedOrderId])

  const ensure = React.useCallback((id: string): OrderDetailState => {
    const current = ordersRef.current
    const hit = current.get(id)
    if (hit) return hit
    const base = defaultDemoOrders.find((o) => o.id === id)
    if (!base) throw new Error(`Unknown order id ${id}`)
    const detail = buildDemoOrderDetail(base)
    const activity = buildDemoOrderActivity(detail)
    const state = { detail, activity }
    setOrders((prev) => {
      if (prev.has(id)) return prev
      const next = new Map(prev)
      next.set(id, state)
      return next
    })
    return state
  }, [])

  const selectOrder = React.useCallback(
    (orderOrId: DemoOrder | string) => {
      const id = typeof orderOrId === "string" ? orderOrId : orderOrId.id
      setSelectedOrderId(id)
      ensure(id)
    },
    [ensure]
  )

  const clearSelection = React.useCallback(() => {
    setSelectedOrderId(null)
  }, [])

  const updateOrder = React.useCallback(
    (
      id: string,
      updater: (draft: DemoOrderDetail) => void | Partial<DemoOrderDetail>
    ) => {
      setOrders((prev) => {
        const current = prev.get(id)
        if (!current) return prev
        const detailClone: DemoOrderDetail = {
          ...current.detail,
          address: { ...current.detail.address },
          lines: current.detail.lines.map((l) => ({
            ...l,
            addons: l.addons.map((a) => ({ ...a })),
          })),
          orderNotes: current.detail.orderNotes.map((n) => ({
            ...n,
            attachments: n.attachments.map((a) => ({ ...a })),
            author: { ...n.author },
            targetRoles: [...n.targetRoles],
          })),
          delivery: {
            ...current.detail.delivery,
            proofPhotos: current.detail.delivery.proofPhotos.map((p) => ({ ...p })),
            notes: [...current.detail.delivery.notes],
            reschedule: current.detail.delivery.reschedule
              ? { ...current.detail.delivery.reschedule }
              : null,
          },
        }
        const patch = updater(detailClone)
        if (patch && typeof patch === "object") {
          Object.assign(detailClone, patch)
        }
        const next = new Map(prev)
        next.set(id, { ...current, detail: detailClone })
        return next
      })
    },
    []
  )

  const pushActivity = React.useCallback(
    (
      id: string,
      data: Omit<OrderActivityEvent, "id" | "orderId" | "createdAt"> & {
        createdAt?: Date
      }
    ) => {
      const eventId = `evt-${uid()}`
      const actor = data.actor ?? { name: "Sarah", type: "staff" as const }
      setOrders((prev) => {
        const current = prev.get(id)
        if (!current) return prev
        const evt: OrderActivityEvent = {
          id: eventId,
          orderId: id,
          createdAt: data.createdAt ?? new Date(),
          type: data.type,
          title: data.title,
          description: data.description,
          actor,
          metadata: data.metadata,
        }
        const next = new Map(prev)
        next.set(id, { ...current, activity: [evt, ...current.activity] })
        return next
      })
      return eventId
    },
    []
  )

  const value: OrdersWorkspaceContextValue = {
    orders,
    selectedOrderId,
    selectOrder,
    clearSelection,
    updateOrder,
    pushActivity,
  }

  return (
    <OrdersWorkspaceContext.Provider value={value}>
      {children}
    </OrdersWorkspaceContext.Provider>
  )
}

export default OrdersWorkspaceContext

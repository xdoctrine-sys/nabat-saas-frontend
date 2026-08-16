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
  loading?: boolean
  error?: string | null
}

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

interface OrdersWorkspaceContextValue {
  orders: Map<string, OrderDetailState>
  selectedOrderId: string | null
  selectOrder: (orderOrId: DemoOrder | string) => void
  selectOrderById: (id: string, forceRefresh?: boolean) => void
  ensurePlaceholder: (id: string) => void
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
  retryLoad: (orderId: string) => void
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
    map.set(base.id, { detail, activity, loading: false, error: null })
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
  const loadingNowRef = React.useRef<Set<string>>(new Set())
  React.useEffect(() => {
    ordersRef.current = orders
  }, [orders])

  const loadDetail = React.useCallback((id: string, force = false) => {
    if (!USE_BACKEND_API) return
    if (!id) return
    if (loadingNowRef.current.has(id)) return

    const currentSnapshot = ordersRef.current
    const existingNow = currentSnapshot.get(id)
    // Allow reload when current state is a loading placeholder (ensure() set loading but caller skipped load)
    const isLoadingPlaceholder = !!existingNow?.loading
    const hadBackendHydration = hydratedFromBackendRef.current.has(id)
    if (!force && hadBackendHydration && !isLoadingPlaceholder) return

    loadingNowRef.current.add(id)
    if (force) hydratedFromBackendRef.current.delete(id)

    if (typeof console !== "undefined") {
      try {
        console.info("[OrderDetail] loading", id, { force, hadBackendHydration, isLoadingPlaceholder })
      } catch {
        void 0
      }
    }

    setOrders((prev) => {
      try {
        const next = new Map(prev)
        const existing = next.get(id)
        if (existing) {
          next.set(id, { ...existing, loading: true, error: null })
        } else {
          const base = defaultDemoOrders.find((o) => o.id === id)
          const seedDetail = base ? buildDemoOrderDetail(base) : null
          const seedActivity = seedDetail ? buildDemoOrderActivity(seedDetail) : []
          if (seedDetail) {
            next.set(id, { detail: seedDetail, activity: seedActivity, loading: true, error: null })
          } else {
            const placeholder: DemoOrderDetail = {
              id,
              orderNumber: `#${id}`,
              createdAt: new Date(),
              status: "pending",
              paymentStatus: "unpaid",
              paymentMethod: "cash_on_delivery",
              source: "saas",
              customerName: "",
              customerPhone: "",
              customerEmail: "",
              address: { zone: null, street: null, buildingNumber: null, location: null },
              subtotal: 0,
              deliveryFee: 0,
              discount: 0,
              taxes: 0,
              total: 0,
              lines: [],
              tags: [],
              fulfillment: {
                status: "unassigned",
                assignedTo: null,
                etaMinutes: null,
                startedAt: null,
                completedAt: null,
                failedAt: null,
                reason: null,
              },
              delivery: {
                status: "pending",
                driver: null,
                vehicle: null,
                pickupAt: null,
                deliveredAt: null,
                proofPhotos: [],
                notes: [],
                reschedule: null,
              },
              orderNotes: [],
            }
            next.set(id, {
              detail: placeholder,
              activity: [],
              loading: true,
              error: null,
            })
          }
        }
        return next
      } catch (setterErr) {
        console.error("[OrderDetail] pre-request setState failed", id, setterErr)
        return prev
      }
    })
    ;(async () => {
      let finished = false
      let watchdogHandled = false
      const watchdog = setTimeout(() => {
        if (finished) return
        watchdogHandled = true
        if (typeof console !== "undefined") {
          try {
            console.error("[OrderDetail] timeout", id)
          } catch {
            void 0
          }
        }
        try {
          setOrders((prev) => {
            try {
              const next = new Map(prev)
              const cur = next.get(id)
              if (!cur) return prev
              next.set(id, {
                ...cur,
                loading: false,
                error:
                  cur.error ??
                  "Unable to load order details. Please try again.",
              })
              return next
            } catch (innerErr) {
              console.error("[OrderDetail] watchdog setState failed", innerErr)
              return prev
            }
          })
        } catch (_outer) {
          void _outer
        } finally {
          loadingNowRef.current.delete(id)
        }
      }, 10000)
      try {
        const fetched = await fetchOrderDetail(id)
        finished = true
        clearTimeout(watchdog)
        if (typeof console !== "undefined" && !watchdogHandled) {
          try {
            console.info("[OrderDetail] success", id, fetched === null ? "404" : "ok")
          } catch {
            void 0
          }
        }
        if (watchdogHandled) {
          return
        }
        setOrders((prev) => {
          try {
            const next = new Map(prev)
            const cur = next.get(id)
            if (fetched === null) {
              if (cur) {
                next.set(id, {
                  ...cur,
                  loading: false,
                  error: `Order ${id} not found.`,
                })
              }
              return next
            }
            const base = cur ?? {
              detail: fetched.detail,
              activity: fetched.activity,
            }
            next.set(id, {
              detail: fetched.detail,
              activity:
                fetched.activity && fetched.activity.length > 0
                  ? fetched.activity
                  : base.activity,
              loading: false,
              error: null,
            })
            hydratedFromBackendRef.current.add(id)
            return next
          } catch (setterErr) {
            console.error("[OrderDetail] success setState failed", id, setterErr)
            const nextFallback = new Map(prev)
            const curFallback = nextFallback.get(id)
            if (curFallback) {
              nextFallback.set(id, {
                ...curFallback,
                loading: false,
                error:
                  "Unable to load order details. Please try again.",
              })
            }
            return nextFallback
          }
        })
      } catch (err) {
        finished = true
        clearTimeout(watchdog)
        if (typeof console !== "undefined" && !watchdogHandled) {
          try {
            console.error("[OrderDetail] failed", id, err)
          } catch {
            void 0
          }
        }
        if (watchdogHandled) {
          return
        }
        const msg = err instanceof Error ? err.message : String(err)
        try {
          setOrders((prev) => {
            try {
              const next = new Map(prev)
              const cur = next.get(id)
              if (!cur) {
                const placeholder: DemoOrderDetail = {
                  id,
                  orderNumber: `#${id}`,
                  createdAt: new Date(),
                  status: "pending",
                  paymentStatus: "unpaid",
                  paymentMethod: "cash_on_delivery",
                  source: "saas",
                  customerName: "",
                  customerPhone: "",
                  customerEmail: "",
                  address: { zone: null, street: null, buildingNumber: null, location: null },
                  subtotal: 0,
                  deliveryFee: 0,
                  discount: 0,
                  taxes: 0,
                  total: 0,
                  lines: [],
                  tags: [],
                  fulfillment: {
                    status: "unassigned",
                    assignedTo: null,
                    etaMinutes: null,
                    startedAt: null,
                    completedAt: null,
                    failedAt: null,
                    reason: null,
                  },
                  delivery: {
                    status: "pending",
                    driver: null,
                    vehicle: null,
                    pickupAt: null,
                    deliveredAt: null,
                    proofPhotos: [],
                    notes: [],
                    reschedule: null,
                  },
                  orderNotes: [],
                }
                next.set(id, {
                  detail: placeholder,
                  activity: [],
                  loading: false,
                  error: msg || "Unable to load order details. Please try again.",
                })
              } else {
                next.set(id, {
                  ...cur,
                  loading: false,
                  error:
                    cur.error && !force
                      ? cur.error
                      : msg || "Unable to load order details. Please try again.",
                })
              }
              return next
            } catch (setterErr) {
              console.error("[OrderDetail] error setState failed", id, setterErr)
              return prev
            }
          })
        } catch (_outerCatch) {
          void _outerCatch
        }
      } finally {
        loadingNowRef.current.delete(id)
      }
    })()
  }, [])

  React.useEffect(() => {
    if (!USE_BACKEND_API) return
    if (!selectedOrderId) return
    try {
      console.info("[WorkspaceLoadDetail.Effect]", selectedOrderId)
    } catch {
      void 0
    }
    loadDetail(selectedOrderId, false)
  }, [selectedOrderId, loadDetail])

  const ensure = React.useCallback((id: string): OrderDetailState => {
    const current = ordersRef.current
    const hit = current.get(id)
    if (hit) return hit
    const base = defaultDemoOrders.find((o) => o.id === id)
    if (base) {
      const detail = buildDemoOrderDetail(base)
      const activity = buildDemoOrderActivity(detail)
      const state: OrderDetailState = { detail, activity, loading: false, error: null }
      setOrders((prev) => {
        if (prev.has(id)) return prev
        const next = new Map(prev)
        next.set(id, state)
        return next
      })
      return state
    }
    const placeholderDetail: DemoOrderDetail = {
      id,
      orderNumber: `#${id}`,
      createdAt: new Date(),
      status: "pending",
      paymentStatus: "unpaid",
      paymentMethod: "cash_on_delivery",
      source: "saas",
      customerName: "",
      customerPhone: "",
      customerEmail: "",
      address: { zone: null, street: null, buildingNumber: null, location: null },
      subtotal: 0,
      deliveryFee: 0,
      discount: 0,
      taxes: 0,
      total: 0,
      lines: [],
      tags: [],
      fulfillment: {
        status: "unassigned",
        assignedTo: null,
        etaMinutes: null,
        startedAt: null,
        completedAt: null,
        failedAt: null,
        reason: null,
      },
      delivery: {
        status: "pending",
        driver: null,
        vehicle: null,
        pickupAt: null,
        deliveredAt: null,
        proofPhotos: [],
        notes: [],
        reschedule: null,
      },
      orderNotes: [],
    }
    const placeholderState: OrderDetailState = {
      detail: placeholderDetail,
      activity: [],
      loading: true,
      error: null,
    }
    setOrders((prev) => {
      if (prev.has(id)) return prev
      const next = new Map(prev)
      next.set(id, placeholderState)
      return next
    })
    return placeholderState
  }, [])

  const ensurePlaceholder = React.useCallback((id: string) => {
    ensure(id)
  }, [ensure])

  const selectOrder = React.useCallback(
    (orderOrId: DemoOrder | string) => {
      const id = typeof orderOrId === "string" ? orderOrId : orderOrId.id
      try {
        console.info("[WorkspaceSelect]", id)
      } catch {
        void 0
      }
      setSelectedOrderId((prev) => {
        if (prev === id) return prev
        return id
      })
      ensure(id)
    },
    [ensure]
  )

  const selectOrderById = React.useCallback(
    (id: string, forceRefresh = false) => {
      try {
        console.info("[WorkspaceSelectById]", id, { forceRefresh })
      } catch {
        void 0
      }
      let actuallyChanged = false
      setSelectedOrderId((prev) => {
        if (prev === id) return prev
        actuallyChanged = true
        return id
      })
      ensure(id)
      if (forceRefresh) {
        try {
          console.info("[WorkspaceLoadDetail]", id, { forceRefresh: true, actuallyChanged })
        } catch {
          void 0
        }
        loadDetail(id, true)
      }
    },
    [ensure, loadDetail]
  )

  const clearSelection = React.useCallback(() => {
    setSelectedOrderId(null)
  }, [])

  const retryLoad = React.useCallback((orderId: string) => {
    loadDetail(orderId, true)
  }, [loadDetail])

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
    selectOrderById,
    ensurePlaceholder,
    clearSelection,
    updateOrder,
    pushActivity,
    retryLoad,
  }

  return (
    <OrdersWorkspaceContext.Provider value={value}>
      {children}
    </OrdersWorkspaceContext.Provider>
  )
}

export default OrdersWorkspaceContext

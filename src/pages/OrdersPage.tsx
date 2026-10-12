import { OrderDetailsView } from "@/components/orders/details/order-details-view"
import { RecentOrders } from "@/components/orders/recent-orders"
import { HomePage } from "@/pages/HomePage"
import { useOrdersWorkspace } from "@/contexts/orders-workspace"
import { useIsMobile } from "@/hooks/use-mobile"
import { cn } from "@/lib/utils"
import type { DemoOrderDetail } from "@/data/demo-order-details"
import type { OrderActivityEvent } from "@/data/demo-order-details"
import * as React from "react"
import { Skeleton } from "@/components/ui/skeleton"
import { AlertTriangle, Loader2, RefreshCcw, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useParams, Link } from "react-router-dom"

function OrdersWorkspaceContent() {
  const workspace = useOrdersWorkspace()
  const { orderId } = useParams<{ orderId?: string }>()
  const isMobile = useIsMobile()
  const {
    orders,
    selectedOrderId,
    selectOrderById,
    updateOrder,
    pushActivity,
    retryLoad,
    clearSelection,
  } = workspace

  React.useEffect(() => {
    try {
      console.info("[OrdersRouteEffect]", { orderIdFromUrl: orderId, selectedOrderId })
    } catch {
      void 0
    }
    if (!orderId) return
    if (selectedOrderId === orderId) return
    selectOrderById(orderId, false)
  }, [orderId, selectedOrderId, selectOrderById])

  React.useEffect(() => {
    if (!isMobile) return
    if (orderId) return
    if (!selectedOrderId) return
    clearSelection()
  }, [isMobile, orderId, selectedOrderId, clearSelection])

  const effectiveSelectedId = isMobile ? (orderId ?? null) : (selectedOrderId ?? orderId ?? null)
  const selected = effectiveSelectedId ? orders.get(effectiveSelectedId) ?? null : null
  const hasDetail = !!effectiveSelectedId

  const shouldShowNotFound = React.useMemo(() => {
    if (!effectiveSelectedId) return false
    if (!selected) return false
    if (!selected.loading && !selected.detail.customerName && !selected.detail.lines.length && selected.detail.total === 0) {
      const hasError = !!selected.error
      if (!hasError) return false
    }
    if (selected.error) {
      const msg = (selected.error ?? "").toLowerCase()
      return msg.includes("not found") || msg.includes("404") || msg.includes("does not exist")
    }
    return false
  }, [effectiveSelectedId, selected])

  const detailContent = React.useMemo(() => {
    if (!hasDetail) return null
    if (shouldShowNotFound) {
      return <OrderNotFoundPanel orderId={effectiveSelectedId} onBack={clearSelection} />
    }
    if (!selected) {
      return (
        <div className="h-full min-h-0 w-full">
          <HomePage compact />
        </div>
      )
    }
    const isLoading = !!selected.loading
    const errorMsg = selected.error ?? null
    return (
      <div className="relative flex h-full min-h-0 w-full flex-col">
        {isLoading && (
          <div className="pointer-events-none absolute inset-0 z-20 bg-background/40 backdrop-blur-[1px] flex items-start justify-center pt-6">
            <div className="flex items-center gap-2 rounded-full border bg-background/90 px-3 py-1.5 text-xs text-muted-foreground shadow-sm">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Loading order details…</span>
            </div>
          </div>
        )}
        {errorMsg && !isLoading ? (
          <OrderDetailErrorPanel
            message={errorMsg}
            onRetry={() => retryLoad(selected.detail.id)}
          />
        ) : (
          <OrderDetailsViewDirect
            loading={isLoading}
            detail={selected.detail}
            activity={selected.activity}
            onUpdate={(updater) => updateOrder(selected.detail.id, updater)}
            onPushActivity={(evt) => pushActivity(selected.detail.id, evt)}
          />
        )}
      </div>
    )
  }, [hasDetail, shouldShowNotFound, selected, effectiveSelectedId, clearSelection, retryLoad, updateOrder, pushActivity])

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col">
      {/* Mobile list: kept mounted so search/filters survive list -> detail -> back; hidden when a detail is open */}
      <div className={cn("flex-1 min-h-0 w-full", isMobile && !hasDetail ? "flex" : "hidden")}>
        <RecentOrders />
      </div>
      {/* Detail / desktop workspace */}
      <div className={cn("min-h-0 flex-1", (!isMobile || hasDetail) ? "flex flex-col" : "hidden")}>
        {hasDetail ? (
          detailContent
        ) : (
          <div className="hidden md:flex h-full min-h-0 w-full flex-col">
            <HomePage compact />
          </div>
        )}
      </div>
    </div>
  )
}

function OrderNotFoundPanel({
  orderId,
  onBack,
}: {
  orderId: string
  onBack: () => void
}) {
  return (
    <div className="flex h-full min-h-0 w-full items-center justify-center p-6">
      <div className="w-full max-w-lg rounded-xl border bg-card p-8 text-card-foreground shadow-sm">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Search className="h-5 w-5" />
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="text-base font-semibold">Order not found</div>
            <div className="text-xs text-muted-foreground break-words">
              We couldn&apos;t find order <span className="font-mono">{orderId}</span>. It may
              have been deleted, or the link is incorrect.
            </div>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
          <Button type="button" size="sm" variant="outline" onClick={onBack}>
            Back to orders
          </Button>
          <Button type="button" size="sm" asChild>
            <Link to="/orders">Open all orders</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}

function OrderDetailErrorPanel({
  message,
  onRetry,
}: {
  message: string
  onRetry: () => void
}) {
  return (
    <div className="flex h-full min-h-0 w-full items-center justify-center p-6">
      <div className="w-full max-w-md rounded-xl border bg-card p-6 text-card-foreground shadow-sm">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="text-sm font-semibold">Unable to load order details. Please try again.</div>
            <div className="text-xs text-muted-foreground break-words line-clamp-4">{message}</div>
          </div>
        </div>
        <div className="mt-5 flex justify-end">
          <Button type="button" size="sm" onClick={onRetry}>
            <RefreshCcw className="mr-1.5 h-3.5 w-3.5" />
            Retry
          </Button>
        </div>
      </div>
    </div>
  )
}

interface OrderDetailsViewDirectProps {
  loading?: boolean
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
  loading,
  detail,
  activity,
  onUpdate,
  onPushActivity,
}: OrderDetailsViewDirectProps) {
  if (loading) {
    return <OrderDetailSkeleton />
  }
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

function OrderDetailSkeleton() {
  const cardSkeleton = (n: number) =>
    Array.from({ length: n }).map((_, i) => (
      <div key={i} className="flex flex-col gap-2 py-3">
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-3.5 w-3/4" />
        <Skeleton className="h-3.5 w-1/2" />
        <Skeleton className="h-3.5 w-2/3" />
      </div>
    ))
  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-background">
      <div className="border-b border-border px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex flex-col gap-2 flex-1">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-3.5 w-56" />
          </div>
          <Skeleton className="h-7 w-24 rounded-full" />
          <div className="flex gap-2">
            <Skeleton className="h-8 w-20 rounded-md" />
            <Skeleton className="h-8 w-20 rounded-md" />
          </div>
        </div>
      </div>
      <div className="grid min-h-0 flex-1 overflow-hidden lg:grid-cols-[minmax(0,1.6fr)_minmax(340px,1fr)]">
        <div className="min-h-0 flex flex-col overflow-hidden lg:border-r border-sidebar-border border-b lg:border-b-0 bg-sidebar text-sidebar-foreground">
          <div className="flex-1 min-h-0 overflow-auto px-4 py-3">
            <section className="border-b">{cardSkeleton(1)}</section>
            <section className="border-b">{cardSkeleton(1)}</section>
            <section className="border-b">
              <div className="flex flex-col gap-2 py-3">
                <Skeleton className="h-4 w-1/4" />
                <Skeleton className="h-9 w-full rounded-md" />
                <Skeleton className="h-3.5 w-1/2" />
              </div>
            </section>
            <section className="border-b">{cardSkeleton(1)}</section>
            <section className="border-b">
              <div className="flex flex-col gap-2 py-3">
                <Skeleton className="h-4 w-1/3" />
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-3 py-1.5">
                    <Skeleton className="h-10 w-10 rounded-lg" />
                    <div className="flex flex-1 flex-col gap-1">
                      <Skeleton className="h-3.5 w-3/4" />
                      <Skeleton className="h-3 w-1/2" />
                    </div>
                    <Skeleton className="h-4 w-16" />
                  </div>
                ))}
              </div>
            </section>
            <section className="border-b">{cardSkeleton(1)}</section>
          </div>
        </div>
        <div className="hidden min-h-0 lg:flex lg:flex-col">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-7 w-28 rounded-md" />
          </div>
          <div className="flex-1 overflow-auto px-4 py-3">
            <div className="flex flex-col gap-2">
              <Skeleton className="h-3.5 w-2/3" />
              <Skeleton className="h-3.5 w-1/2" />
              <Skeleton className="h-3.5 w-5/6" />
              <Skeleton className="h-3.5 w-3/5" />
              <Skeleton className="h-3.5 w-2/3" />
              <Skeleton className="h-3.5 w-1/2" />
              <Skeleton className="h-3.5 w-4/6" />
              <div className="text-xs text-muted-foreground pt-2">Loading activity…</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function OrdersPage() {
  return <OrdersWorkspaceContent />
}

export default OrdersPage

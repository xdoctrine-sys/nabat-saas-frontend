import * as React from "react"
import {
  Package,
  Hand,
  Search,
  ChevronDown,
  ChevronRight,
  Truck,
  Navigation,
  CheckCircle2,
  AlertTriangle,
  Clock,
  CircleDot,
} from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"
import { OrdersWorkspaceContext } from "@/contexts/orders-workspace"
import {
  DELIVERY_STATUS_LABELS,
  DELIVERY_STATUS_OPTIONS,
  canTakeDelivery,
  formatWaitingTime,
  getDemoDrivers,
  isDriverRole,
  deliveryStatusBadgeVariant,
  type Delivery,
  type DeliveryCurrentUser,
  type DeliveryStatus,
  type Driver,
} from "@/lib/delivery-permissions"
import type { DemoOrderDetail, DemoOrder } from "@/data/demo-orders"

interface SidebarDeliveryEntry {
  order: DemoOrder
  detail: DemoOrderDetail
  delivery: Delivery
}

function matchesSearch(entry: SidebarDeliveryEntry, q: string): boolean {
  const needle = q.trim().toLowerCase()
  if (!needle) return true
  const { order, delivery } = entry
  return (
    order.orderNumber.toLowerCase().includes(needle) ||
    order.customerName.toLowerCase().includes(needle) ||
    order.customerPhone.replace(/\s+/g, "").includes(needle) ||
    delivery.zone.toLowerCase().includes(needle) ||
    delivery.street.toLowerCase().includes(needle) ||
    delivery.buildingNumber.toLowerCase().includes(needle)
  )
}

function matchesStatus(
  entry: SidebarDeliveryEntry,
  status: "all" | DeliveryStatus
): boolean {
  if (status === "all") return true
  return entry.delivery.status === status
}

function matchesZone(entry: SidebarDeliveryEntry, zone: string): boolean {
  if (zone === "all") return true
  return entry.delivery.zone === zone
}

function matchesDriver(
  entry: SidebarDeliveryEntry,
  driverId: string,
  currentUser: DeliveryCurrentUser | null
): boolean {
  if (driverId === "all") {
    if (currentUser && isDriverRole(currentUser.role) && currentUser.driverId) {
      const d = entry.delivery
      if (d.driverId && d.driverId !== currentUser.driverId) return false
    }
    return true
  }
  return entry.delivery.driverId === driverId
}

function isMine(entry: SidebarDeliveryEntry, user: DeliveryCurrentUser | null): boolean {
  if (!user?.driverId) return false
  return entry.delivery.driverId === user.driverId
}

function isActiveStatus(status: DeliveryStatus): boolean {
  return (
    status === "assigned" ||
    status === "picked_up" ||
    status === "in_transit" ||
    status === "arrived" ||
    status === "rescheduled"
  )
}

function zoneStatusCounts(list: SidebarDeliveryEntry[]): {
  ready: number
  assigned: number
  inTransit: number
  deliveredToday: number
  failed: number
} {
  const todayStr = new Date().toDateString()
  let ready = 0
  let assigned = 0
  let inTransit = 0
  let deliveredToday = 0
  let failed = 0
  for (const e of list) {
    const s = e.delivery.status
    if (s === "unassigned") ready++
    else if (s === "assigned" || s === "picked_up") assigned++
    else if (s === "in_transit" || s === "arrived") inTransit++
    else if (s === "delivered") {
      if (
        e.delivery.deliveredAt &&
        new Date(e.delivery.deliveredAt).toDateString() === todayStr
      ) {
        deliveredToday++
      }
    } else if (s === "failed" || s === "cancelled") failed++
  }
  return { ready, assigned, inTransit, deliveredToday, failed }
}

export function DeliveriesSidebar() {
  const workspace = React.useContext(OrdersWorkspaceContext)
  const { drivers, currentAsDeliveryUser } = React.useMemo(() => getDemoDrivers(), [])
  const currentUser: DeliveryCurrentUser | null = currentAsDeliveryUser

  const allEntries = React.useMemo<SidebarDeliveryEntry[]>(() => {
    const list: SidebarDeliveryEntry[] = []
    const orders = workspace?.orders
    if (!orders) return list
    for (const item of orders.values()) {
      const detail = item.detail as unknown as DemoOrderDetail & {
        orderNumber?: string
        customerName?: string
        customerPhone?: string
        createdAt?: Date
      }
      if (!detail?.delivery) continue
      const order: DemoOrder = {
        id: detail.id,
        orderNumber: (detail as any).orderNumber,
        customerName: (detail as any).customerName,
        customerPhone: (detail as any).customerPhone,
        total: detail.total,
        status: detail.status,
        itemsCount: detail.itemsCount,
        createdAt: (detail as any).createdAt ?? detail.delivery.createdAt,
      }
      list.push({ order, detail: detail as any, delivery: detail.delivery })
    }
    return list
  }, [workspace?.orders])

  const [query, setQuery] = React.useState("")
  const [status, setStatus] = React.useState<"all" | DeliveryStatus>("all")
  const [zone, setZone] = React.useState<string>("all")
  const [driverId, setDriverId] = React.useState<string>("all")
  const [takeBusy, setTakeBusy] = React.useState<string | null>(null)
  const [collapsed, setCollapsed] = React.useState<Record<string, boolean>>({})

  const zones = React.useMemo(() => {
    const set = new Set<string>()
    for (const e of allEntries) if (e.delivery.zone) set.add(e.delivery.zone)
    return Array.from(set).sort()
  }, [allEntries])

  const driverOptions = React.useMemo<Driver[]>(() => {
    if (currentUser && isDriverRole(currentUser.role)) return []
    return drivers
  }, [drivers, currentUser])

  const visibleEntries = React.useMemo(() => {
    return allEntries
      .filter((e) => matchesSearch(e, query))
      .filter((e) => matchesStatus(e, status))
      .filter((e) => matchesZone(e, zone))
      .filter((e) => matchesDriver(e, driverId, currentUser))
  }, [allEntries, query, status, zone, driverId, currentUser])

  const { activeDeliveries, zoneGroups } = React.useMemo(() => {
    const mine: SidebarDeliveryEntry[] = []
    const map = new Map<string, SidebarDeliveryEntry[]>()
    for (const e of visibleEntries) {
      if (isMine(e, currentUser) && isActiveStatus(e.delivery.status)) {
        mine.push(e)
      } else {
        const z = e.delivery.zone ?? "Unzoned"
        const arr = map.get(z) ?? []
        arr.push(e)
        map.set(z, arr)
      }
    }
    mine.sort((a, b) => {
      const sa = a.delivery.status
      const sb = b.delivery.status
      const rank = (s: DeliveryStatus) =>
        s === "arrived" ? 0 : s === "in_transit" ? 1 : s === "assigned" ? 2 : s === "picked_up" ? 3 : 4
      if (rank(sa) !== rank(sb)) return rank(sa) - rank(sb)
      const ta = a.delivery.assignedAt ?? a.delivery.readyAt ?? a.delivery.createdAt
      const tb = b.delivery.assignedAt ?? b.delivery.readyAt ?? b.delivery.createdAt
      return ta.getTime() - tb.getTime()
    })
    const groups = Array.from(map.entries())
      .map(([zoneName, entries]) => {
        const sortedEntries = [...entries].sort((a, b) => {
          const ta = a.delivery.readyAt ?? a.delivery.createdAt
          const tb = b.delivery.readyAt ?? b.delivery.createdAt
          return ta.getTime() - tb.getTime()
        })
        return [zoneName, sortedEntries] as const
      })
      .sort((a, b) => {
        if (b[1].length !== a[1].length) return b[1].length - a[1].length
        return a[0].localeCompare(b[0])
      })
    return { activeDeliveries: mine, zoneGroups: groups }
  }, [visibleEntries, currentUser])

  const selectedId = workspace?.selectedOrderId ?? null

  const handleSelect = (entry: SidebarDeliveryEntry) => {
    workspace?.selectOrder({ id: entry.order.id, ...(entry.order as any) })
  }

  const handleTake = async (entry: SidebarDeliveryEntry, options?: { autoSelect?: boolean }) => {
    if (!currentUser || !canTakeDelivery(entry.delivery, currentUser)) return
    if (!workspace) return
    const id = entry.delivery.id
    setTakeBusy(id)
    try {
      const now = new Date()
      const driverIdSave = currentUser.driverId ?? null
      workspace.updateOrder(entry.order.id, (draft) => {
        const del = (draft as any).delivery as Delivery
        if (!del) return
        del.status = "assigned"
        del.driverId = driverIdSave
        del.assignedAt = now
        del.updatedAt = now
      })
      workspace.pushActivity(entry.order.id, {
        type: "delivery_taken",
        title: "Delivery taken",
        description: `Driver:\n${currentUser.name}`,
        actor: {
          name: currentUser.name,
          type: "staff",
          role: currentUser.role,
          id: currentUser.id,
        },
        metadata: { driverId: driverIdSave },
        createdAt: now,
      })
      if (options?.autoSelect) {
        handleSelect(entry)
      }
    } finally {
      setTimeout(() => setTakeBusy((x) => (x === id ? null : x)), 150)
    }
  }

  const toggleZone = (zoneName: string) => {
    setCollapsed((prev) => ({ ...prev, [zoneName]: !prev[zoneName] }))
  }

  return (
    <div className="flex h-full w-full flex-col">
      <div className="flex flex-col gap-3.5 border-b p-4">
        <div className="flex w-full items-center justify-between">
          <div className="text-base font-medium text-foreground">
            Deliveries
          </div>
          <div className="text-xs font-medium text-muted-foreground">
            {visibleEntries.length}
          </div>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search deliveries..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search deliveries"
            className="h-9 pl-8 text-sm"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Select
            value={status}
            onValueChange={(v) => setStatus(v as "all" | DeliveryStatus)}
          >
            <SelectTrigger className="h-9 px-3 text-xs">
              <SelectValue placeholder="All Status" />
            </SelectTrigger>
            <SelectContent
              position="popper"
              className="z-[100] bg-white text-neutral-900 dark:bg-neutral-900 dark:text-neutral-100"
            >
              <SelectItem value="all" className="text-xs">All Status</SelectItem>
              {DELIVERY_STATUS_OPTIONS.map((s) => (
                <SelectItem key={s.value} value={s.value} className="text-xs">
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={zone} onValueChange={(v) => setZone(v)}>
            <SelectTrigger className="h-9 px-3 text-xs">
              <SelectValue placeholder="All Zones" />
            </SelectTrigger>
            <SelectContent
              position="popper"
              className="z-[100] bg-white text-neutral-900 dark:bg-neutral-900 dark:text-neutral-100"
            >
              <SelectItem value="all" className="text-xs">All Zones</SelectItem>
              {zones.map((z) => (
                <SelectItem key={z} value={z} className="text-xs">
                  {z}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {driverOptions.length > 0 ? (
            <div className="col-span-2">
              <Select value={driverId} onValueChange={(v) => setDriverId(v)}>
                <SelectTrigger className="h-9 px-3 text-xs">
                  <SelectValue placeholder="All Drivers" />
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  className="z-[100] bg-white text-neutral-900 dark:bg-neutral-900 dark:text-neutral-100"
                >
                  <SelectItem value="all" className="text-xs">All Drivers</SelectItem>
                  {driverOptions.map((d) => (
                    <SelectItem key={d.id} value={d.id} className="text-xs">
                      {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
        </div>
      </div>

      <ScrollArea className="flex-1 min-h-0">
        {visibleEntries.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-4 py-10 text-center text-xs text-muted-foreground">
            <Package className="size-5 opacity-60" />
            <span>No deliveries match the filters.</span>
            <span>Try adjusting the search or filters.</span>
          </div>
        ) : (
          <div className="flex flex-col">
            {activeDeliveries.length > 0 ? (
              <div className="flex flex-col border-b">
                <div className="flex items-center justify-between px-4 py-2 bg-sky-50/60 dark:bg-sky-500/5 border-b">
                  <div className="flex items-center gap-1.5">
                    <CircleDot className="size-3.5 text-sky-600 dark:text-sky-300" />
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-sky-800 dark:text-sky-200">
                      My Active Deliveries
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-sky-700 dark:text-sky-300">
                    {activeDeliveries.length}
                  </span>
                </div>
                <div className="flex flex-col divide-y divide-border/60">
                  {activeDeliveries.map((entry) => (
                    <DeliverySidebarRow
                      key={entry.order.id}
                      entry={entry}
                      currentUser={currentUser}
                      selected={selectedId === entry.order.id}
                      active
                      onSelect={() => handleSelect(entry)}
                      onTake={(autoSelect) =>
                        handleTake(entry, { autoSelect })
                      }
                      takeBusy={takeBusy === entry.delivery.id}
                    />
                  ))}
                </div>
              </div>
            ) : null}

            {zoneGroups.length > 0 ? (
              <div className="flex flex-col">
                <div className="flex items-center justify-between px-4 py-2 bg-sidebar/60 border-b border-t">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Available by Zone
                  </span>
                  <span className="text-[11px] font-medium text-muted-foreground">
                    {zoneGroups.reduce((acc, z) => acc + z[1].length, 0)}
                  </span>
                </div>
                <div className="flex flex-col">
                  {zoneGroups.map(([zoneName, list]) => {
                    const isCollapsed = collapsed[zoneName] === true
                    const counts = zoneStatusCounts(list)
                    return (
                      <div key={zoneName} className="flex flex-col border-b last:border-b-0">
                        <button
                          type="button"
                          onClick={() => toggleZone(zoneName)}
                          className="group flex w-full items-center justify-between gap-2 px-4 py-2 text-left hover:bg-sidebar-accent/60"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="flex size-5 items-center justify-center text-muted-foreground group-hover:text-foreground">
                              {isCollapsed ? (
                                <ChevronRight className="size-3.5" />
                              ) : (
                                <ChevronDown className="size-3.5" />
                              )}
                            </span>
                            <span className="truncate text-[12px] font-semibold text-sidebar-foreground">
                              {zoneName}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <ZoneStatusBadges counts={counts} />
                            <span className="min-w-[22px] text-right text-[11px] font-medium text-muted-foreground">
                              {list.length}
                            </span>
                          </div>
                        </button>
                        {!isCollapsed ? (
                          <div className="flex flex-col divide-y divide-border/50 border-t border-t-border/40">
                            {list.map((entry) => (
                              <DeliverySidebarRow
                                key={entry.order.id}
                                entry={entry}
                                currentUser={currentUser}
                                selected={selectedId === entry.order.id}
                                onSelect={() => handleSelect(entry)}
                                onTake={(autoSelect) =>
                                  handleTake(entry, { autoSelect })
                                }
                                takeBusy={takeBusy === entry.delivery.id}
                              />
                            ))}
                          </div>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </ScrollArea>
    </div>
  )
}

function ZoneStatusBadges({
  counts,
}: {
  counts: ReturnType<typeof zoneStatusCounts>
}) {
  return (
    <div className="flex items-center gap-0.5 flex-wrap justify-end">
      {counts.ready > 0 ? (
        <span
          title={`${counts.ready} ready`}
          className="inline-flex items-center rounded-sm bg-sky-100/80 px-1 text-[9.5px] font-medium text-sky-700 dark:bg-sky-500/15 dark:text-sky-200"
        >
          {counts.ready}
          <Clock className="ml-0.5 size-2.5" />
        </span>
      ) : null}
      {counts.assigned > 0 ? (
        <span
          title={`${counts.assigned} assigned`}
          className="inline-flex items-center rounded-sm bg-indigo-100/80 px-1 text-[9.5px] font-medium text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200"
        >
          {counts.assigned}
          <Truck className="ml-0.5 size-2.5" />
        </span>
      ) : null}
      {counts.inTransit > 0 ? (
        <span
          title={`${counts.inTransit} in transit`}
          className="inline-flex items-center rounded-sm bg-amber-100/80 px-1 text-[9.5px] font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-200"
        >
          {counts.inTransit}
          <Navigation className="ml-0.5 size-2.5" />
        </span>
      ) : null}
      {counts.deliveredToday > 0 ? (
        <span
          title={`${counts.deliveredToday} delivered today`}
          className="inline-flex items-center rounded-sm bg-emerald-100/80 px-1 text-[9.5px] font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-200"
        >
          {counts.deliveredToday}
          <CheckCircle2 className="ml-0.5 size-2.5" />
        </span>
      ) : null}
      {counts.failed > 0 ? (
        <span
          title={`${counts.failed} failed`}
          className="inline-flex items-center rounded-sm bg-rose-100/80 px-1 text-[9.5px] font-medium text-rose-700 dark:bg-rose-500/15 dark:text-rose-200"
        >
          {counts.failed}
          <AlertTriangle className="ml-0.5 size-2.5" />
        </span>
      ) : null}
    </div>
  )
}

function DeliverySidebarRow({
  entry,
  currentUser,
  selected,
  active = false,
  onSelect,
  onTake,
  takeBusy,
}: {
  entry: SidebarDeliveryEntry
  currentUser: DeliveryCurrentUser | null
  selected: boolean
  active?: boolean
  onSelect: () => void
  onTake: (autoSelect?: boolean) => void
  takeBusy: boolean
}) {
  const { order, delivery } = entry
  const statusLabel = DELIVERY_STATUS_LABELS[delivery.status] ?? delivery.status
  const badgeVariant = deliveryStatusBadgeVariant(delivery.status)
  const driverName = delivery.driverId
    ? delivery.driverId.replace("driver-", "")
    : null
  const waitingLabel = formatWaitingTime(delivery.readyAt ?? delivery.createdAt)
  const canTake = canTakeDelivery(delivery, currentUser)
  const driverDisplay =
    driverName && active
      ? driverName.charAt(0).toUpperCase() + driverName.slice(1)
      : driverName
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "relative flex w-full flex-col items-start gap-1.5 p-3.5 text-left text-sm leading-tight transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
        selected && "bg-sidebar-accent text-sidebar-accent-foreground",
        active && selected
          ? "ring-1 ring-inset ring-sky-300/70 dark:ring-sky-500/40"
          : null
      )}
    >
      {active ? (
        <span className="pointer-events-none absolute left-0 top-0 h-full w-[3px] bg-sky-500 dark:bg-sky-400" />
      ) : null}
      <div className="flex w-full items-center gap-2">
        <span className="truncate font-medium text-foreground">
          {order.customerName}
        </span>
        <span className="ml-auto shrink-0 text-[10.5px] text-muted-foreground">
          {waitingLabel}
        </span>
      </div>
      <div className="flex w-full items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[12.5px] font-semibold text-sidebar-foreground">
            {order.orderNumber}
          </div>
          <div className="mt-0.5 flex w-full flex-col gap-0.5">
            <span className="truncate text-[11px] text-muted-foreground">
              {delivery.zone}
              {delivery.buildingNumber
                ? ` · Bld ${delivery.buildingNumber}`
                : delivery.street
                  ? ` · ${delivery.street}`
                  : ""}
            </span>
            <span className="truncate text-[10.5px] text-muted-foreground/90">
              {driverDisplay
                ? `Driver: ${driverDisplay}`
                : delivery.status === "unassigned"
                  ? "Unassigned"
                  : statusLabel}
            </span>
          </div>
        </div>
        <div className="ml-auto shrink-0 flex flex-col items-end gap-1.5">
          <Badge
            variant={badgeVariant === "success" ? "default" : badgeVariant}
            className={cn(
              "text-[10px] font-medium",
              badgeVariant === "success" &&
                "bg-emerald-100 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-900/40 dark:text-emerald-200 dark:hover:bg-emerald-900/40",
              badgeVariant === "destructive" &&
                "bg-destructive/10 text-destructive hover:bg-destructive/10"
            )}
          >
            {statusLabel}
          </Badge>
          {canTake ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-6 px-1.5 text-[10px]"
              onClick={(e) => {
                e.stopPropagation()
                onTake(true)
              }}
              disabled={takeBusy}
            >
              <Hand className="mr-1 size-2.5" aria-hidden />
              Take
            </Button>
          ) : null}
        </div>
      </div>
    </button>
  )
}

export { DeliveriesSidebar as default }

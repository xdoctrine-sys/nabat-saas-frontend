import * as React from "react"
import { Search, RefreshCw, Calendar as CalendarIcon, MapPin, Loader2, AlertTriangle, Plus, CheckCircle2, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Card, CardContent } from "@/components/ui/card"
import { useToast } from "@/components/ui/toast"
import { cn } from "@/lib/utils"
import {
  fetchOrderItems,
  patchOrderItemStatus,
  bulkPatchOrderItemsStatus,
  PREPARATION_STATUS_LABELS,
  type PreparationOrderItem,
  type PreparationStatus,
} from "@/services/api/order-items"
import { useIsMobile } from "@/hooks/use-mobile"

type ColumnKey = "pending" | "preparing" | "ready"

const COLUMN_DEFS: Array<{
  key: ColumnKey
  title: string
  statuses: PreparationStatus[]
  emptyTitle: string
  accent: "orange" | "blue" | "emerald"
  badgeVariant: "secondary" | "default" | "outline"
  actionLabel: string
  actionToStatus: PreparationStatus | null
}> = [
  {
    key: "pending",
    title: "To Prepare",
    statuses: ["pending"],
    emptyTitle: "No items waiting for preparation.",
    accent: "orange",
    badgeVariant: "secondary",
    actionLabel: "Start Preparing",
    actionToStatus: "preparing",
  },
  {
    key: "preparing",
    title: "Preparing",
    statuses: ["preparing"],
    emptyTitle: "No items in preparation.",
    accent: "blue",
    badgeVariant: "default",
    actionLabel: "Mark Ready",
    actionToStatus: "ready_for_delivery",
  },
  {
    key: "ready",
    title: "Ready for Delivery",
    statuses: ["ready_for_delivery"],
    emptyTitle: "No items ready for delivery yet.",
    accent: "emerald",
    badgeVariant: "outline",
    actionLabel: "Move back to Preparing",
    actionToStatus: "preparing",
  },
]

function formatShortDate(d: Date): string {
  try {
    return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" })
  } catch {
    return ""
  }
}

function accentRing(accent: ColumnKey): string {
  switch (accent) {
    case "pending":
      return "border-amber-200 bg-amber-50/60 hover:border-amber-300"
    case "preparing":
      return "border-blue-200 bg-blue-50/60 hover:border-blue-300"
    case "ready":
      return "border-emerald-200 bg-emerald-50/60 hover:border-emerald-300"
  }
}

function accentHeaderBg(accent: ColumnKey): string {
  switch (accent) {
    case "pending":
      return "bg-amber-100/80 text-amber-900 border-amber-200"
    case "preparing":
      return "bg-blue-100/80 text-blue-900 border-blue-200"
    case "ready":
      return "bg-emerald-100/80 text-emerald-900 border-emerald-200"
  }
}

function accentDot(accent: ColumnKey): string {
  switch (accent) {
    case "pending":
      return "bg-amber-500"
    case "preparing":
      return "bg-blue-500"
    case "ready":
      return "bg-emerald-500"
  }
}

interface PreparationItemCardProps {
  item: PreparationOrderItem
  columnKey: ColumnKey
  selected: boolean
  onToggleSelect: (id: string) => void
  onQuickAction: (id: string) => void
  quickActionLabel: string
}

function PreparationItemCard({
  item,
  columnKey,
  selected,
  onToggleSelect,
  onQuickAction,
  quickActionLabel,
}: PreparationItemCardProps) {
  const safeAddons = Array.isArray(item.addons) ? item.addons : []
  return (
    <Card
      className={cn(
        "border rounded-xl shadow-sm transition",
        accentRing(columnKey),
        selected && "ring-2 ring-offset-1 ring-primary/70"
      )}
    >
      <CardContent className="p-2.5">
        <div className="flex gap-2.5 items-start">
          <div className="flex flex-col items-center gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => onToggleSelect(item.id)}
              aria-label="Select item"
              aria-pressed={selected}
              className={cn(
                "h-5 w-5 rounded-md border-2 flex items-center justify-center transition shrink-0 mt-0.5",
                selected
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-sidebar-border bg-background hover:border-primary/60"
              )}
            >
              {selected ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}
            </button>
          </div>
          <div className="flex-1 min-w-0 flex flex-col gap-2">
            <div className="flex gap-2.5">
              <div className="shrink-0">
                <div
                  className={cn(
                    "h-16 w-16 rounded-lg border overflow-hidden bg-sidebar-accent/40 flex items-center justify-center",
                    accentRing(columnKey)
                  )}
                >
                  {item.productImage ? (
                    <img
                      src={item.productImage}
                      alt={item.productName}
                      className="h-full w-full object-cover"
                      onError={(e) => {
                        ;(e.currentTarget as HTMLImageElement).style.visibility = "hidden"
                      }}
                    />
                  ) : (
                    <Plus className="h-5 w-5 text-muted-foreground/60" />
                  )}
                </div>
              </div>
              <div className="min-w-0 flex-1 flex flex-col gap-1">
                <div className="flex items-start gap-1.5">
                  <h3 className="text-[13px] font-semibold leading-tight text-foreground line-clamp-2 min-w-0">
                    {item.productName}
                  </h3>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Badge variant="outline" className="h-5 px-1.5 text-[10px] font-semibold">
                    Qty {item.quantity}
                  </Badge>
                  <Badge
                    variant={columnKey === "pending" ? "secondary" : columnKey === "preparing" ? "default" : "outline"}
                    className="h-5 px-1.5 text-[10px]"
                  >
                    {PREPARATION_STATUS_LABELS[item.preparationStatus] ?? item.preparationStatus}
                  </Badge>
                </div>
                {safeAddons.length > 0 ? (
                  <div className="flex flex-col gap-0.5">
                    {safeAddons.slice(0, 3).map((a) => (
                      <div
                        key={a.id}
                        className="text-[11px] text-muted-foreground flex items-center gap-1 truncate"
                      >
                        <span className="text-primary/80">+</span>
                        <span className="truncate">{a.productName}</span>
                      </div>
                    ))}
                    {safeAddons.length > 3 ? (
                      <div className="text-[11px] text-muted-foreground">
                        +{safeAddons.length - 3} more
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-sidebar-border/80 pt-2">
              <div className="flex flex-col gap-0.5 min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] text-foreground/80 truncate">
                  <span className="font-semibold text-[11px]">{item.orderNumber}</span>
                  <span className="text-muted-foreground/80">·</span>
                  <span className="text-muted-foreground text-[11px]">
                    {formatShortDate(item.orderDate)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground truncate">
                  <span className="truncate">{item.customerName}</span>
                </div>
                {item.deliveryZone || item.deliveryZoneLabel ? (
                  <div className="flex items-center gap-1 text-[11px] text-muted-foreground truncate">
                    <MapPin className="h-3 w-3 shrink-0 text-primary/70" />
                    <span className="truncate">
                      {item.deliveryZoneLabel ?? item.deliveryZone ?? ""}
                    </span>
                  </div>
                ) : null}
              </div>
              <div className="flex flex-col items-end gap-1 shrink-0">
                <div className="text-[12px] font-semibold tabular-nums text-foreground/90">
                  {(Number(item.lineTotal) || 0).toFixed(2)}
                </div>
                {item.orderTotalItems && item.orderTotalItems > 1 ? (
                  <div className="text-[10px] text-muted-foreground">
                    {item.orderReadyCount ?? 0}/{item.orderTotalItems} ready
                  </div>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-6 px-2 text-[10px] gap-1 border-sidebar-border hover:bg-primary/5 hover:text-primary hover:border-primary/40"
                  onClick={() => onQuickAction(item.id)}
                >
                  <ChevronRight className="h-3 w-3" />
                  {quickActionLabel}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function ItemCardSkeleton() {
  return (
    <div className="rounded-xl border border-border bg-card p-2.5">
      <div className="flex gap-2.5">
        <Skeleton className="h-5 w-5 rounded-md mt-0.5 shrink-0" />
        <div className="flex-1 flex flex-col gap-2">
          <div className="flex gap-2.5">
            <Skeleton className="h-16 w-16 rounded-lg shrink-0" />
            <div className="flex-1 flex flex-col gap-1.5">
              <Skeleton className="h-4 w-5/6" />
              <div className="flex gap-1.5">
                <Skeleton className="h-5 w-16 rounded-md" />
                <Skeleton className="h-5 w-20 rounded-md" />
              </div>
              <Skeleton className="h-3 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-border">
            <div className="flex flex-col gap-1">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-3 w-32" />
              <Skeleton className="h-3 w-20" />
            </div>
            <div className="flex flex-col items-end gap-1">
              <Skeleton className="h-3 w-12" />
              <Skeleton className="h-6 w-28 rounded-md" />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

interface PreparationColumnProps {
  def: typeof COLUMN_DEFS[number]
  items: PreparationOrderItem[]
  loading: boolean
  error: string | null
  onRetry: () => void
  selectedSet: Set<string>
  onToggleSelect: (id: string) => void
  onClearColumnSelection: () => void
  onBulkAction: () => void
  onQuickActionItem: (id: string) => void
  busyBulkAction: boolean
}

function PreparationColumn({
  def,
  items,
  loading,
  error,
  onRetry,
  selectedSet,
  onToggleSelect,
  onClearColumnSelection,
  onBulkAction,
  onQuickActionItem,
  busyBulkAction,
}: PreparationColumnProps) {
  const scrollInnerRef = React.useRef<HTMLDivElement | null>(null)
  const safeItems = Array.isArray(items) ? items : []
  const selectedInColumn = safeItems.filter((i) => selectedSet.has(i.id)).length
  return (
    <section className="min-w-0 min-h-0 h-full flex flex-col rounded-xl border border-sidebar-border bg-background/40 shadow-xs overflow-hidden">
      <header
        className={cn(
          "shrink-0 px-3 py-2.5 border-b flex items-center justify-between gap-2",
          accentHeaderBg(def.key)
        )}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className={cn("h-2 w-2 rounded-full", accentDot(def.key))} />
          <h2 className="text-sm font-semibold tracking-tight truncate">{def.title}</h2>
          <Badge variant="outline" className="h-5 px-1.5 text-[10px] bg-background/80 border-sidebar-border">
            {safeItems.length}
          </Badge>
          {selectedInColumn > 0 ? (
            <Badge variant="default" className="h-5 px-1.5 text-[10px] bg-primary text-primary-foreground border-primary">
              {selectedInColumn} selected
            </Badge>
          ) : null}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {selectedInColumn > 0 ? (
            <Button
              type="button"
              size="sm"
              variant="default"
              className="h-7 px-2 text-[11px] gap-1"
              onClick={onBulkAction}
              disabled={busyBulkAction}
            >
              {busyBulkAction ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              {def.actionLabel} ({selectedInColumn})
            </Button>
          ) : null}
          {selectedInColumn > 0 ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-1.5 text-[11px] text-muted-foreground"
              onClick={onClearColumnSelection}
            >
              Clear
            </Button>
          ) : null}
        </div>
      </header>
      <ScrollArea className="min-h-0 flex-1">
        <div
          ref={scrollInnerRef}
          className="flex flex-col gap-2 p-2.5 h-full min-h-[120px]"
        >
          {error && !loading ? (
            <div className="flex items-center gap-3 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-3 text-destructive">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold truncate">Unable to load items.</div>
                <div className="text-[11px] opacity-80 truncate">{error}</div>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-2 text-[11px] gap-1 shrink-0"
                onClick={onRetry}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </Button>
            </div>
          ) : null}
          {loading && safeItems.length === 0 ? (
            <div className="flex flex-col gap-2">
              <ItemCardSkeleton />
              <ItemCardSkeleton />
              <ItemCardSkeleton />
            </div>
          ) : null}
          {!loading && safeItems.length === 0 && !error ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-2 py-10 px-4 text-center">
              <div className="h-12 w-12 rounded-xl border border-sidebar-border bg-sidebar-accent/40 text-muted-foreground flex items-center justify-center">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div className="text-sm font-medium text-foreground">{def.emptyTitle}</div>
              <div className="text-xs text-muted-foreground">
                Items will appear here as they are assigned to this stage.
              </div>
            </div>
          ) : null}
          {safeItems.map((it) => (
            <PreparationItemCard
              key={it.id}
              item={it}
              columnKey={def.key}
              selected={selectedSet.has(it.id)}
              onToggleSelect={onToggleSelect}
              onQuickAction={onQuickActionItem}
              quickActionLabel={def.actionLabel}
            />
          ))}
        </div>
      </ScrollArea>
    </section>
  )
}

function dateToStringOrNull(d: Date | null): string | null {
  if (!d || Number.isNaN(d.getTime())) return null
  const yyyy = d.getFullYear()
  const mm = `${d.getMonth() + 1}`.padStart(2, "0")
  const dd = `${d.getDate()}`.padStart(2, "0")
  return `${yyyy}-${mm}-${dd}`
}

export function PreparationPage() {
  const [items, setItems] = React.useState<PreparationOrderItem[]>([])
  const [loading, setLoading] = React.useState<boolean>(false)
  const [error, setError] = React.useState<string | null>(null)
  const [nonce, setNonce] = React.useState<number>(0)
  const [searchTerm, setSearchTerm] = React.useState<string>("")
  const [debouncedSearch, setDebouncedSearch] = React.useState<string>("")
  const [zoneFilter, setZoneFilter] = React.useState<string>("")
  const [dateFrom, setDateFrom] = React.useState<string>("")
  const [dateTo, setDateTo] = React.useState<string>("")
  const [selected, setSelected] = React.useState<Set<string>>(new Set())
  const [busyBulk, setBusyBulk] = React.useState<boolean>(false)
  const { toast } = useToast()
  const isMobile = useIsMobile()

  const notify = React.useCallback(
    (title: string, message: string, variant?: "default" | "destructive") => {
      try {
        toast({ title, description: message, variant })
      } catch {}
    },
    [toast]
  )

  React.useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 300)
    return () => clearTimeout(t)
  }, [searchTerm])

  const loadAll = React.useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params: Parameters<typeof fetchOrderItems>[0] = {
        page: 1,
        page_size: 200,
      }
      if (debouncedSearch) params.search = debouncedSearch
      if (zoneFilter) params.zone = zoneFilter
      if (dateFrom) params.date_from = dateFrom
      if (dateTo) params.date_to = dateTo
      const data = await fetchOrderItems(params, notify)
      setItems(Array.isArray(data) ? data : [])
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      setError(msg || "Unable to load preparation items.")
    } finally {
      setLoading(false)
    }
  }, [debouncedSearch, zoneFilter, dateFrom, dateTo, notify, nonce])

  React.useEffect(() => {
    void loadAll()
  }, [loadAll])

  const pending = React.useMemo(
    () => items.filter((i) => i.preparationStatus === "pending"),
    [items]
  )
  const preparing = React.useMemo(
    () => items.filter((i) => i.preparationStatus === "preparing"),
    [items]
  )
  const ready = React.useMemo(
    () => items.filter((i) => i.preparationStatus === "ready_for_delivery"),
    [items]
  )
  const columnItemsByKey: Record<ColumnKey, PreparationOrderItem[]> = {
    pending,
    preparing,
    ready,
  }

  const zoneOptions = React.useMemo(() => {
    const set = new Set<string>()
    const all = Array.isArray(items) ? items : []
    for (const it of all) {
      const z = it.deliveryZoneLabel || it.deliveryZone
      if (z) set.add(z)
    }
    return Array.from(set).sort()
  }, [items])

  const totalCount = items.length
  const pendingCount = pending.length
  const preparingCount = preparing.length
  const readyCount = ready.length

  const toggleSelect = React.useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const clearColumnSelection = React.useCallback((columnKey: ColumnKey) => {
    setSelected((prev) => {
      const idsInColumn = new Set(columnItemsByKey[columnKey].map((i) => i.id))
      const next = new Set(prev)
      for (const id of Array.from(next)) if (idsInColumn.has(id)) next.delete(id)
      return next
    })
  }, [columnItemsByKey])

  const updateOneLocally = React.useCallback(
    (id: string, nextStatus: PreparationStatus) => {
      setItems((prev) =>
        prev.map((i) => (i.id === id ? { ...i, preparationStatus: nextStatus } : i))
      )
      setSelected((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
    },
    []
  )

  const handleQuickAction = React.useCallback(
    async (columnKey: ColumnKey, id: string) => {
      const def = COLUMN_DEFS.find((c) => c.key === columnKey)
      if (!def || !def.actionToStatus) return
      try {
        const result = await patchOrderItemStatus(
          id,
          def.actionToStatus,
          notify
        )
        if (result || true) {
          updateOneLocally(id, def.actionToStatus)
          const label = PREPARATION_STATUS_LABELS[def.actionToStatus] ?? def.actionToStatus
          notify(
            "Item moved",
            `1 item moved to ${label}.`,
            "default"
          )
        }
      } catch {
        notify(
          "Could not update item status.",
          "Please try again.",
          "destructive"
        )
      }
    },
    [notify, updateOneLocally]
  )

  const handleBulkAction = React.useCallback(
    async (columnKey: ColumnKey) => {
      const def = COLUMN_DEFS.find((c) => c.key === columnKey)
      if (!def || !def.actionToStatus) return
      const idsInColumn = new Set(columnItemsByKey[columnKey].map((i) => i.id))
      const ids = Array.from(selected).filter((s) => idsInColumn.has(s))
      if (ids.length === 0) return
      setBusyBulk(true)
      try {
        const { succeeded, failed } = await bulkPatchOrderItemsStatus(
          ids,
          def.actionToStatus,
          undefined
        )
        if (succeeded.length > 0) {
          setItems((prev) =>
            prev.map((i) =>
              succeeded.includes(i.id)
                ? { ...i, preparationStatus: def.actionToStatus as PreparationStatus }
                : i
            )
          )
          const label = PREPARATION_STATUS_LABELS[def.actionToStatus] ?? def.actionToStatus
          notify(
            `${succeeded.length} items moved`,
            `${succeeded.length} items moved to ${label}.`,
            "default"
          )
        }
        if (failed.length > 0) {
          notify(
            "Some items failed to update",
            `${failed.length} items could not be updated. Please retry individually.`,
            "destructive"
          )
        }
        setSelected((prev) => {
          const next = new Set(prev)
          for (const s of succeeded) next.delete(s)
          return next
        })
      } catch {
        notify(
          "Could not update item statuses.",
          "Bulk update failed. Please try again.",
          "destructive"
        )
      } finally {
        setBusyBulk(false)
      }
    },
    [columnItemsByKey, selected, notify]
  )

  const today = React.useMemo(() => {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    return d
  }, [])

  const headerToolbar = (
    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
            <CheckCircle2 className="h-4.5 w-4.5" />
          </div>
          <div className="flex flex-col">
            <h1 className="text-lg font-semibold tracking-tight">Preparation Board</h1>
            <p className="text-xs text-muted-foreground">
              {loading && !items.length ? "Loading items..." : `${totalCount} items · ${pendingCount} To Prepare · ${preparingCount} Preparing · ${readyCount} Ready`}
            </p>
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative w-full sm:w-60">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search product, order, customer..."
            className="h-9 pl-8 text-sm"
          />
        </div>
        {zoneOptions.length > 0 ? (
          <select
            className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            value={zoneFilter}
            onChange={(e) => setZoneFilter(e.target.value)}
            aria-label="Filter zone"
          >
            <option value="">All zones</option>
            {zoneOptions.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </select>
        ) : null}
        <label className="relative inline-flex items-center gap-1.5 h-9 rounded-md border border-input bg-background px-2.5 text-sm text-muted-foreground focus-within:ring-1 focus-within:ring-ring">
          <CalendarIcon className="h-4 w-4" />
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="bg-transparent outline-none text-foreground text-xs"
            aria-label="Date from"
          />
        </label>
        <label className="relative inline-flex items-center gap-1.5 h-9 rounded-md border border-input bg-background px-2.5 text-sm text-muted-foreground focus-within:ring-1 focus-within:ring-ring">
          <CalendarIcon className="h-4 w-4" />
          <input
            type="date"
            value={dateTo}
            max={dateToStringOrNull(today) ?? undefined}
            onChange={(e) => setDateTo(e.target.value)}
            className="bg-transparent outline-none text-foreground text-xs"
            aria-label="Date to"
          />
        </label>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9 gap-1.5 text-sm"
          onClick={() => setNonce((n) => n + 1)}
          disabled={loading}
        >
          <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
          Refresh
        </Button>
      </div>
    </div>
  )

  const totalSelected = selected.size

  const stickyToolbar =
    totalSelected > 0 ? (
      <div className="sticky top-0 z-30 bg-background/85 backdrop-blur border-b border-border px-4 py-2.5 shadow-xs flex items-center justify-between gap-3">
        <div className="text-xs font-medium text-foreground/90">
          Selected: <span className="text-primary font-semibold">{totalSelected}</span> items
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-8 px-2 text-[11px] text-muted-foreground"
            onClick={() => setSelected(new Set())}
          >
            Clear all
          </Button>
        </div>
      </div>
    ) : null

  const renderColumn = (def: typeof COLUMN_DEFS[number]) => (
    <PreparationColumn
      key={def.key}
      def={def}
      items={columnItemsByKey[def.key]}
      loading={loading}
      error={error}
      onRetry={() => setNonce((n) => n + 1)}
      selectedSet={selected}
      onToggleSelect={toggleSelect}
      onClearColumnSelection={() => clearColumnSelection(def.key)}
      onBulkAction={() => handleBulkAction(def.key)}
      onQuickActionItem={(id) => handleQuickAction(def.key, id)}
      busyBulkAction={busyBulk}
    />
  )

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-background">
      <div className="shrink-0 border-b border-border px-4 py-3 sm:px-5 md:px-6 md:py-4">
        {headerToolbar}
      </div>
      {stickyToolbar}
      <div className="flex-1 min-h-0 w-full overflow-hidden p-3 sm:p-4 md:p-5">
        {isMobile ? (
          <Tabs defaultValue="pending" className="h-full flex flex-col min-h-0">
            <TabsList className="grid grid-cols-3 mb-3 w-full">
              {COLUMN_DEFS.map((c) => (
                <TabsTrigger key={c.key} value={c.key} className="text-xs relative">
                  <span className="inline-flex items-center gap-1.5">
                    <span className={cn("h-1.5 w-1.5 rounded-full", accentDot(c.key))} />
                    <span>{c.title}</span>
                    <Badge variant="outline" className="h-4 px-1 text-[9px] leading-none">
                      {columnItemsByKey[c.key].length}
                    </Badge>
                  </span>
                </TabsTrigger>
              ))}
            </TabsList>
            <div className="min-h-0 flex-1 flex flex-col overflow-hidden">
              {COLUMN_DEFS.map((c) => (
                <TabsContent
                  key={c.key}
                  value={c.key}
                  className="flex-1 min-h-0 mt-0 data-[state=active]:flex data-[state=active]:flex-col"
                >
                  {renderColumn(c)}
                </TabsContent>
              ))}
            </div>
          </Tabs>
        ) : (
          <div className="grid h-full min-h-0 w-full gap-3 md:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
            {COLUMN_DEFS.map(renderColumn)}
          </div>
        )}
      </div>
    </div>
  )
}

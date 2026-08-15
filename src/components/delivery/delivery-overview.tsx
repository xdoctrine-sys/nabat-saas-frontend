import * as React from "react"
import {
  Truck,
  Package,
  Navigation,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import type { Delivery } from "@/lib/delivery-permissions"

interface OverviewEntry {
  orderId: string
  orderNumber: string
  customerName: string
  delivery: Delivery
}

function isSameDay(d: Date | null | undefined, todayStr: string): boolean {
  if (!d) return false
  return new Date(d).toDateString() === todayStr
}

interface Kpi {
  label: string
  count: number
  tone: "default" | "ready" | "transit" | "delivered" | "failed"
}

const toneStyles: Record<Kpi["tone"], string> = {
  default:
    "border-border bg-card text-card-foreground",
  ready:
    "border-sky-200/80 bg-sky-50 text-sky-800 dark:border-sky-900/40 dark:bg-sky-500/10 dark:text-sky-300",
  transit:
    "border-indigo-200/80 bg-indigo-50 text-indigo-800 dark:border-indigo-900/40 dark:bg-indigo-500/10 dark:text-indigo-300",
  delivered:
    "border-emerald-200/80 bg-emerald-50 text-emerald-800 dark:border-emerald-900/40 dark:bg-emerald-500/10 dark:text-emerald-300",
  failed:
    "border-rose-200/80 bg-rose-50 text-rose-800 dark:border-rose-900/40 dark:bg-rose-500/10 dark:text-rose-300",
}

const iconStyles: Record<Kpi["tone"], string> = {
  default: "text-muted-foreground",
  ready: "text-sky-600 dark:text-sky-300",
  transit: "text-indigo-600 dark:text-indigo-300",
  delivered: "text-emerald-600 dark:text-emerald-300",
  failed: "text-rose-600 dark:text-rose-300",
}

function KpiCard({
  label,
  count,
  tone,
  icon: Icon,
}: {
  label: string
  count: number
  tone: Kpi["tone"]
  icon: React.ComponentType<{ className?: string }>
}) {
  return (
    <Card className={`border ${toneStyles[tone]} flex-1 min-w-0`}>
      <CardContent className="flex items-center gap-3 p-4">
        <div
          className={`flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/70 ring-1 ring-black/5 dark:bg-white/5 ${iconStyles[tone]}`}
        >
          <Icon className="size-4" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[11px] font-medium uppercase tracking-wide opacity-80">
            {label}
          </div>
          <div className="mt-0.5 text-xl font-semibold leading-none">
            {count}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

export function DeliveryOverview({ entries }: { entries: OverviewEntry[] }) {
  const { ready, assigned, inTransit, deliveredToday, failed, byZone } =
    React.useMemo(() => {
      const todayStr = new Date().toDateString()
      let ready = 0
      let assigned = 0
      let inTransit = 0
      let deliveredToday = 0
      let failed = 0
      const zoneCounts = new Map<string, number>()
      for (const e of entries) {
        const z = e.delivery.zone ?? "Unzoned"
        zoneCounts.set(z, (zoneCounts.get(z) ?? 0) + 1)
        switch (e.delivery.status) {
          case "unassigned":
            ready++
            break
          case "assigned":
          case "picked_up":
            assigned++
            break
          case "in_transit":
          case "arrived":
            inTransit++
            break
          case "delivered":
            if (isSameDay(e.delivery.deliveredAt, todayStr)) deliveredToday++
            break
          case "failed":
          case "cancelled":
          case "rescheduled":
            failed++
            break
        }
      }
      const byZone = Array.from(zoneCounts.entries()).sort((a, b) => b[1] - a[1])
      return { ready, assigned, inTransit, deliveredToday, failed, byZone }
    }, [entries])

  const kpis: Kpi[] = [
    { label: "Ready for Delivery", count: ready, tone: "ready" },
    { label: "Assigned", count: assigned, tone: "default" },
    { label: "In Transit", count: inTransit, tone: "transit" },
    { label: "Delivered Today", count: deliveredToday, tone: "delivered" },
    { label: "Failed / Attention", count: failed, tone: "failed" },
  ]

  const icons = [Package, Truck, Navigation, CheckCircle2, AlertTriangle]

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight">
          Delivery Overview
        </h1>
        <p className="text-sm text-muted-foreground">
          Select a delivery from the list to view details or take action.
        </p>
      </header>

      <section className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-3">
        {kpis.map((k, idx) => (
          <KpiCard
            key={k.label}
            label={k.label}
            count={k.count}
            tone={k.tone}
            icon={icons[idx] ?? Truck}
          />
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-tight">
            Deliveries by Zone
          </h2>
          <Badge variant="outline" className="text-[11px]">
            {byZone.length} {byZone.length === 1 ? "zone" : "zones"}
          </Badge>
        </div>
        <Card className="border">
          <CardContent className="flex flex-col divide-y p-0">
            {byZone.length === 0 ? (
              <div className="px-5 py-10 text-center text-xs text-muted-foreground">
                No deliveries available yet.
              </div>
            ) : (
              byZone.map(([zone, count]) => (
                <div
                  key={zone}
                  className="flex items-center gap-3 px-5 py-3"
                >
                  <div className="flex size-8 items-center justify-center rounded-md bg-sidebar text-sidebar-foreground ring-1 ring-black/5">
                    <Truck className="size-3.5 text-muted-foreground" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium">{zone}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {count} {count === 1 ? "delivery" : "deliveries"}
                    </div>
                  </div>
                  <div className="text-base font-semibold text-foreground">
                    {count}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  )
}

export default DeliveryOverview

import { Activity } from "lucide-react"
import { ScrollArea } from "@/components/ui/scroll-area"
import { ActivityEvent } from "@/components/orders/details/activity-event"
import { ActivityFilter } from "@/components/orders/details/activity-filter"
import type {
  OrderActivityEvent,
  ActivityFilterCategory,
} from "@/data/demo-order-details"
import { ACTIVITY_FILTER_CATEGORIES } from "@/data/demo-order-details"
import { cn } from "@/lib/utils"
import * as React from "react"

export interface OrderActivityProps {
  events: OrderActivityEvent[]
  filter: ActivityFilterCategory
  onFilterChange: (v: ActivityFilterCategory) => void
  className?: string
  headerClassName?: string
}

function matchesCategory(
  type: OrderActivityEvent["type"],
  category: ActivityFilterCategory
): boolean {
  if (category === "all") return true
  const entry = ACTIVITY_FILTER_CATEGORIES.find((c) => c.value === category)
  if (!entry) return true
  return entry.matches.length === 0 || entry.matches.includes(type)
}

export function OrderActivity({
  events,
  filter,
  onFilterChange,
  className,
  headerClassName,
}: OrderActivityProps) {
  const sorted = React.useMemo(() => {
    return [...events].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
  }, [events])
  const visible = React.useMemo(
    () => sorted.filter((e) => matchesCategory(e.type, filter)),
    [sorted, filter]
  )
  return (
    <div
      className={cn(
        "flex h-full min-h-0 flex-col border-l-0 border-border md:border-l",
        className
      )}
    >
      <div
        className={cn(
          "flex flex-col gap-3 border-b border-border bg-background p-4 sm:p-6",
          headerClassName
        )}
      >
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-muted text-muted-foreground">
            <Activity className="h-3.5 w-3.5" />
          </div>
          <h3 className="text-sm font-semibold text-foreground">Activity Timeline</h3>
          <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground tabular-nums">
            {visible.length}
          </span>
        </div>
        <ActivityFilter value={filter} onChange={onFilterChange} />
      </div>
      <ScrollArea className="relative flex-1 min-h-0">
        <div className="px-4 py-5 sm:px-6 sm:py-6">
          {visible.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-10 text-center text-xs text-muted-foreground">
              <Activity className="h-5 w-5 opacity-50" />
              No activity matches the current filter.
            </div>
          ) : (
            <div className="flex flex-col pl-0.5 pr-1">
              {visible.map((e, idx) => (
                <ActivityEvent
                  key={e.id}
                  event={e}
                  isLast={idx === visible.length - 1}
                />
              ))}
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  )
}

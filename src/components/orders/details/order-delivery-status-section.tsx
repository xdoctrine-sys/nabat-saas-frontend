import * as React from "react"
import {
  Truck,
  User as UserIcon,
  Clock,
  ChevronRight,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import {
  DELIVERY_STATUS_LABELS,
  deliveryStatusBadgeVariant,
  type Delivery,
} from "@/lib/delivery-permissions"
import { cn } from "@/lib/utils"

function formatDateTime(value: Date | undefined | null): string {
  if (!value) return ""
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ""
  return d.toLocaleString(undefined, {
    dateStyle: "short",
    timeStyle: "short",
  })
}

function driverNameFromId(id: string | null | undefined): string | null {
  if (!id) return null
  const cleaned = id.replace("driver-", "")
  if (!cleaned) return null
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
}

export interface OrderDeliveryStatusSectionProps {
  delivery?: Delivery | null
  onViewDelivery?: () => void
  className?: string
  sectionTitle?: string
}

export function OrderDeliveryStatusSection({
  delivery,
  onViewDelivery,
  className,
  sectionTitle = "Delivery",
}: OrderDeliveryStatusSectionProps) {
  if (!delivery) {
    return (
      <section
        className={cn(
          "flex flex-col gap-3 border-t px-4 py-5 sm:px-5 sm:py-6",
          className
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Truck className="size-4 text-muted-foreground" aria-hidden />
            <h3 className="text-sm font-semibold leading-none">
              {sectionTitle}
            </h3>
          </div>
        </div>
        <p className="text-xs text-muted-foreground italic">
          No delivery scheduled yet.
        </p>
      </section>
    )
  }

  const statusLabel = DELIVERY_STATUS_LABELS[delivery.status] ?? delivery.status
  const badgeVariant = deliveryStatusBadgeVariant(delivery.status)

  const driverName = driverNameFromId(delivery.driverId)

  return (
    <section
      className={cn(
        "flex flex-col gap-3 border-t px-4 py-5 sm:px-5 sm:py-6",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Truck className="size-4 text-muted-foreground" aria-hidden />
          <h3 className="text-sm font-semibold leading-none">
            {sectionTitle}
          </h3>
        </div>
        {onViewDelivery ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onViewDelivery}
            className="h-8 px-2.5 text-xs"
          >
            View Delivery
            <ChevronRight className="ml-1 size-3.5" aria-hidden />
          </Button>
        ) : null}
      </div>

      <dl className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
        <div className="flex items-start gap-2">
          <dt className="text-xs text-muted-foreground min-w-[88px]">
            Status
          </dt>
          <dd className="min-w-0">
            <Badge
              variant={
                badgeVariant === "success" ? "default" : badgeVariant
              }
              className={cn(
                "text-[11px] font-medium",
                badgeVariant === "success" &&
                  "bg-emerald-100 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-900/40 dark:text-emerald-200 dark:hover:bg-emerald-900/40",
                badgeVariant === "destructive" && "bg-destructive/10 text-destructive hover:bg-destructive/10"
              )}
            >
              {statusLabel}
            </Badge>
          </dd>
        </div>

        <div className="flex items-start gap-2">
          <dt className="text-xs text-muted-foreground min-w-[88px] flex items-center gap-1">
            <UserIcon className="size-3" aria-hidden />
            Driver
          </dt>
          <dd className="min-w-0 text-sm">
            {driverName ?? (
              <span className="text-muted-foreground italic">
                Not assigned
              </span>
            )}
          </dd>
        </div>

        {delivery.startedAt ? (
          <div className="flex items-start gap-2">
            <dt className="text-xs text-muted-foreground min-w-[88px] flex items-center gap-1">
              <Clock className="size-3" aria-hidden />
              Started At
            </dt>
            <dd className="min-w-0 text-sm">
              {formatDateTime(delivery.startedAt)}
            </dd>
          </div>
        ) : null}

        {delivery.deliveredAt ? (
          <div className="flex items-start gap-2">
            <dt className="text-xs text-muted-foreground min-w-[88px] flex items-center gap-1">
              <Truck className="size-3" aria-hidden />
              Delivered At
            </dt>
            <dd className="min-w-0 text-sm">
              {formatDateTime(delivery.deliveredAt)}
            </dd>
          </div>
        ) : null}
      </dl>

      {delivery.failedAt ||
      delivery.failedReason ||
      (delivery.reschedule && delivery.status === "rescheduled") ? (
        <>
          <Separator className="my-1" />
          <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
            {delivery.failedAt || delivery.failedReason ? (
              <div className="flex items-start gap-2">
                <dt className="text-xs text-destructive min-w-[88px]">
                  Failed
                </dt>
                <dd className="min-w-0 text-xs text-destructive">
                  {delivery.failedReason
                    ? delivery.failedReason.replace("_", " ")
                    : "Unknown"}
                  {delivery.failedNote ? (
                    <>
                      <br />
                      <span className="text-muted-foreground">
                        {delivery.failedNote}
                      </span>
                    </>
                  ) : null}
                </dd>
              </div>
            ) : null}
            {delivery.reschedule && delivery.status === "rescheduled" ? (
              <div className="flex items-start gap-2">
                <dt className="text-xs text-muted-foreground min-w-[88px]">
                  Rescheduled
                </dt>
                <dd className="min-w-0 text-xs">
                  {delivery.reschedule.scheduledDate}
                  {delivery.reschedule.scheduledWindow ? (
                    <>
                      {" "}
                      ·{" "}
                      {delivery.reschedule.scheduledWindow.replace(
                        "-",
                        " – "
                      )}
                    </>
                  ) : null}
                  {delivery.reschedule.note ? (
                    <>
                      <br />
                      <span className="text-muted-foreground">
                        {delivery.reschedule.note}
                      </span>
                    </>
                  ) : null}
                </dd>
              </div>
            ) : null}
          </div>
        </>
      ) : null}
    </section>
  )
}

export default OrderDeliveryStatusSection

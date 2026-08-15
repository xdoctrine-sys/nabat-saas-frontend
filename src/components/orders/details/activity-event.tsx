import {
  Clock,
  ShoppingBag,
  Tag,
  FileCheck,
  UserCircle,
  MapPin,
  Printer,
  Download,
  Share2,
  StickyNote,
  Truck,
  CheckCircle2,
  AlertTriangle,
  Image,
} from "lucide-react"
import type { ComponentType } from "react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import type { OrderActivityEvent, ActivityEventType, ActivityActor } from "@/data/demo-order-details"
import { actorAccent, actorInitials } from "@/data/demo-order-details"
import { cn } from "@/lib/utils"

const ICONS: Partial<Record<ActivityEventType, ComponentType<{ className?: string }>>> = {
  order_created: ShoppingBag,
  order_updated: ShoppingBag,
  status_changed: Tag,
  customer_updated: UserCircle,
  mobile_updated: UserCircle,
  location_updated: MapPin,
  zone_updated: MapPin,
  street_updated: MapPin,
  building_updated: MapPin,
  item_added: ShoppingBag,
  item_removed: ShoppingBag,
  item_updated: ShoppingBag,
  quantity_changed: ShoppingBag,
  addon_added: ShoppingBag,
  addon_removed: ShoppingBag,
  discount_checked: Tag,
  discount_applied: Tag,
  discount_removed: Tag,
  invoice_generated: FileCheck,
  invoice_printed: Printer,
  invoice_downloaded: Download,
  invoice_shared: Share2,
  order_cancelled: Tag,
  order_completed: FileCheck,
  note_created: StickyNote,
  note_updated: StickyNote,
  note_deleted: StickyNote,
  delivery_ready: Truck,
  delivery_assigned: Truck,
  delivery_taken: Truck,
  delivery_started: Truck,
  delivery_arrived: Truck,
  delivery_completed: CheckCircle2,
  delivery_failed: AlertTriangle,
  delivery_rescheduled: Truck,
  delivery_proof_added: Image,
  delivery_note_added: StickyNote,
}

function EventIcon({ type }: { type: ActivityEventType }) {
  const Icon = ICONS[type] ?? Clock
  return (
    <div className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-background text-foreground ring-2 ring-border">
      <Icon className="h-3.5 w-3.5" />
    </div>
  )
}

function formatDateTime(d: Date): string {
  const today = new Date()
  const sameDay =
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate()
  const dayLabel = sameDay
    ? "Today"
    : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" })
  const hh = d.getHours() % 12 === 0 ? 12 : d.getHours() % 12
  const mm = d.getMinutes().toString().padStart(2, "0")
  const ap = d.getHours() >= 12 ? "PM" : "AM"
  return `${dayLabel} · ${hh}:${mm} ${ap}`
}

export interface ActivityEventProps {
  event: OrderActivityEvent
  isLast: boolean
  className?: string
}

export function ActivityEvent({ event, isLast, className }: ActivityEventProps) {
  return (
    <div
      className={cn(
        "relative flex w-full gap-3 pb-6 pl-1",
        isLast && "pb-0",
        className
      )}
    >
      <div className="relative flex shrink-0 flex-col items-center">
        <EventIcon type={event.type} />
        {!isLast && (
          <span
            aria-hidden
            className="absolute left-1/2 top-8 h-[calc(100%+0rem)] w-px -translate-x-1/2 bg-border"
          />
        )}
      </div>
      <div className="min-w-0 flex-1 pb-1">
        <div className="flex flex-wrap items-start gap-2">
          <h4 className="text-sm font-medium text-foreground">{event.title}</h4>
        </div>
        {event.description && (
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            {event.description}
          </p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
          <Avatar size="sm" className="h-4 w-4">
            <AvatarFallback className={cn("text-[9px]", actorAccent(event.actor ?? { name: "System", type: "system" } as ActivityActor))}>
              {actorInitials(event.actor ?? { name: "System", type: "system" } as ActivityActor)}
            </AvatarFallback>
          </Avatar>
          <span className="font-medium text-foreground/80">{event.actor?.name ?? "System"}</span>
          <span className="h-1 w-1 rounded-full bg-border" aria-hidden />
          <span className="tabular-nums">{formatDateTime(event.createdAt)}</span>
        </div>
      </div>
    </div>
  )
}

import {
  Truck,
  Navigation,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  Clock,
  Users,
  ArrowRight,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { Badge } from "@/components/ui/badge"
import type { DemoOrderDetail } from "@/data/demo-order-details"
import type {
  Delivery,
  DeliveryCurrentUser,
  DeliveryProofAttachment,
  OrderActivityEvent,
} from "@/lib/delivery-permissions"
import {
  DELIVERY_STATUS_LABELS,
  DELIVERY_PROOF_MAX,
  deliveryStatusBadgeVariant,
} from "@/lib/delivery-permissions"
import {
  DELIVERY_CONFIG,
  getPrimaryNextAction,
  getSecondaryActions,
  type DeliveryNextActionId,
} from "@/lib/delivery-config"
import { cn } from "@/lib/utils"
import { DeliveryQuickActions } from "./delivery-quick-actions"
import { DeliveryNoteInput } from "./delivery-note-input"
import { DeliveryProofInput } from "./delivery-proof-input"

const iconFor = (id: DeliveryNextActionId) => {
  switch (id) {
    case "take":
      return Truck
    case "assign":
      return Users
    case "start":
      return Navigation
    case "arrived":
      return MapPin
    case "complete":
      return CheckCircle2
    case "reschedule":
      return Calendar
    default:
      return ArrowRight
  }
}

export interface DeliveryActionPanelProps {
  detail: DemoOrderDetail | null
  delivery: Delivery
  currentUser: DeliveryCurrentUser
  onUpdateDelivery: (updater: (draft: Delivery) => void) => void
  onPushActivity: (
    data: Omit<OrderActivityEvent, "id" | "orderId" | "createdAt"> & { createdAt?: Date }
  ) => string

  onTake: () => void
  onAssignRequest: () => void
  onStart: () => void
  onArrive: () => void
  onOpenComplete: () => void
  onOpenFail: () => void
  onOpenReschedule: () => void
  className?: string
}

function formatTime(date: Date | string | undefined) {
  if (!date) return "—"
  return new Date(date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
}
function formatDate(date: Date | string | undefined) {
  if (!date) return "—"
  return new Date(date).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })
}

export function DeliveryActionPanel({
  detail,
  delivery,
  currentUser,
  onUpdateDelivery,
  onPushActivity,

  onTake,
  onAssignRequest,
  onStart,
  onArrive,
  onOpenComplete,
  onOpenFail,
  onOpenReschedule,
  className,
}: DeliveryActionPanelProps) {
  const next = getPrimaryNextAction(delivery, currentUser)
  const secondaries = getSecondaryActions(delivery, currentUser)
  const badgeVariant = deliveryStatusBadgeVariant(delivery.status)

  const actor = {
    id: currentUser.id,
    name: currentUser.name,
    type: "staff" as const,
    role: currentUser.role,
  }

  const handlePrimaryClick = () => {
    switch (next.id) {
      case "take":
        onTake()
        break
      case "assign":
        onAssignRequest()
        break
      case "start":
        onStart()
        break
      case "arrived":
        onArrive()
        break
      case "complete":
        onOpenComplete()
        break
      case "reschedule":
        onOpenReschedule()
        break
    }
  }

  const handleSecondary = (id: "failed" | "reschedule") => {
    if (id === "failed") onOpenFail()
    if (id === "reschedule") onOpenReschedule()
  }

  const handleNoteAdd = (
    text: string,
    pushFn: (payload: any) => any,
  ) => {
    const now = new Date()
    onUpdateDelivery((draft) => {
      draft.notes = [...draft.notes, text]
    })
    const decorated = pushFn({
      type: "delivery_note_added",
      title: "Delivery note added",
      description: text,
      actor,
      createdAt: now,
    })
    onPushActivity(decorated)
  }

  const handleProofAdd = (
    newPhotos: DeliveryProofAttachment[],
    pushFn: (p: any) => any,
  ) => {
    const now = new Date()
    onUpdateDelivery((draft) => {
      draft.proofPhotos = [...draft.proofPhotos, ...newPhotos]
    })
    const decorated = pushFn({
      type: "delivery_proof_added",
      title: "Delivery proof added",
      description: `${newPhotos.length} photos attached`,
      actor,
      metadata: { attachmentsCount: newPhotos.length },
      createdAt: now,
    })
    onPushActivity(decorated)
  }

  const handleProofRemove = (id: string) => {
    onUpdateDelivery((draft) => {
      draft.proofPhotos = draft.proofPhotos.filter((p) => p.id !== id)
    })
  }

  const showProofBlock = delivery.status === "in_transit" || delivery.status === "arrived" || delivery.proofPhotos.length > 0
  const emphasize = next.id === "complete" || next.id === "arrived"

  const NextIcon = iconFor(next.id)

  return (
    <div className={cn("space-y-4", className)}>
      <div className="space-y-2.5">
        <div>
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground px-0.5">
            Current Status
          </h3>
          <div className="mt-1">
            <Badge variant={badgeVariant as any} className="text-[11.5px]">
              {DELIVERY_STATUS_LABELS[delivery.status]}
            </Badge>
          </div>
        </div>

        {next.primary && next.id !== "none" ? (
          <div className="space-y-1.5 rounded-lg border border-border bg-muted/30 p-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground px-0.5">
              Next Action
            </h3>
            <Button
              type="button"
              size="lg"
              onClick={handlePrimaryClick}
              className={cn(
                "w-full min-h-11 gap-2",
                emphasize && "ring-2 ring-offset-1 ring-primary/30"
              )}
              disabled={
                next.id === "complete" &&
                DELIVERY_CONFIG.requireDeliveryProof &&
                delivery.proofPhotos.length === 0
              }
              title={
                next.id === "complete" &&
                DELIVERY_CONFIG.requireDeliveryProof &&
                delivery.proofPhotos.length === 0
                  ? "At least one proof photo is required to complete delivery."
                  : undefined
              }
            >
              <NextIcon className="h-4 w-4" />
              {next.label}
            </Button>
            {next.description && (
              <p className="text-[11.5px] leading-snug text-muted-foreground px-1">
                {next.description}
              </p>
            )}
          </div>
        ) : next.id === "none" && delivery.status === "delivered" ? (
          <div className="rounded-lg border border-emerald-200/70 dark:border-emerald-900/40 bg-emerald-50/60 dark:bg-emerald-950/20 p-3">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              Delivery Completed
            </div>
          </div>
        ) : null}

        {secondaries.length > 0 && next.id !== "none" ? (
          <div className="space-y-1.5">
            <h3 className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground/80 px-0.5">
              More Actions
            </h3>
            <div className="flex flex-wrap gap-2">
              {secondaries.map((s) => (
                <Button
                  key={s.id}
                type="button"
                  variant={s.variant ?? "outline"}
                  size="sm"
                  onClick={() => handleSecondary(s.id)}
                  className="gap-1.5"
                >
                  {s.id === "failed" && <AlertTriangle className="h-3.5 w-3.5" />}
                  {s.id === "reschedule" && <Calendar className="h-3.5 w-3.5" />}
                  {s.label}
                </Button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <Separator />

      <div className="space-y-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground px-0.5">
          Quick Actions
        </h3>
        <DeliveryQuickActions detail={detail} delivery={delivery} />
      </div>

      <Separator />

      <DeliveryNoteInput
        currentUser={currentUser}
        onAdd={handleNoteAdd}
      />

      {showProofBlock && (
        <>
          <Separator />
          <DeliveryProofInput
            photos={delivery.proofPhotos}
            onAdd={handleProofAdd}
            onRemove={handleProofRemove}
            currentUser={currentUser}
            max={DELIVERY_PROOF_MAX}
            compact
          />
        </>
      )}

      <Separator />

      <div className="space-y-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground px-0.5">
          Timing
        </h3>
        <div className="grid grid-cols-2 gap-1.5 text-xs">
          <div className="rounded-lg border border-border bg-muted/30 p-2.5">
            <div className="flex items-center gap-1 text-muted-foreground mb-0.5">
              <Clock className="h-3 w-3" />
              Ready at
            </div>
            <div className="font-medium text-foreground tabular-nums text-[12px]">
              {formatTime(delivery.readyAt)}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-muted/30 p-2.5">
            <div className="flex items-center gap-1 text-muted-foreground mb-0.5">
              <Users className="h-3 w-3" />
              Assigned
            </div>
            <div className="font-medium text-foreground tabular-nums text-[12px]">
              {delivery.assignedAt ? formatTime(delivery.assignedAt) : "—"}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-muted/30 p-2.5">
            <div className="flex items-center gap-1 text-muted-foreground mb-0.5">
              <Navigation className="h-3 w-3" />
              Started
            </div>
            <div className="font-medium text-foreground tabular-nums text-[12px]">
              {delivery.startedAt ? formatTime(delivery.startedAt) : "—"}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-muted/30 p-2.5">
            <div className="flex items-center gap-1 text-muted-foreground mb-0.5">
              <Calendar className="h-3 w-3" />
              Created
            </div>
            <div className="font-medium text-foreground tabular-nums text-[12px]">
              {formatDate(delivery.createdAt)}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

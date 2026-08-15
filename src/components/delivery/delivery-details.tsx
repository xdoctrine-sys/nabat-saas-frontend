import { useState } from "react"
import {
  X,
  FileText,
  MapPin,
  Truck,
  Calendar,
  CheckCircle2,
  AlertTriangle,
  Package,
  StickyNote,
  Activity,
  Image as ImageIcon,
  Leaf,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Card, CardContent } from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { DemoOrderDetail } from "@/data/demo-order-details"
import type { OrderActivityEvent, OrderStatus } from "@/data/demo-order-details"
import type {
  Delivery,
  DeliveryCurrentUser,
  Driver,
  DeliveryProofAttachment,
  FailureReason,
  TimeWindow,
} from "@/lib/delivery-permissions"
import {
  DELIVERY_STATUS_LABELS,
  FAILURE_REASON_OPTIONS,
  TIME_WINDOW_OPTIONS,
  DELIVERY_PROOF_MAX,
  deliveryStatusBadgeVariant,
  buildLocationUrl,
  buildTelUri,
  buildWhatsAppCustomerUri,
} from "@/lib/delivery-permissions"
import { cn } from "@/lib/utils"
import { canViewOrderNote, NOTE_TYPE_LABELS, type OrderNote, type CurrentUser as NoteCurrentUser } from "@/lib/order-note-permissions"
import { DELIVERY_CONFIG, getPrimaryNextAction } from "@/lib/delivery-config"
import { DeliveryProof } from "./delivery-proof"
import { DeliveryDriverSelector } from "./delivery-driver-selector"
import { DeliveryProgress } from "./delivery-progress"
import { DeliveryActionPanel } from "./delivery-action-panel"

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

function initialsFromName(name: string): string {
  return name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase()
}

const DELIVERY_ACTIVITY_TYPES: OrderActivityEvent["type"][] = [
  "delivery_taken",
  "delivery_assigned",
  "delivery_started",
  "delivery_arrived",
  "delivery_completed",
  "delivery_failed",
  "delivery_rescheduled",
  "delivery_proof_added",
  "delivery_note_added",
]

export interface DeliveryDetailsProps {
  detail: DemoOrderDetail | null
  delivery: Delivery
  currentUser: DeliveryCurrentUser
  drivers: Driver[]
  onUpdateDelivery: (updater: (draft: Delivery) => void) => void
  onPushActivity: (
    data: Omit<OrderActivityEvent, "id" | "orderId" | "createdAt"> & {
      createdAt?: Date
    }
  ) => string
  onClose: () => void
  onViewOrder: () => void
  onSyncOrderStatus: (status: OrderStatus) => void
}

export function DeliveryDetails({
  detail,
  delivery,
  currentUser,
  drivers,
  onUpdateDelivery,
  onPushActivity,
  onClose,
  onViewOrder,
  onSyncOrderStatus,
}: DeliveryDetailsProps) {
  const [completeOpen, setCompleteOpen] = useState(false)
  const [failOpen, setFailOpen] = useState(false)
  const [rescheduleOpen, setRescheduleOpen] = useState(false)
  const [assignOpen, setAssignOpen] = useState(false)

  const [completeNote, setCompleteNote] = useState("")
  const [completePhotos, setCompletePhotos] = useState<DeliveryProofAttachment[]>(
    delivery.proofPhotos,
  )

  const [failReason, setFailReason] = useState<FailureReason | "">("")
  const [failNote, setFailNote] = useState("")

  const [rescheduleDate, setRescheduleDate] = useState("")
  const [rescheduleWindow, setRescheduleWindow] = useState<TimeWindow | "">("")
  const [rescheduleNote, setRescheduleNote] = useState("")

  if (!detail) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-8 text-center">
        <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-dashed border-border bg-muted/40 text-muted-foreground">
          <Truck className="h-6 w-6" />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-foreground">Select a delivery</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Choose a delivery from the list to view details and manage status.
          </p>
        </div>
      </div>
    )
  }

  const phone = detail.mobileNumber || detail.customerPhone
  const assignedDriver = delivery.driverId
    ? drivers.find((d) => d.id === delivery.driverId) ?? null
    : null
  const badgeVariant = deliveryStatusBadgeVariant(delivery.status)

  const actor = {
    id: currentUser.id,
    name: currentUser.name,
    type: "staff" as const,
    role: currentUser.role,
  }

  const next = getPrimaryNextAction(delivery, currentUser)

  const handleOpenComplete = () => {
    setCompletePhotos(delivery.proofPhotos)
    setCompleteNote("")
    setCompleteOpen(true)
  }

  const handleAddCompletePhotos = (files: File[]) => {
    const remaining = DELIVERY_PROOF_MAX - completePhotos.length
    const toAdd = files.slice(0, Math.max(0, remaining))
    const now = new Date()
    const newPhotos: DeliveryProofAttachment[] = toAdd.map((f) => ({
      id: `proof-${uid()}`,
      type: "image",
      url: URL.createObjectURL(f),
      name: f.name,
      createdAt: now,
      actorId: currentUser.id,
      actorName: currentUser.name,
    }))
    setCompletePhotos((prev) => [...prev, ...newPhotos])
  }

  const handleRemoveCompletePhoto = (id: string) => {
    setCompletePhotos((prev) => prev.filter((p) => p.id !== id))
  }

  const handleConfirmComplete = () => {
    if (DELIVERY_CONFIG.requireDeliveryProof && delivery.proofPhotos.length === 0 && completePhotos.length === 0) {
      return
    }
    const now = new Date()
    onUpdateDelivery((draft) => {
      draft.status = "delivered"
      draft.deliveredAt = now
      draft.updatedAt = now
      draft.proofPhotos = completePhotos
      if (completeNote.trim()) {
        draft.notes = [...draft.notes, completeNote.trim()]
      }
    })
    onPushActivity({
      type: "delivery_completed",
      title: "Order delivered",
      description: `Delivered by ${currentUser.name}`,
      actor,
      metadata: { driverId: currentUser.driverId, total: detail.total },
      createdAt: now,
    })
    if (completePhotos.length > 0) {
      onPushActivity({
        type: "delivery_proof_added",
        title: "Delivery proof added",
        description: `${completePhotos.length} photos attached`,
        actor,
        metadata: { attachmentsCount: completePhotos.length },
        createdAt: now,
      })
    }
    if (completeNote.trim()) {
      onPushActivity({
        type: "delivery_note_added",
        title: "Delivery note added",
        description: completeNote.trim(),
        actor,
        createdAt: now,
      })
    }
    onSyncOrderStatus("Delivered")
    setCompleteOpen(false)
  }

  const handleOpenFail = () => {
    setFailReason("")
    setFailNote("")
    setFailOpen(true)
  }

  const handleConfirmFail = () => {
    if (!failReason) return
    const now = new Date()
    onUpdateDelivery((draft) => {
      draft.status = "failed"
      draft.failedAt = now
      draft.failedReason = failReason as FailureReason
      draft.failedNote = failNote.trim() || null
      draft.failedBy = currentUser.id
      draft.updatedAt = now
    })
    onPushActivity({
      type: "delivery_failed",
      title: "Delivery failed",
      description: [
        `Reason: ${failReason.replace(/_/g, " ")}`,
        failNote.trim() ? `\nNote: ${failNote.trim()}` : "",
      ]
        .filter(Boolean)
        .join(""),
      actor,
      metadata: { reason: failReason, note: failNote.trim() || null },
      createdAt: now,
    })
    setFailOpen(false)
  }

  const handleOpenReschedule = () => {
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    setRescheduleDate(tomorrow.toISOString().slice(0, 10))
    setRescheduleWindow("")
    setRescheduleNote("")
    setRescheduleOpen(true)
  }

  const handleConfirmReschedule = () => {
    if (!rescheduleDate) return
    const now = new Date()
    onUpdateDelivery((draft) => {
      draft.status = "rescheduled"
      draft.reschedule = {
        scheduledDate: rescheduleDate,
        scheduledWindow: (rescheduleWindow as TimeWindow) || undefined,
        note: rescheduleNote.trim() || undefined,
        at: now,
        by: currentUser.id,
      }
      draft.updatedAt = now
    })
    onPushActivity({
      type: "delivery_rescheduled",
      title: "Delivery rescheduled",
      description: [
        rescheduleDate,
        rescheduleWindow ? rescheduleWindow.replace("-", " – ") : "",
        rescheduleNote.trim() ? `\nNote: ${rescheduleNote.trim()}` : "",
      ]
        .filter(Boolean)
        .join(""),
      actor,
      metadata: {
        scheduledDate: rescheduleDate,
        scheduledWindow: rescheduleWindow || null,
        note: rescheduleNote.trim() || null,
      },
      createdAt: now,
    })
    setRescheduleOpen(false)
  }

  const handleAssign = (driverId: string) => {
    const now = new Date()
    const targetDriver = drivers.find((d) => d.id === driverId)
    onUpdateDelivery((draft) => {
      draft.driverId = driverId
      draft.status = "assigned"
      draft.assignedAt = now
      draft.updatedAt = now
    })
    onPushActivity({
      type: "delivery_assigned",
      title: "Delivery assigned",
      description: `Driver: ${targetDriver?.name ?? driverId}`,
      actor,
      metadata: { driverId, driverName: targetDriver?.name },
      createdAt: now,
    })
  }

  const handleTake = () => {
    const now = new Date()
    onUpdateDelivery((draft) => {
      draft.driverId = currentUser.driverId ?? null
      draft.status = "assigned"
      draft.assignedAt = now
      draft.updatedAt = now
    })
    onPushActivity({
      type: "delivery_taken",
      title: "Delivery taken",
      description: `Driver: ${currentUser.name}`,
      actor,
      metadata: { driverId: currentUser.driverId },
      createdAt: now,
    })
  }

  const handleStart = () => {
    const now = new Date()
    onUpdateDelivery((draft) => {
      draft.status = "in_transit"
      draft.startedAt = now
      draft.updatedAt = now
    })
    onPushActivity({
      type: "delivery_started",
      title: "Delivery started",
      description: `${currentUser.name} started delivery to ${delivery.zone ?? ""}`,
      actor,
      metadata: { driverId: currentUser.driverId, zone: delivery.zone, street: delivery.street },
      createdAt: now,
    })
  }

  const handleArrive = () => {
    const now = new Date()
    onUpdateDelivery((draft) => {
      draft.status = "arrived"
      draft.arrivedAt = now
      draft.updatedAt = now
    })
    onPushActivity({
      type: "delivery_arrived",
      title: "Driver arrived",
      description: [delivery.zone, delivery.street, delivery.buildingNumber ? `Building ${delivery.buildingNumber}` : ""]
        .filter(Boolean)
        .join(" · "),
      actor,
      metadata: { location: { zone: delivery.zone, street: delivery.street, building: delivery.buildingNumber } },
      createdAt: now,
    })
  }

  const orderNotesForDriver: OrderNote[] = (() => {
    const notes = (detail as unknown as { orderNotes?: OrderNote[] }).orderNotes ?? []
    const noteUser: NoteCurrentUser = {
      id: currentUser.id,
      name: currentUser.name,
      role: currentUser.role as any,
    }
    return notes.filter((n) => canViewOrderNote(n, noteUser))
  })()

  const deliveryActivity: OrderActivityEvent[] = (() => {
    const acts = (detail as unknown as { activity?: OrderActivityEvent[] }).activity ?? []
    return acts.filter((e) => DELIVERY_ACTIVITY_TYPES.includes(e.type)).slice(-8)
  })()

  const addressLines = [
    delivery.zone ? `Zone ${delivery.zone}` : null,
    delivery.street ?? null,
    delivery.buildingNumber ? `Building ${delivery.buildingNumber}` : null,
  ].filter(Boolean) as string[]

  const NextIcon = (() => {
    switch (next.id) {
      case "take": return Truck
      case "assign": return Truck
      case "start": return Truck
      case "arrived": return MapPin
      case "complete": return CheckCircle2
      case "reschedule": return Calendar
      default: return Truck
    }
  })()

  const completeDisabled = DELIVERY_CONFIG.requireDeliveryProof && delivery.proofPhotos.length === 0

  return (
    <div className="flex h-full min-h-0 w-full flex-col">
      <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-bold tabular-nums">
              {detail.orderNumber}
            </span>
            <Badge variant={badgeVariant as any} className="text-[11px] px-2 py-0">
              {DELIVERY_STATUS_LABELS[delivery.status]}
            </Badge>
          </div>
          <p className="mt-0.5 text-sm font-medium text-foreground truncate">
            {detail.customerName}
          </p>
          <p className="text-xs text-muted-foreground tabular-nums">{phone}</p>
          <p className="mt-0.5 text-xs text-muted-foreground truncate">
            {addressLines.join(" · ")}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onViewOrder}
            className="gap-1"
          >
            <FileText className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">View Order</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label="Close details"
            className="text-muted-foreground"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <DeliveryProgress delivery={delivery} className="px-4 pt-3 pb-2" />

      <div className="flex flex-1 min-h-0 flex-col md:grid md:grid-cols-5 md:gap-0">
        <div className="min-h-0 flex-1 overflow-y-auto md:col-span-3 md:border-r border-border pb-[120px] md:pb-4">
          <div className="space-y-3 p-4 md:space-y-4">
            <section>
              <h2 className="flex items-center gap-1.5 px-0.5 mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <MapPin className="h-3.5 w-3.5" />
                Delivery Address
              </h2>
              <div className="rounded-lg border border-border bg-muted/20 p-3 space-y-0.5">
                {addressLines.length > 0 ? (
                  addressLines.map((line) => (
                    <p key={line} className="text-sm text-foreground leading-relaxed">
                      {line}
                    </p>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground italic">No address specified</p>
                )}
                {assignedDriver && (
                  <>
                    <Separator className="my-2.5" />
                    <div className="flex items-center gap-2 pt-0.5">
                      <Avatar className="h-7 w-7">
                        <AvatarFallback className="text-[11px]">
                          {initialsFromName(assignedDriver.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="text-xs">
                        <div className="font-medium text-foreground">Assigned: {assignedDriver.name}</div>
                        {assignedDriver.phone && (
                          <div className="text-muted-foreground tabular-nums">{assignedDriver.phone}</div>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </section>

            <section>
              <h2 className="flex items-center justify-between px-0.5 mb-2">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <Package className="h-3.5 w-3.5" />
                  Order Items
                </span>
                <Badge variant="outline" className="text-[11px] tabular-nums">
                  {detail.itemsCount} items · QAR {detail.total.toFixed(2)}
                </Badge>
              </h2>
              <Card className="shadow-none">
                <CardContent className="p-0">
                  <ScrollArea className="max-h-64 rounded-md">
                    <ul className="divide-y divide-border/60">
                      {detail.lines.map((l) => (
                        <li key={l.lineId} className="px-3 py-3 text-xs flex items-start gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-border bg-gradient-to-br from-emerald-50 to-emerald-100/60 dark:from-emerald-950/40 dark:to-emerald-900/20 text-emerald-700 dark:text-emerald-300">
                            <Leaf className="h-5 w-5" strokeWidth={1.75} aria-hidden />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-foreground text-[13px] leading-snug">
                              {l.productName}
                            </p>
                            <p className="mt-0.5 text-[11.5px] text-muted-foreground tabular-nums">
                              Qty {l.quantity} · QAR {l.unitPrice.toFixed(2)} each
                            </p>
                            {l.addons && l.addons.length > 0 ? (
                              <div className="mt-1.5 space-y-0.5">
                                {l.addons.map((a, i) => (
                                  <p key={i} className="text-[11px] text-muted-foreground">
                                    + {a.name}{a.price > 0 ? <span className="tabular-nums"> · QAR {a.price.toFixed(2)}</span> : null}
                                  </p>
                                ))}
                              </div>
                            ) : null}
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="font-semibold tabular-nums text-foreground">
                              QAR {l.lineTotal.toFixed(2)}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </ScrollArea>
                </CardContent>
              </Card>
            </section>

            {orderNotesForDriver.length > 0 ? (
              <section>
                <h2 className="flex items-center gap-1.5 px-0.5 mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <StickyNote className="h-3.5 w-3.5" />
                  Order Notes
                </h2>
                <div className="space-y-2">
                  {orderNotesForDriver.map((note) => (
                    <div
                      key={note.id}
                      className="rounded-lg border border-border/70 bg-muted/30 p-3"
                    >
                      <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                        <Badge variant="secondary" className="text-[10px] font-medium h-4">
                          {NOTE_TYPE_LABELS[note.type] ?? note.type}
                        </Badge>
                        <span className="text-[11px] font-medium text-foreground truncate">
                          {note.author.name}
                        </span>
                        <span className="text-[10.5px] text-muted-foreground tabular-nums ml-auto">
                          {new Date(note.createdAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })} · {new Date(note.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </span>
                      </div>
                      <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">
                        {note.title ? <span className="font-medium">{note.title} — </span> : null}
                        {note.content}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {deliveryActivity.length > 0 ? (
              <section>
                <h2 className="flex items-center gap-1.5 px-0.5 mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <Activity className="h-3.5 w-3.5" />
                  Delivery Activity
                </h2>
                <div className="rounded-lg border border-border bg-muted/10 divide-y divide-border/60">
                  {deliveryActivity.map((e) => (
                    <div key={e.id} className="px-3 py-2 flex items-start gap-2.5">
                      <div className={cn(
                        "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full",
                        e.type === "delivery_completed" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300" :
                        e.type === "delivery_failed" ? "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300" :
                        "bg-sidebar text-muted-foreground"
                      )}>
                        {e.type === "delivery_completed" && <CheckCircle2 className="h-3 w-3" />}
                        {e.type === "delivery_failed" && <AlertTriangle className="h-3 w-3" />}
                        {e.type !== "delivery_completed" && e.type !== "delivery_failed" && <div className="h-1.5 w-1.5 rounded-full bg-current" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[12px] font-medium text-foreground leading-snug">
                          {e.title}
                        </p>
                        {e.description && (
                          <p className="mt-0.5 text-[11px] text-muted-foreground leading-snug whitespace-pre-line line-clamp-2">
                            {e.description}
                          </p>
                        )}
                      </div>
                      <div className="text-[10.5px] text-muted-foreground tabular-nums shrink-0">
                        {new Date(e.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {delivery.proofPhotos.length > 0 ? (
              <section>
                <h2 className="flex items-center justify-between px-0.5 mb-2">
                  <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <ImageIcon className="h-3.5 w-3.5" />
                    Existing Proof
                  </span>
                  <span className="text-[11px] font-normal tabular-nums text-muted-foreground">
                    {delivery.proofPhotos.length} photos
                  </span>
                </h2>
                <div className="rounded-lg border border-border bg-muted/10 p-2.5">
                  <DeliveryProof photos={delivery.proofPhotos} max={DELIVERY_PROOF_MAX} />
                </div>
              </section>
            ) : null}

            {delivery.notes.length > 0 ? (
              <section>
                <h2 className="flex items-center gap-1.5 px-0.5 mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <StickyNote className="h-3.5 w-3.5" />
                  Delivery Notes
                </h2>
                <div className="space-y-2">
                  {delivery.notes.map((note, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-border/70 bg-muted/30 p-3"
                    >
                      <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">
                        {note}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {delivery.reschedule && (
              <div className="rounded-lg border border-amber-200/70 dark:border-amber-900/40 bg-amber-50/50 dark:bg-amber-950/20 p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                  <Calendar className="h-3.5 w-3.5" />
                  Rescheduled
                </div>
                <p className="text-sm text-amber-900 dark:text-amber-100">
                  {delivery.reschedule.scheduledDate}
                  {delivery.reschedule.scheduledWindow && (
                    <span className="ml-2 text-xs">
                      {delivery.reschedule.scheduledWindow.replace("-", " – ")}
                    </span>
                  )}
                </p>
                {delivery.reschedule.note && (
                  <p className="text-xs text-amber-700/80 dark:text-amber-200/80">
                    {delivery.reschedule.note}
                  </p>
                )}
              </div>
            )}

            {delivery.failedReason && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-destructive">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Failed · {delivery.failedReason.replace(/_/g, " ")}
                </div>
                {delivery.failedNote && (
                  <p className="text-xs text-destructive/90">{delivery.failedNote}</p>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="hidden md:flex min-h-0 flex-col md:col-span-2">
          <div className="md:sticky md:top-0 border-b border-border p-4 md:border-b-0 md:border-l md:h-screen md:overflow-y-auto">
            <DeliveryActionPanel
              detail={detail}
              delivery={delivery}
              currentUser={currentUser}
              onUpdateDelivery={onUpdateDelivery}
              onPushActivity={onPushActivity}
              onTake={handleTake}
              onAssignRequest={() => setAssignOpen(true)}
              onStart={handleStart}
              onArrive={handleArrive}
              onOpenComplete={handleOpenComplete}
              onOpenFail={handleOpenFail}
              onOpenReschedule={handleOpenReschedule}
            />
          </div>
        </div>
      </div>

      <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-background/95 backdrop-blur px-3 py-2.5 pb-[calc(10px+env(safe-area-inset-bottom))]">
        <div className="flex flex-col gap-2 max-w-[640px] mx-auto">
          {next.primary && next.id !== "none" ? (
            <Button
              type="button"
              size="lg"
              onClick={() => {
                switch (next.id) {
                  case "take": handleTake(); break
                  case "assign": setAssignOpen(true); break
                  case "start": handleStart(); break
                  case "arrived": handleArrive(); break
                  case "complete": handleOpenComplete(); break
                  case "reschedule": handleOpenReschedule(); break
                }
              }}
              className="w-full min-h-12 gap-2 text-[14px]"
              disabled={next.id === "complete" && completeDisabled}
            >
              <NextIcon className="h-4 w-4" />
              {next.label}
            </Button>
          ) : next.id === "none" && delivery.status === "delivered" ? (
            <div className="w-full rounded-md border border-emerald-200/70 dark:border-emerald-900/40 bg-emerald-50/60 dark:bg-emerald-950/20 px-3 py-2.5 text-center text-[13px] font-semibold text-emerald-700 dark:text-emerald-300">
              Delivery Completed
            </div>
          ) : null}
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="lg" className="flex-1 min-h-10" disabled={!phone} onClick={() => {
              if (phone) {
                const telUri = buildTelUri({ phone })
                if (telUri) window.location.href = telUri
              }
            }}>
              <span className="inline-flex items-center gap-1.5">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
                Call
              </span>
            </Button>
            <Button type="button" variant="outline" size="lg" className="flex-1 min-h-10" disabled={!phone} onClick={() => {
              if (phone) {
                const waUri = buildWhatsAppCustomerUri({ phone })
                if (waUri) window.open(waUri, "_blank", "noopener,noreferrer")
              }
            }}>
              <span className="inline-flex items-center gap-1.5">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
                WhatsApp
              </span>
            </Button>
            <Button type="button" variant="outline" size="lg" className="flex-1 min-h-10" onClick={() => {
              const url = buildLocationUrl({
                latitude: delivery.latitude, longitude: delivery.longitude,
                zone: delivery.zone, street: delivery.street, buildingNumber: delivery.buildingNumber,
              })
              window.open(url, "_blank", "noopener,noreferrer")
            }}>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4" />
                Maps
              </span>
            </Button>
          </div>
        </div>
      </div>

      <Dialog open={completeOpen} onOpenChange={setCompleteOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              Complete Delivery
            </DialogTitle>
            <DialogDescription>
              Confirm delivery for order <span className="font-mono font-medium">{detail.orderNumber}</span>.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Proof photos</Label>
              <DeliveryProof
                photos={completePhotos}
                editable
                onAdd={handleAddCompletePhotos}
                onRemove={handleRemoveCompletePhoto}
                max={DELIVERY_PROOF_MAX}
              />
              {completeDisabled && completePhotos.length === 0 && (
                <p className="text-[11px] text-destructive">
                  At least one proof photo is required.
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="complete-note">Delivery note (optional)</Label>
              <Textarea
                id="complete-note"
                placeholder="Handed to reception, gate code 1234…"
                value={completeNote}
                onChange={(e) => setCompleteNote(e.target.value)}
                rows={3}
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCompleteOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleConfirmComplete}
              disabled={completeDisabled && completePhotos.length === 0}
              className="gap-1.5"
            >
              <CheckCircle2 className="h-4 w-4" />
              Confirm Delivery
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={failOpen} onOpenChange={setFailOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              Report Failed Delivery
            </DialogTitle>
            <DialogDescription>
              Mark this delivery as failed and provide a reason.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="fail-reason">Failure reason</Label>
              <Select value={failReason} onValueChange={(v) => setFailReason(v as FailureReason)}>
                <SelectTrigger id="fail-reason">
                  <SelectValue placeholder="Select a reason…" />
                </SelectTrigger>
                <SelectContent>
                  {FAILURE_REASON_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="fail-note">Additional note</Label>
              <Textarea
                id="fail-note"
                placeholder="Customer was not at the address…"
                value={failNote}
                onChange={(e) => setFailNote(e.target.value)}
                rows={3}
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setFailOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={!failReason}
              onClick={handleConfirmFail}
              className="gap-1.5"
            >
              <AlertTriangle className="h-4 w-4" />
              Confirm Fail
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={rescheduleOpen} onOpenChange={setRescheduleOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5" />
              Reschedule Delivery
            </DialogTitle>
            <DialogDescription>
              Pick a new date and preferred time window.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="resched-date">Date</Label>
                <Input
                  id="resched-date"
                  type="date"
                  value={rescheduleDate}
                  onChange={(e) => setRescheduleDate(e.target.value)}
                  min={new Date().toISOString().slice(0, 10)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="resched-window">Time window</Label>
                <Select
                  value={rescheduleWindow}
                  onValueChange={(v) => setRescheduleWindow(v as TimeWindow)}
                >
                  <SelectTrigger id="resched-window">
                    <SelectValue placeholder="Any time" />
                  </SelectTrigger>
                  <SelectContent>
                    {TIME_WINDOW_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="resched-note">Note (optional)</Label>
              <Textarea
                id="resched-note"
                placeholder="Customer requested morning delivery…"
                value={rescheduleNote}
                onChange={(e) => setRescheduleNote(e.target.value)}
                rows={2}
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRescheduleOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!rescheduleDate}
              onClick={handleConfirmReschedule}
              className="gap-1.5"
            >
              <Calendar className="h-4 w-4" />
              Reschedule
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DeliveryDriverSelector
        open={assignOpen}
        onOpenChange={setAssignOpen}
        drivers={drivers}
        currentDriverId={delivery.driverId}
        orderNumber={detail.orderNumber}
        onAssign={handleAssign}
      />
    </div>
  )
}

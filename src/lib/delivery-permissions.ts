import type { StaffRole, CurrentUser } from "@/lib/order-note-permissions"

export type DeliveryStatus =
  | "unassigned"
  | "assigned"
  | "picked_up"
  | "in_transit"
  | "arrived"
  | "delivered"
  | "failed"
  | "rescheduled"
  | "cancelled"

export const DELIVERY_STATUS_LABELS: Record<DeliveryStatus, string> = {
  unassigned: "Unassigned",
  assigned: "Assigned",
  picked_up: "Picked Up",
  in_transit: "In Transit",
  arrived: "Arrived",
  delivered: "Delivered",
  failed: "Failed",
  rescheduled: "Rescheduled",
  cancelled: "Cancelled",
}

export const DELIVERY_STATUS_OPTIONS: Array<{
  value: DeliveryStatus
  label: string
}> = [
  { value: "unassigned", label: "Unassigned" },
  { value: "assigned", label: "Assigned" },
  { value: "picked_up", label: "Picked Up" },
  { value: "in_transit", label: "In Transit" },
  { value: "arrived", label: "Arrived" },
  { value: "delivered", label: "Delivered" },
  { value: "failed", label: "Failed" },
  { value: "rescheduled", label: "Rescheduled" },
  { value: "cancelled", label: "Cancelled" },
]

export type FailureReason =
  | "customer_unavailable"
  | "wrong_address"
  | "customer_refused"
  | "unable_to_contact"
  | "access_problem"
  | "other"

export const FAILURE_REASON_OPTIONS: Array<{
  value: FailureReason
  label: string
}> = [
  { value: "customer_unavailable", label: "Customer unavailable" },
  { value: "wrong_address", label: "Wrong address" },
  { value: "customer_refused", label: "Customer refused" },
  { value: "unable_to_contact", label: "Unable to contact" },
  { value: "access_problem", label: "Access problem" },
  { value: "other", label: "Other" },
]

export type TimeWindow =
  | "8-10"
  | "10-12"
  | "12-14"
  | "14-16"
  | "16-18"
  | "18-20"

export const TIME_WINDOW_OPTIONS: Array<{
  value: TimeWindow
  label: string
}> = [
  { value: "8-10", label: "8:00 AM – 10:00 AM" },
  { value: "10-12", label: "10:00 AM – 12:00 PM" },
  { value: "12-14", label: "12:00 PM – 2:00 PM" },
  { value: "14-16", label: "2:00 PM – 4:00 PM" },
  { value: "16-18", label: "4:00 PM – 6:00 PM" },
  { value: "18-20", label: "6:00 PM – 8:00 PM" },
]

export interface Driver {
  id: string
  name: string
  role: Extract<StaffRole, "driver" | "admin" | "manager">
  phone?: string
}

export interface DeliveryProofAttachment {
  id: string
  type: "image" | "document"
  url: string
  name: string
  createdAt: Date
  actorId: string
  actorName: string
}

export interface DeliveryRescheduleInfo {
  scheduledDate: string
  scheduledTime?: string
  scheduledWindow?: TimeWindow
  note?: string
  at: Date
  by: string
}

export interface Delivery {
  id: string
  orderId: string

  status: DeliveryStatus

  driverId?: string | null
  assignedAt?: Date | null
  pickedUpAt?: Date | null
  startedAt?: Date | null
  arrivedAt?: Date | null
  deliveredAt?: Date | null

  zone: string
  street: string
  buildingNumber: string
  latitude?: number | null
  longitude?: number | null

  notes: string[]
  proofPhotos: DeliveryProofAttachment[]

  failedReason?: FailureReason | null
  failedNote?: string | null
  failedAt?: Date | null
  failedBy?: string | null

  reschedule?: DeliveryRescheduleInfo | null

  readyAt?: Date | null

  createdAt: Date
  updatedAt: Date
}

export const DELIVERY_PROOF_MAX = 10

export const DELIVERY_QUEUE_TABS = [
  { value: "ready", label: "Ready" },
  { value: "my", label: "My Deliveries" },
  { value: "in_progress", label: "In Progress" },
  { value: "completed", label: "Completed" },
  { value: "all", label: "All Deliveries" },
] as const

export type DeliveryQueueTab = (typeof DELIVERY_QUEUE_TABS)[number]["value"]

export interface DeliveryCurrentUser extends CurrentUser {
  driverId?: string
}

export function isDriverRole(role: StaffRole | undefined): boolean {
  return role === "driver"
}

export function isAdminOrManager(role: StaffRole | undefined): boolean {
  return role === "admin" || role === "manager"
}

// TODO:
// Django must be the source of truth for:
// - assignment
// - delivery status
// - permissions
// - timestamps
// - proof uploads
// - timeline/audit events
//
// Backend assignment must be atomic. Two drivers must never be
// able to claim the same delivery (SELECT ... FOR UPDATE / transaction
// or unique constraint on active assignment per orderId).
//
// Proof photos must be uploaded through Django and stored securely.
// Frontend object URLs are demo-only.
//
// Future feature: Delivery Batch / Route — un driver pourra prendre
// plusieurs orders d'une même zone et créer une route optimisée.

export function canTakeDelivery(
  _delivery: Pick<Delivery, "status" | "driverId">,
  currentUser: DeliveryCurrentUser | null | undefined
): boolean {
  if (!currentUser || !isDriverRole(currentUser.role)) return false
  if (!currentUser.driverId) return false
  return (
    _delivery.status === "unassigned" &&
    (_delivery.driverId == null || _delivery.driverId === "")
  )
}

export function canAssignDriver(
  _delivery: Pick<Delivery, "status">,
  currentUser: DeliveryCurrentUser | null | undefined
): boolean {
  if (!currentUser) return false
  if (isAdminOrManager(currentUser.role)) return true
  return false
}

export function canStartDelivery(
  delivery: Pick<Delivery, "status" | "driverId">,
  currentUser: DeliveryCurrentUser | null | undefined
): boolean {
  if (!currentUser) return false
  if (delivery.status !== "assigned" && delivery.status !== "picked_up") return false
  if (isAdminOrManager(currentUser.role)) return true
  if (
    isDriverRole(currentUser.role) &&
    currentUser.driverId &&
    delivery.driverId === currentUser.driverId
  ) {
    return true
  }
  return false
}

export function canMarkArrived(
  delivery: Pick<Delivery, "status" | "driverId">,
  currentUser: DeliveryCurrentUser | null | undefined
): boolean {
  if (!currentUser) return false
  if (delivery.status !== "in_transit") return false
  if (isAdminOrManager(currentUser.role)) return true
  if (
    isDriverRole(currentUser.role) &&
    currentUser.driverId &&
    delivery.driverId === currentUser.driverId
  ) {
    return true
  }
  return false
}

export function canCompleteDelivery(
  delivery: Pick<Delivery, "status" | "driverId">,
  currentUser: DeliveryCurrentUser | null | undefined
): boolean {
  if (!currentUser) return false
  if (delivery.status !== "arrived" && delivery.status !== "in_transit") return false
  if (isAdminOrManager(currentUser.role)) return true
  if (
    isDriverRole(currentUser.role) &&
    currentUser.driverId &&
    delivery.driverId === currentUser.driverId
  ) {
    return true
  }
  return false
}

export function canFailDelivery(
  delivery: Pick<Delivery, "status" | "driverId">,
  currentUser: DeliveryCurrentUser | null | undefined
): boolean {
  if (!currentUser) return false
  if (
    delivery.status === "delivered" ||
    delivery.status === "cancelled"
  ) {
    return false
  }
  if (delivery.status === "unassigned") {
    return isAdminOrManager(currentUser.role)
  }
  if (isAdminOrManager(currentUser.role)) return true
  if (
    isDriverRole(currentUser.role) &&
    currentUser.driverId &&
    delivery.driverId === currentUser.driverId
  ) {
    return true
  }
  return false
}

export function canRescheduleDelivery(
  delivery: Pick<Delivery, "status" | "driverId">,
  currentUser: DeliveryCurrentUser | null | undefined
): boolean {
  if (!currentUser) return false
  if (delivery.status === "delivered" || delivery.status === "cancelled") return false
  if (isAdminOrManager(currentUser.role)) return true
  if (
    isDriverRole(currentUser.role) &&
    currentUser.driverId &&
    delivery.driverId === currentUser.driverId
  ) {
    return delivery.status === "assigned" || delivery.status === "failed"
  }
  return false
}

export function canViewAllDeliveries(
  currentUser: DeliveryCurrentUser | null | undefined
): boolean {
  return isAdminOrManager(currentUser?.role)
}

export function deliveryStatusBadgeVariant(
  status: DeliveryStatus
): "default" | "secondary" | "outline" | "destructive" | "success" {
  switch (status) {
    case "delivered":
      return "success"
    case "failed":
    case "cancelled":
      return "destructive"
    case "in_transit":
    case "picked_up":
    case "arrived":
      return "default"
    case "unassigned":
      return "outline"
    case "assigned":
    case "rescheduled":
    default:
      return "secondary"
  }
}

export interface DemoDriversResult {
  drivers: Driver[]
  currentDriver: Driver | null
  currentAsDeliveryUser: DeliveryCurrentUser
}

export function getDemoDrivers(): DemoDriversResult {
  const drivers: Driver[] = [
    { id: "driver-ahmed", name: "Ahmed", role: "driver", phone: "55771001" },
    {
      id: "driver-mohammed",
      name: "Mohammed",
      role: "driver",
      phone: "55771002",
    },
    {
      id: "driver-youssef",
      name: "Youssef",
      role: "driver",
      phone: "55771003",
    },
  ]
  const currentDriver = drivers[0]
  const currentAsDeliveryUser: DeliveryCurrentUser = {
    id: currentDriver.id,
    name: currentDriver.name,
    role: currentDriver.role,
    driverId: currentDriver.id,
  }
  return { drivers, currentDriver, currentAsDeliveryUser }
}

export function formatWaitingTime(since: Date | undefined | null, now = new Date()): string {
  if (!since) return ""
  const diffMs = Math.max(0, now.getTime() - new Date(since).getTime())
  const mins = Math.floor(diffMs / 60000)
  if (mins < 60) return `Waiting ${mins} min`
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return `Waiting ${h}h${m ? " " + m + "m" : ""}`
}

export interface DeliveryLocationLinkOptions {
  latitude?: number | null
  longitude?: number | null
  zone?: string
  street?: string
  buildingNumber?: string
}

export function buildLocationUrl(opts: DeliveryLocationLinkOptions): string {
  if (opts.latitude != null && opts.longitude != null) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      `${opts.latitude},${opts.longitude}`
    )}`
  }
  const parts = [opts.zone, opts.street, opts.buildingNumber ? `Building ${opts.buildingNumber}` : "Qatar"]
    .filter(Boolean)
    .join(", ")
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(parts)}`
}

export interface CallCustomerOptions {
  phone?: string
}

export function buildTelUri(opts: CallCustomerOptions): string {
  return `tel:${(opts.phone || "").replace(/\s+/g, "")}`
}

export function buildWhatsAppCustomerUri(opts: CallCustomerOptions & { message?: string }): string {
  const phone = (opts.phone || "").replace(/\s+/g, "").replace(/^\+/, "")
  const text = encodeURIComponent(opts.message || "Hello from Nabat Delivery")
  return `https://wa.me/${phone}?text=${text}`
}

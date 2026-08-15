export type StaffRole =
  | "all_staff"
  | "sales"
  | "warehouse"
  | "driver"
  | "manager"
  | "admin"

export type NoteType =
  | "customer_request"
  | "delivery"
  | "order"
  | "warehouse"
  | "payment"
  | "internal"
  | "manager"
  | "other"

export type NoteAttachmentType = "image" | "document"

export interface NoteAttachment {
  id: string
  type: NoteAttachmentType
  url: string
  name: string
}

export interface ActivityAuthor {
  id: string
  name: string
  role: StaffRole
}

export interface OrderNote {
  id: string
  orderId: string
  type: NoteType
  title?: string | null
  content: string
  author: ActivityAuthor
  targetRoles: StaffRole[]
  attachments: NoteAttachment[]
  createdAt: Date
  updatedAt: Date
}

export interface CurrentUser {
  id: string
  name: string
  role: StaffRole
}

export const NOTE_TYPE_LABELS: Record<NoteType, string> = {
  customer_request: "Customer Request",
  delivery: "Delivery",
  order: "Product / Order",
  warehouse: "Warehouse",
  payment: "Payment",
  internal: "Internal",
  manager: "Manager",
  other: "Other",
}

export const NOTE_TYPE_OPTIONS: Array<{ value: NoteType; label: string }> = [
  { value: "customer_request", label: "Customer Request" },
  { value: "delivery", label: "Delivery" },
  { value: "order", label: "Product / Order" },
  { value: "warehouse", label: "Warehouse" },
  { value: "payment", label: "Payment" },
  { value: "internal", label: "Internal" },
  { value: "manager", label: "Manager" },
  { value: "other", label: "Other" },
]

export const STAFF_ROLE_LABELS: Record<StaffRole, string> = {
  all_staff: "All Staff",
  sales: "Sales",
  warehouse: "Warehouse",
  driver: "Driver",
  manager: "Manager",
  admin: "Admin",
}

export const STAFF_ROLE_OPTIONS: Array<{ value: Exclude<StaffRole, "all_staff">; label: string }> = [
  { value: "sales", label: "Sales" },
  { value: "warehouse", label: "Warehouse" },
  { value: "driver", label: "Driver" },
  { value: "manager", label: "Manager" },
]

export const NOTE_ATTACHMENTS_MAX = 10

export function isCustomerVisibleNote(note: OrderNote): boolean {
  if (note.targetRoles.includes("all_staff")) return false
  if (note.type === "internal") return false
  if (note.type === "warehouse") return false
  if (note.type === "manager") return false
  if (note.type === "payment") return false
  return note.type === "customer_request" || note.type === "delivery"
}

// TODO:
// Django backend must enforce note visibility and permissions.
// Frontend role filtering is UX only and must not be trusted
// as a security boundary. Internal/manager/warehouse notes must
// be stripped from customer payloads at the API layer before
// rendering invoices, WhatsApp messages or shared links.
export function canViewOrderNote(
  note: OrderNote,
  currentUser: CurrentUser | null | undefined
): boolean {
  if (!currentUser) {
    return note.targetRoles.includes("all_staff")
  }
  if (currentUser.role === "admin") return true
  if (note.targetRoles.includes("all_staff")) return true
  if (note.targetRoles.includes(currentUser.role)) return true
  if (note.author.id === currentUser.id) return true
  return false
}

export function canEditOrderNote(
  note: OrderNote,
  currentUser: CurrentUser | null | undefined
): boolean {
  if (!currentUser) return false
  if (currentUser.role === "admin") return true
  if (currentUser.role === "manager") return true
  if (note.author.id === currentUser.id) return true
  return false
}

export function canDeleteOrderNote(
  note: OrderNote,
  currentUser: CurrentUser | null | undefined
): boolean {
  return canEditOrderNote(note, currentUser)
}

export function noteTypeBadgeVariant(
  type: NoteType
): "default" | "secondary" | "outline" | "destructive" {
  switch (type) {
    case "customer_request":
      return "secondary"
    case "delivery":
      return "outline"
    case "warehouse":
      return "outline"
    case "manager":
      return "secondary"
    case "internal":
      return "outline"
    case "payment":
      return "secondary"
    default:
      return "outline"
  }
}

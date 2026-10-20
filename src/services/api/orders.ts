import type { DemoOrder, OrderStatus } from "@/data/demo-orders"
import { ORDER_STATUSES } from "@/data/demo-orders"
import type {
  OrderPaymentVerification,
  PaymentMethod,
  OrderCreatedBy,
  PaymentVerifier,
  PaymentProof,
  PaymentStatus,
} from "@/data/demo-orders"
import {
  buildDemoOrderActivity,
  buildDemoOrderDetail,
  type DemoOrderDetail,
  type OrderActivityEvent,
} from "@/data/demo-order-details"
import { demoOrders as fallbackOrders } from "@/data/demo-orders"
import type { Delivery } from "@/lib/delivery-permissions"
import {
  apiFetch,
  USE_BACKEND_API,
  fallbackWarn,
  isPaginated,
  buildUrl as clientBuildUrl,
} from "./client"
import type {
  ApiCreateOrderItem,
  ApiCreateOrderRequest,
  ApiOrderAddonRaw,
  ApiOrderDetailRaw,
  ApiOrderItemRaw,
  ApiOrderStatus,
  ApiOrderSummary,
  ApiTimelineEventRaw,
  ApiOrderPaymentVerification,
  ApiCreatedBy,
  ApiPaymentVerifier,
  ApiPaymentProof,
} from "./types"
import { textFromLocalized as safeText } from "./products"

function resolveMediaUrl(url: unknown): string | null {
  if (url == null) return null
  const s = typeof url === "string" ? url.trim() : String(url).trim()
  if (!s) return null
  if (s.startsWith("http://") || s.startsWith("https://") || s.startsWith("data:") || s.startsWith("blob:")) {
    return s
  }
  const VITE_API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "https://nabat.online"
  const base = String(VITE_API_BASE_URL ?? "").replace(/\/+$/, "")
  if (!base) return s.startsWith("/") ? s : `/${s}`
  return s.startsWith("/") ? `${base}${s}` : `${base}/${s}`
}

export function resolveOrderItemImage(item: unknown): string | null {
  if (!item || typeof item !== "object") return null
  const it = item as Record<string, unknown>
  const product = it.product && typeof it.product === "object" ? (it.product as Record<string, unknown>) : null
  const candidates = [
    it.imageWebp,
    it.image_webp,
    it.image,
    it.thumbnail,
    it.cover_image,
    product?.image_webp,
    product?.imageWebp,
    product?.image,
    product?.thumbnail,
    product?.cover_image,
  ]
  for (const raw of candidates) {
    const resolved = resolveMediaUrl(raw)
    if (resolved) return resolved
  }
  return null
}

export const resolveAddonImage = resolveOrderItemImage

const BACKEND_TO_FRONTEND_STATUS: Record<ApiOrderStatus | string, OrderStatus> = {
  new_order: "New",
  pending: "Confirmed",
  processing: "Preparing",
  preparing: "Preparing",
  shipping: "Out for Delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
  refunded: "Cancelled",
}

function statusFromBackend(status: string | null | undefined): OrderStatus {
  if (!status) return "New"
  const mapped = BACKEND_TO_FRONTEND_STATUS[status]
  if (mapped) return mapped
  const match = ORDER_STATUSES.find(
    (s) => s.toLowerCase() === status.toLowerCase().replace(/_/g, " ")
  )
  return match ?? "New"
}

function toDate(v: string | number | Date | null | undefined, fallback?: Date): Date {
  if (v == null) return fallback ?? new Date()
  if (v instanceof Date) return v
  const d = new Date(v as string | number)
  return Number.isNaN(d.getTime()) ? (fallback ?? new Date()) : d
}

function toNumber(v: string | number | null | undefined, fallback = 0): number {
  if (v == null || v === "") return fallback
  if (typeof v === "number") return v
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

function tryParseJson<T>(v: unknown, fallback: T): T {
  if (v == null) return fallback
  if (typeof v !== "string") return v as unknown as T
  if (!v.length) return fallback
  const trimmed = v.trim()
  if (!trimmed) return fallback
  const first = trimmed[0]
  if (first !== "{" && first !== "[" && first !== '"' && !/^-?\d/.test(trimmed)) {
    return fallback as T
  }
  try {
    return JSON.parse(trimmed) as T
  } catch {
    return fallback
  }
}

function parseCustomerString(
  raw: ApiOrderDetailRaw
): { name: string; phone: string; email: string | null } {
  const fromField = (v: unknown): { name?: string; phone?: string; email?: string | null } | null => {
    if (!v) return null
    if (typeof v === "object") {
      const obj = v as Record<string, unknown>
      return {
        name: safeText(obj.name ?? obj.customerName ?? obj.customer_name ?? ""),
        phone: String(obj.phone ?? obj.mobile ?? obj.customerPhone ?? obj.customer_phone ?? ""),
        email: (obj.email as string | null) ?? null,
      }
    }
    return null
  }
  const obj = fromField(tryParseJson<unknown>(raw.customer ?? null, null))
  if (obj) {
    return {
      name: obj.name || safeText(raw.customerName || raw.customer_name || "", "Customer"),
      phone:
        obj.phone || raw.customerPhone || raw.customer_phone || raw.mobileNumber || raw.mobile_number || "",
      email: obj.email || raw.email || null,
    }
  }
  return {
    name: safeText(raw.customerName || raw.customer_name || (typeof raw.customer === "string" ? raw.customer : "") || "Customer", "Customer"),
    phone:
      raw.customerPhone || raw.customer_phone || raw.mobileNumber || raw.mobile_number || "",
    email: raw.email || null,
  }
}

function parseAddress(
  raw: ApiOrderDetailRaw
): { zone: string | null; street: string | null; building: string | null; lat: number | null; lng: number | null; label: string | null } {
  let zone = raw.zone ?? raw.address_zone ?? null
  let street = raw.street ?? raw.address_street ?? null
  let building = raw.buildingNumber ?? raw.building_number ?? raw.address_building ?? null
  let lat: number | null = raw.latitude ?? raw.lat ?? null
  let lng: number | null = raw.longitude ?? raw.lng ?? null
  let label: string | null = null
  const parsed = tryParseJson<Record<string, unknown> | null>(raw.address ?? null, null)
  if (parsed && typeof parsed === "object") {
    zone = (parsed.zone as string | undefined) ?? zone
    street = (parsed.street as string | undefined) ?? street
    building =
      (parsed.buildingNumber as string | undefined) ??
      (parsed.building_number as string | undefined) ??
      (parsed.building as string | undefined) ??
      building
    const loc = parsed.location
    if (loc && typeof loc === "object") {
      const l = loc as Record<string, unknown>
      lat = (l.latitude as number | undefined) ?? (l.lat as number | undefined) ?? lat
      lng = (l.longitude as number | undefined) ?? (l.lng as number | undefined) ?? lng
      label = (l.label as string | undefined) ?? label
    }
  }
  return { zone, street, building, lat, lng, label }
}

function parseLines(
  raw: ApiOrderDetailRaw
): Array<{
  lineId: string
  productId: string
  productName: string
  unitPrice: number
  quantity: number
  addons: Array<{
    id?: string
    productId: string
    productName: string
    price: number
    quantity: number
    imageUrl: string | null
  }>
  lineTotal: number
  imageUrl: string | null
}> {
  const candidates: unknown =
    raw.lines ?? raw.items ?? raw.order_items ?? "[]"
  const arr: unknown[] = tryParseJson<unknown[]>(candidates, [])
  if (!Array.isArray(arr)) return []
  return arr
    .map((entry, idx) => {
      if (!entry || typeof entry !== "object") return null
      const it = entry as ApiOrderItemRaw & Record<string, unknown>
      const productId = String(it.productId ?? it.product_id ?? `item-${idx}`)
      const productName =
        safeText(
          it.productName ?? it.product_name ?? it.name ?? it.name_en ?? it.name_ar ?? null,
          `Item ${idx + 1}`
        )
      const unitPrice = toNumber(it.unitPrice ?? it.unit_price ?? it.price, 0)
      const quantity = toNumber(it.quantity ?? it.qty, 1)
      const addonsRaw: unknown[] = tryParseJson<unknown[]>(
        it.addons ?? [],
        []
      )
      const addons = Array.isArray(addonsRaw)
        ? addonsRaw.map((aRaw, aidx) => {
            const a = aRaw as ApiOrderAddonRaw & Record<string, unknown>
            const aName = safeText(
              a.productName ?? a.product_name ?? a.name ?? a.name_en ?? a.name_ar ?? null,
              `Add-on ${aidx + 1}`
            )
            if (aName === `Add-on ${aidx + 1}` && a) {
              console.warn("[OrderDetail] invalid addon (localized missing)", a)
            }
            return {
              id: String(a.id ?? `addon-${idx}-${aidx}`),
              productId: String(a.productId ?? a.product_id ?? `addon-product-${aidx}`),
              productName: aName,
              price: toNumber(a.price ?? a.unit_price, 0),
              quantity: toNumber(a.quantity ?? 1, 1),
              imageUrl: resolveAddonImage(a),
            }
          })
        : []
      const lineTotal = toNumber(
        it.lineTotal ?? it.line_total ?? it.subtotal ?? unitPrice * quantity,
        unitPrice * quantity
      )
      return {
        lineId: String(it.id ?? `l-api-${idx}`),
        productId,
        productName,
        unitPrice,
        quantity,
        addons,
        lineTotal,
        imageUrl: resolveOrderItemImage(it),
      }
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
}

function parseTotals(raw: ApiOrderDetailRaw): {
  subtotal: number
  discountPercentage: number
  discountAmount: number
  deliveryFee: number
  tax: number
  grandTotal: number
} {
  const parsed = tryParseJson<Record<string, unknown> | null>(raw.totals ?? null, null)
  const pick = (keys: (keyof ApiOrderDetailRaw)[]): number => {
    for (const k of keys) {
      const v = (raw as any)[k]
      if (v != null && v !== "") return toNumber(v, 0)
    }
    if (parsed) {
      for (const k of keys) {
        const key = k as string
        const snake = key.replace(/_([a-z])/g, (_m, g) => g.toUpperCase())
        const pv = (parsed as any)[key] ?? (parsed as any)[snake]
        if (pv != null && pv !== "") return toNumber(pv, 0)
      }
    }
    return 0
  }
  const subtotal = pick(["subtotal", "subtotal_amount"])
  const discountPercentage = toNumber(
    raw.discountPercentage ?? raw.discount_percentage ?? (parsed?.discountPercentage as number | undefined) ?? (parsed?.discount_percentage as number | undefined),
    0
  )
  const discountAmount = pick(["discountAmount", "discount_amount"])
  const deliveryFee = pick(["deliveryFee", "delivery_fee"])
  const tax = pick(["tax", "tax_amount"])
  const grandTotal = pick(["grandTotal", "grand_total"]) || Math.max(
    0,
    subtotal - discountAmount + deliveryFee + tax
  )
  return { subtotal, discountPercentage, discountAmount, deliveryFee, tax, grandTotal }
}

function parseTimelineEvents(
  raw: ApiOrderDetailRaw,
  orderId: string
): OrderActivityEvent[] {
  const source: unknown = raw.timeline ?? raw.activity ?? raw.events ?? "[]"
  const arr: unknown[] = tryParseJson<unknown[]>(source, [])
  if (!Array.isArray(arr)) return []
  const out: OrderActivityEvent[] = []
  for (const e of arr) {
    if (!e || typeof e !== "object") continue
    const evt = e as ApiTimelineEventRaw
    const type = (evt.type ?? evt.event_type ?? "order_updated") as OrderActivityEvent["type"]
    const title =
      evt.title ??
      (typeof type === "string"
        ? type.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase())
        : "Update")
    const description = evt.description ?? evt.message ?? ""
    const actor = evt.actor ?? evt.actor_name ?? null
    out.push({
      id: String(evt.id ?? `evt-api-${Math.random().toString(36).slice(2, 8)}`),
      orderId,
      type,
      title,
      description,
      actor: actor
        ? {
            name: String(actor),
            type: "staff" as const,
          }
        : null,
      metadata: evt.metadata ?? undefined,
      createdAt: toDate(evt.createdAt ?? evt.created_at ?? new Date()),
    })
  }
  return out
}

function parseDelivery(raw: ApiOrderDetailRaw, orderId: string): Delivery {
  const parsed = tryParseJson<Record<string, unknown> | null>(raw.delivery ?? null, null)
  const status =
    (parsed?.status as Delivery["status"] | undefined) ??
    (raw.status === "shipping" || raw.status === "Out for Delivery" ? "in_transit"
      : raw.status === "delivered" ? "delivered"
      : raw.status === "cancelled" ? "cancelled"
      : "unassigned")
  const addr = parseAddress(raw)
  return {
    id: (parsed?.id as string | undefined) ?? `del-${orderId}`,
    orderId,
    status,
    driverId: ((parsed?.driverId ?? parsed?.driver_id) as string | null | undefined) ?? null,
    assignedAt: toDate((parsed?.assignedAt ?? parsed?.assigned_at) as Date | string | number | null | undefined, null as unknown as Date) || null,
    pickedUpAt: toDate((parsed?.pickedUpAt ?? parsed?.picked_up_at) as Date | string | number | null | undefined, null as unknown as Date) || null,
    startedAt: toDate((parsed?.startedAt ?? parsed?.started_at) as Date | string | number | null | undefined, null as unknown as Date) || null,
    arrivedAt: toDate((parsed?.arrivedAt ?? parsed?.arrived_at) as Date | string | number | null | undefined, null as unknown as Date) || null,
    deliveredAt: toDate((parsed?.deliveredAt ?? parsed?.delivered_at) as Date | string | number | null | undefined, null as unknown as Date) || null,
    zone: addr.zone ?? "Zone",
    street: addr.street ?? "",
    buildingNumber: addr.building ?? "",
    latitude: addr.lat,
    longitude: addr.lng,
    notes: Array.isArray((parsed as any)?.notes) ? (parsed as any).notes : [],
    proofPhotos: Array.isArray((parsed as any)?.proofPhotos)
      ? (parsed as any).proofPhotos.map((p: Record<string, unknown>, i: number) => ({
          id: String(p.id ?? `proof-${orderId}-${i}`),
          type: (p.type as "image" | "document") ?? "image",
          url: String(p.url ?? ""),
          name: String(p.name ?? `proof-${i}.jpg`),
          createdAt: toDate((p.createdAt ?? p.created_at) as string | number | Date | null | undefined),
          actorId: String(p.actorId ?? p.actor_id ?? ""),
          actorName: String(p.actorName ?? p.actor_name ?? "Staff"),
        }))
      : [],
    failedReason: ((parsed as any)?.failedReason ?? (parsed as any)?.failed_reason ?? null) as Delivery["failedReason"],
    failedNote: ((parsed as any)?.failedNote ?? (parsed as any)?.failed_note ?? null) as string | null,
    failedAt: toDate((parsed as any)?.failedAt ?? (parsed as any)?.failed_at, null as unknown as Date) || null,
    failedBy: ((parsed as any)?.failedBy ?? (parsed as any)?.failed_by ?? null) as string | null,
    reschedule: (parsed as any)?.reschedule
      ? {
          scheduledDate: String((parsed as any).reschedule.scheduledDate ?? (parsed as any).reschedule.scheduled_date ?? ""),
          scheduledWindow: ((parsed as any).reschedule.scheduledWindow ?? (parsed as any).reschedule.scheduled_window) as any,
          note: String((parsed as any).reschedule.note ?? ""),
          at: toDate((parsed as any).reschedule.at),
          by: String((parsed as any).reschedule.by ?? "system"),
        }
      : null,
    readyAt: toDate((parsed as any)?.readyAt ?? (parsed as any)?.ready_at ?? raw.created_at, null as unknown as Date) || null,
    createdAt: toDate((parsed as any)?.createdAt ?? (parsed as any)?.created_at ?? raw.created_at),
    updatedAt: toDate((parsed as any)?.updatedAt ?? (parsed as any)?.updated_at ?? raw.updated_at),
  }
}

function mapCreatedBy(api: ApiCreatedBy | null | undefined): OrderCreatedBy | null {
  if (!api) return null
  return {
    id: String(api.id),
    name: String(api.name ?? "Staff"),
  }
}

function mapPaymentVerifier(api: ApiPaymentVerifier | null | undefined): PaymentVerifier | null {
  if (!api) return null
  return {
    id: String(api.id),
    name: String(api.name ?? "Staff"),
  }
}

function mapPaymentProof(api: ApiPaymentProof | null | undefined): PaymentProof | null {
  if (!api) return null
  return {
    name: String(api.name ?? ""),
    contentType: String(api.contentType ?? "application/octet-stream"),
    size: toNumber(api.size, 0),
    downloadUrl: String(api.downloadUrl ?? ""),
  }
}

function mapPaymentVerification(
  api: ApiOrderPaymentVerification | null | undefined
): OrderPaymentVerification | null {
  if (!api) return null
  return {
    id: String(api.id),
    status: String(api.status ?? "pending"),
    paymentMethod: (api.paymentMethod ?? "cash") as PaymentMethod,
    amountReceived: toNumber(api.amountReceived, 0),
    currency: String(api.currency ?? "QAR"),
    reference: api.reference ? String(api.reference) : null,
    note: api.note ? String(api.note) : null,
    proof: mapPaymentProof(api.proof),
    verifiedBy: mapPaymentVerifier(api.verifiedBy),
    verifiedAt: api.verifiedAt ? toDate(api.verifiedAt, null as unknown as Date) || null : null,
    createdAt: toDate(api.createdAt),
  }
}

function derivePaymentStatus(
  rawPaymentStatus: string | null | undefined,
  _paymentVerified: boolean | null | undefined,
  _paymentVerification: OrderPaymentVerification | null
): PaymentStatus {
  if (rawPaymentStatus === "verified") return "verified"
  if (rawPaymentStatus === "approved") return "verified"
  if (rawPaymentStatus === "paid") return "paid"
  if (rawPaymentStatus === "partially_paid") return "partially_paid"
  if (rawPaymentStatus === "pending") return "pending"
  if (rawPaymentStatus === "unpaid" || rawPaymentStatus == null) return "unpaid"
  return rawPaymentStatus as PaymentStatus
}

export function isPaymentVerificationApproved(
  v: OrderPaymentVerification | null | undefined
): boolean {
  if (!v) return false
  const s = String(v.status ?? "").toLowerCase()
  return s === "approved" || s === "verified"
}

export function buildPaymentProofUrl(orderId: string): string {
  const numericMatch = /(\d+)/.exec(String(orderId || ""))
  const numericId = numericMatch ? numericMatch[1] : String(orderId || "0")
  return clientBuildUrl(`/saas/orders/${encodeURIComponent(numericId)}/payment-verification/proof/`)
}

export interface VerifyPaymentInput {
  orderId: string
  paymentMethod: PaymentMethod
  amountReceived: number
  reference?: string | null
  note?: string | null
  proofFile: File | null
  password: string
}

export interface VerifyPaymentResult {
  ok: boolean
  verification: OrderPaymentVerification | null
  /**
   * Canonical payment status returned by the backend, when the verification
   * response includes it. Used to reconcile the order without inventing a
   * local status. `undefined` when the backend did not include one.
   */
  paymentStatus?: PaymentStatus | null
  error?: {
    code: string
    message: string
  }
  uncertain?: boolean
}

export class PaymentVerificationError extends Error {
  readonly code: string
  readonly rawBody: unknown
  readonly uncertain: boolean
  constructor(code: string, message: string, rawBody?: unknown, uncertain = false) {
    super(message)
    this.name = "PaymentVerificationError"
    this.code = code
    this.rawBody = rawBody
    this.uncertain = uncertain
  }
}

export async function verifyOrderPayment(
  input: VerifyPaymentInput
): Promise<VerifyPaymentResult> {
  if (!USE_BACKEND_API) {
    throw new PaymentVerificationError(
      "BACKEND_DISABLED",
      "Backend API is disabled (VITE_USE_BACKEND_API=false). Cannot verify payment."
    )
  }
  const numericMatch = /(\d+)/.exec(String(input.orderId || ""))
  const numericId = numericMatch ? numericMatch[1] : String(input.orderId || "0")

  const form = new FormData()
  form.append("paymentMethod", input.paymentMethod)
  form.append("amountReceived", String(input.amountReceived))
  if (input.reference) form.append("reference", String(input.reference))
  if (input.note) form.append("note", String(input.note))
  if (input.proofFile) form.append("proofFile", input.proofFile)
  form.append("password", input.password)

  let respRaw: unknown
  let httpStatus: number | null = null
  try {
    respRaw = await apiFetch<unknown>(
      `/saas/orders/${encodeURIComponent(numericId)}/payment-verification/`,
      {
        method: "POST",
        body: form as any,
        skipJsonContentType: true,
      }
    )
  } catch (err) {
    const anyErr = err as any
    httpStatus = Number(anyErr?.status ?? 0) || null
    const body = anyErr?.responseBody
    const code = extractPaymentErrorCode(body, httpStatus)
    const message = code === "INVALID_PASSWORD"
      ? "Incorrect password. Payment was not validated."
      : code === "PAYMENT_ALREADY_VERIFIED"
      ? "Payment has already been verified."
      : code === "PAYMENT_PROOF_REQUIRED"
      ? "Payment proof is required for manual payment methods."
      : anyErr?.message || "Payment verification failed."
    const networkIssue = !httpStatus || httpStatus === 0
    const uncertain =
      networkIssue ||
      (httpStatus != null && httpStatus >= 500) ||
      code === "UNKNOWN"
    throw new PaymentVerificationError(code, message, body, uncertain)
  }

  let verification: OrderPaymentVerification | null = null
  let paymentStatus: PaymentStatus | null | undefined
  try {
    if (respRaw && typeof respRaw === "object") {
      const anyResp = respRaw as Record<string, unknown>
      const candidate =
        (anyResp.paymentVerification as ApiOrderPaymentVerification) ??
        (anyResp.verification as ApiOrderPaymentVerification) ??
        (anyResp.data as ApiOrderPaymentVerification) ??
        (respRaw as unknown as ApiOrderPaymentVerification)
      verification = mapPaymentVerification(candidate)
      const rawStatus = readBackendPaymentStatus(anyResp)
      if (rawStatus !== undefined) {
        paymentStatus = derivePaymentStatus(rawStatus, null, null)
      }
    }
  } catch (_) {
    verification = null
  }
  return { ok: true, verification, paymentStatus }
}

/**
 * Read the canonical payment status from a raw backend response object,
 * checking common nesting/shape variants. Returns `undefined` when the
 * backend did not expose one (so callers can avoid inventing a local value).
 */
function readBackendPaymentStatus(body: Record<string, unknown>): string | undefined {
  const nested =
    body.order && typeof body.order === "object"
      ? (body.order as Record<string, unknown>)
      : null
  const candidates: unknown[] = [
    body.paymentStatus,
    body.payment_status,
    nested?.paymentStatus,
    nested?.payment_status,
  ]
  if (body.data && typeof body.data === "object") {
    const d = body.data as Record<string, unknown>
    candidates.push(d.paymentStatus, d.payment_status)
  }
  for (const c of candidates) {
    if (typeof c === "string" && c.trim().length > 0) return c.trim()
  }
  return undefined
}

function extractPaymentErrorCode(body: unknown, status: number | null): string {
  if (!body || typeof body !== "object") {
    if (status === 403) return "PERMISSION_DENIED"
    if (status === 404) return "ORDER_NOT_FOUND"
    if (status === 400) return "INVALID_REQUEST"
    return "UNKNOWN"
  }
  const o = body as Record<string, unknown>
  const candidates: unknown[] = [o.code, (o.error as any)?.code, (o.detail as any)?.code, o.detail]
  for (const raw of candidates) {
    if (typeof raw !== "string") continue
    const upper = raw.toUpperCase()
    if (upper.includes("INVALID_PASSWORD") || upper.includes("INCORRECT_PASSWORD") || upper.includes("PASSWORD"))
      return "INVALID_PASSWORD"
    if (upper.includes("ALREADY_VERIFIED") || upper.includes("PAYMENT_ALREADY"))
      return "PAYMENT_ALREADY_VERIFIED"
    if (upper.includes("PROOF_REQUIRED") || upper.includes("PROOF") && upper.includes("REQUIRED"))
      return "PAYMENT_PROOF_REQUIRED"
    if (upper.includes("PERMISSION") || upper.includes("FORBIDDEN"))
      return "PERMISSION_DENIED"
    if (upper.includes("NOT_FOUND")) return "ORDER_NOT_FOUND"
    if (upper.includes("INVALID_PAYMENT_METHOD")) return "INVALID_PAYMENT_METHOD"
    if (upper.includes("FILE") && upper.includes("LARGE")) return "FILE_TOO_LARGE"
    if (upper.includes("FILE") && upper.includes("TYPE")) return "INVALID_FILE"
    if (upper.includes("INVALID_FILE")) return "INVALID_FILE"
  }
  if (status === 403) return "PERMISSION_DENIED"
  if (status === 404) return "ORDER_NOT_FOUND"
  return "UNKNOWN"
}

export type SendInvoiceDestination = "order" | "custom"

export interface SendInvoiceInput {
  orderId: string
  destination: SendInvoiceDestination
  /** Required when destination === "custom". Ignored for "order". */
  phone?: string | null
}

export interface SendInvoiceResult {
  ok: boolean
  orderId: string | null
  orderNumber: string | null
  destination: SendInvoiceDestination | string | null
  /** Backend-masked destination, e.g. "+974 **** 1234". */
  maskedPhone: string | null
  /** Canonical payment status returned by the backend, if present. */
  paymentStatus: PaymentStatus | null
  sentAt: Date | null
  sentBy: string | null
}

export class SendInvoiceError extends Error {
  readonly code: string
  readonly status: number
  readonly rawBody: unknown
  readonly uncertain: boolean
  constructor(
    code: string,
    message: string,
    status: number,
    rawBody?: unknown,
    uncertain = false
  ) {
    super(message)
    this.name = "SendInvoiceError"
    this.code = code
    this.status = status
    this.rawBody = rawBody
    this.uncertain = uncertain
  }
}

function extractSendInvoiceErrorCode(body: unknown, status: number): string {
  if (!body || typeof body !== "object") {
    if (status === 403) return "PERMISSION_DENIED"
    if (status === 404) return "ORDER_NOT_FOUND"
    if (status === 400) return "INVALID_REQUEST"
    if (status === 0) return "NETWORK_ERROR"
    return "UNKNOWN"
  }
  const o = body as Record<string, unknown>
  const candidates: unknown[] = [o.code, (o.error as any)?.code, (o.detail as any)?.code, o.detail]
  for (const raw of candidates) {
    if (typeof raw !== "string") continue
    const upper = raw.toUpperCase()
    if (upper.includes("PHONE") && (upper.includes("INVALID") || upper.includes("MALFORMED")))
      return "INVALID_PHONE"
    if (upper.includes("INVALID_PHONE") || upper.includes("PHONE_INVALID")) return "INVALID_PHONE"
    if (upper.includes("NOT_FOUND")) return "ORDER_NOT_FOUND"
    if (upper.includes("PERMISSION") || upper.includes("FORBIDDEN")) return "PERMISSION_DENIED"
    if (upper.includes("INVALID") || upper.includes("REQUIRED") || upper.includes("BAD_REQUEST"))
      return "INVALID_REQUEST"
  }
  if (status === 403) return "PERMISSION_DENIED"
  if (status === 404) return "ORDER_NOT_FOUND"
  if (status === 400) return "INVALID_REQUEST"
  return "UNKNOWN"
}

function sendInvoiceErrorMessage(code: string, fallback: string): string {
  switch (code) {
    case "INVALID_PHONE":
      return "Enter a valid WhatsApp number."
    case "ORDER_NOT_FOUND":
      return "Order not found. Refresh and try again."
    case "PERMISSION_DENIED":
      return "You are not allowed to send this invoice."
    case "INVALID_REQUEST":
      return "The invoice could not be sent. Please check the destination and try again."
    case "NETWORK_ERROR":
      return "Network problem. The invoice may or may not have been sent — refresh before retrying."
    default:
      return fallback || "Unable to send invoice. Please try again."
  }
}

function toNullableString(v: unknown): string | null {
  if (v === null || v === undefined) return null
  const s = typeof v === "string" ? v : String(v)
  const trimmed = s.trim()
  return trimmed.length > 0 ? trimmed : null
}

/**
 * Send an order invoice via the documented backend contract:
 *   POST /api/saas/orders/<order_id>/send-invoice/
 *   { "destination": "order" } | { "destination": "custom", "phone": "+974XXXXXXXX" }
 *
 * The backend remains the sole authority for phone normalization and for the
 * final WhatsApp delivery. This function performs no retries: one click = one POST.
 */
export async function sendOrderInvoice(input: SendInvoiceInput): Promise<SendInvoiceResult> {
  if (!USE_BACKEND_API) {
    throw new SendInvoiceError(
      "BACKEND_DISABLED",
      "Backend API is disabled (VITE_USE_BACKEND_API=false). Cannot send invoice.",
      0
    )
  }
  const numericMatch = /(\d+)/.exec(String(input.orderId || ""))
  const numericId = numericMatch ? numericMatch[1] : String(input.orderId || "0")

  const body: Record<string, string> =
    input.destination === "custom"
      ? { destination: "custom", phone: String(input.phone ?? "").trim() }
      : { destination: "order" }

  let respRaw: unknown
  try {
    respRaw = await apiFetch<unknown>(
      `/saas/orders/${encodeURIComponent(numericId)}/send-invoice/`,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: body as any,
      }
    )
  } catch (err) {
    const anyErr = err as any
    const status = Number(anyErr?.status ?? 0) || 0
    const raw = anyErr?.responseBody
    const code = extractSendInvoiceErrorCode(raw, status)
    const uncertain = status === 0 || status >= 500 || code === "UNKNOWN"
    throw new SendInvoiceError(
      code,
      sendInvoiceErrorMessage(code, anyErr?.message ?? ""),
      status,
      raw,
      uncertain
    )
  }

  const o = (respRaw && typeof respRaw === "object" ? respRaw : {}) as Record<string, unknown>
  const nested =
    o.data && typeof o.data === "object" ? (o.data as Record<string, unknown>) : o
  const pick = (key: string): unknown => nested[key] ?? o[key]

  if (o.ok === false) {
    const code = extractSendInvoiceErrorCode(respRaw, 400)
    throw new SendInvoiceError(code, sendInvoiceErrorMessage(code, ""), 400, respRaw, false)
  }

  const rawStatus = readBackendPaymentStatus(o)
  return {
    ok: true,
    orderId: toNullableString(pick("orderId") ?? pick("order_id")),
    orderNumber: toNullableString(pick("orderNumber") ?? pick("order_number")),
    destination: toNullableString(pick("destination")),
    maskedPhone: toNullableString(pick("maskedPhone") ?? pick("masked_phone")),
    paymentStatus: rawStatus !== undefined ? derivePaymentStatus(rawStatus, null, null) : null,
    sentAt: pick("sentAt") ?? pick("sent_at")
      ? toDate((pick("sentAt") ?? pick("sent_at")) as string, null as unknown as Date) || null
      : null,
    sentBy: toNullableString(pick("sentBy") ?? pick("sent_by")),
  }
}

export function mapApiOrderSummaryToWorkspaceOrder(api: ApiOrderSummary): DemoOrder {
  const createdBy = mapCreatedBy(api.createdBy)
  const summaryVerifiedBy = mapPaymentVerifier(api.paymentVerifiedBy)
  const verificationApproved =
    isPaymentVerificationApproved({
      status: api.paymentVerified ? "approved" : "pending",
      verifiedBy: summaryVerifiedBy,
    } as unknown as OrderPaymentVerification) && summaryVerifiedBy !== null
  const summaryPaymentVerification: DemoOrder["paymentVerification"] =
    summaryVerifiedBy && verificationApproved
      ? {
          id: `pay-verif-summary-${api.id}`,
          status: "approved",
          paymentMethod: (null as unknown) as PaymentMethod,
          amountReceived: toNumber(api.totalAmount ?? api.grandTotal, 0),
          reference: null,
          verifiedBy: summaryVerifiedBy,
          verifiedAt: api.paymentVerifiedAt
            ? toDate(api.paymentVerifiedAt, null as unknown as Date) || null
            : null,
          proof: null,
          createdAt: toDate(api.created_at),
        }
      : null
  const paymentVerified = summaryPaymentVerification != null
  const paymentStatus = derivePaymentStatus(
    api.paymentStatus,
    paymentVerified,
    summaryPaymentVerification
  )
  return {
    id: String(api.id),
    orderNumber: api.orderNumber || `NB-${api.id}`,
    customerName: api.customerName || "Customer",
    customerPhone: api.customerPhone ?? "",
    total: toNumber(api.totalAmount ?? api.grandTotal, 0),
    itemsCount: toNumber(api.itemsCount, 0),
    status: statusFromBackend(api.status),
    createdAt: toDate(api.created_at),
    createdBy,
    paymentVerified,
    paymentVerifiedAt: summaryPaymentVerification?.verifiedAt ?? null,
    paymentVerifiedBy: summaryPaymentVerification?.verifiedBy ?? null,
    paymentVerification: summaryPaymentVerification,
    paymentStatus,
  }
}

export function mapApiOrderDetailToWorkspaceOrderDetail(
  api: ApiOrderDetailRaw,
  summaryBase?: DemoOrder | null
): { detail: DemoOrderDetail; activity: OrderActivityEvent[] } {
  const id = String(api.id)
  const orderNumber =
    api.orderNumber ?? api.order_number ?? (summaryBase?.orderNumber || `NB-${api.id}`)
  const status = statusFromBackend(api.status ?? summaryBase?.status ?? "New")
  const customer = parseCustomerString(api)
  const totals = parseTotals(api)
  const addr = parseAddress(api)
  const lines = parseLines(api).map((l) => ({
    lineId: l.lineId,
    productId: l.productId,
    productName: l.productName,
    unitPrice: l.unitPrice,
    quantity: l.quantity,
    addons: l.addons.map((a) => ({
      productId: a.productId,
      productName: a.productName,
      price: a.price,
      imagePrompt: "",
      quantity: Math.max(1, a.quantity || 1),
      imageUrl: a.imageUrl,
    })),
    lineTotal: l.lineTotal,
    imageUrl: l.imageUrl,
  }))
  const createdAt = toDate(api.createdAt ?? api.created_at ?? summaryBase?.createdAt ?? new Date())
  const updatedAt = toDate(api.updatedAt ?? api.updated_at ?? createdAt)
  const createdBy = mapCreatedBy(api.createdBy) ?? summaryBase?.createdBy ?? null
  const paymentVerification = mapPaymentVerification(api.paymentVerification)
  const verificationApproved = isPaymentVerificationApproved(paymentVerification)
  const paymentVerified = verificationApproved
  const paymentStatus = derivePaymentStatus(
    api.paymentStatus ?? api.payment_status ?? summaryBase?.paymentStatus,
    paymentVerified,
    paymentVerification
  )
  const paymentMethod = (paymentVerification?.paymentMethod ??
    summaryBase?.paymentMethod ??
    null) as PaymentMethod | null
  const summaryOrder: DemoOrder = summaryBase ?? {
    id,
    orderNumber,
    customerName: customer.name,
    customerPhone: customer.phone,
    total: totals.grandTotal,
    itemsCount: lines.reduce((s, l) => s + l.quantity, 0),
    status,
    createdAt,
    createdBy,
    paymentVerified,
    paymentStatus,
    paymentMethod,
    paymentVerifiedBy: paymentVerification?.verifiedBy ?? null,
    paymentVerifiedAt: paymentVerification?.verifiedAt ?? null,
  }
  const timeline = parseTimelineEvents(api, id)
  const delivery = parseDelivery(api, id)
  const detail: DemoOrderDetail = {
    ...summaryOrder,
    id,
    orderNumber,
    customerName: customer.name,
    customerPhone: customer.phone,
    mobileNumber: customer.phone,
    address: {
      zone: addr.zone,
      street: addr.street,
      buildingNumber: addr.building,
      location:
        addr.lat != null && addr.lng != null
          ? {
              latitude: addr.lat,
              longitude: addr.lng,
              locationLabel: addr.label ?? null,
            }
          : null,
    },
    lines,
    subtotal: totals.subtotal,
    discountPercentage: totals.discountPercentage,
    discountAmount: totals.discountAmount,
    orderNotes: [],
    delivery,
    status,
    total: totals.grandTotal,
    itemsCount: lines.reduce((s, l) => s + l.quantity, 0),
    createdAt,
    updatedAt,
    createdBy,
    paymentVerified,
    paymentVerification,
    paymentStatus,
    paymentMethod,
    paymentVerifiedBy: paymentVerification?.verifiedBy ?? summaryBase?.paymentVerifiedBy ?? null,
    paymentVerifiedAt: paymentVerification?.verifiedAt ?? summaryBase?.paymentVerifiedAt ?? null,
  }
  return { detail, activity: timeline }
}

export async function fetchOrdersList(
  params: {
    search?: string
    page?: number
    page_size?: number
    status?: string
  } = {},
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void
): Promise<DemoOrder[]> {
  if (!USE_BACKEND_API) {
    return fallbackOrders.slice()
  }
  try {
    const query: Record<string, string | number> = {}
    if (params.search) query.search = params.search
    if (params.page) query.page = params.page
    if (params.page_size) query.page_size = params.page_size
    if (params.status) query.status = params.status
    const resp = await apiFetch<unknown>("/orders/", {
      method: "GET",
      query,
    })
    let results: ApiOrderSummary[] = []
    if (isPaginated<ApiOrderSummary>(resp)) {
      results = resp.results
    } else if (Array.isArray(resp)) {
      results = resp as ApiOrderSummary[]
    } else if (resp && typeof resp === "object" && Array.isArray((resp as any).data)) {
      results = (resp as any).data
    }
    if (!Array.isArray(results) || results.length === 0) {
      return []
    }
    return results.map(mapApiOrderSummaryToWorkspaceOrder)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    const status = (err as any)?.status
    if (notify) {
      try {
        notify(
          "Unable to load orders",
          msg || `GET /api/orders/ failed${status ? ` (HTTP ${status})` : ""}`,
          "destructive"
        )
      } catch {
        void 0
      }
    }
    throw err
  }
}

export async function fetchOrderDetail(
  orderId: string,
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void
): Promise<{ detail: DemoOrderDetail; activity: OrderActivityEvent[] } | null> {
  if (!USE_BACKEND_API) return null
  try {
    const numericMatch = /(\d+)/.exec(String(orderId || ""))
    const numericId = numericMatch ? numericMatch[1] : String(orderId || "0")
    if (typeof console !== "undefined") {
      try {
        console.info("[OrderDetail] apiFetch detail", {
          inputOrderId: orderId,
          numericId,
          path: `/orders/${numericId}/`,
        })
      } catch {
        void 0
      }
    }
    const apiRaw = await apiFetch<ApiOrderDetailRaw>(`/orders/${encodeURIComponent(numericId)}/`, {
      method: "GET",
    })
    if (!apiRaw || typeof apiRaw !== "object") {
      return null
    }
    const api = (
      typeof (apiRaw as any).data === "object" && (apiRaw as any).data ? (apiRaw as any).data : apiRaw
    ) as ApiOrderDetailRaw
    let mapped: { detail: DemoOrderDetail; activity: OrderActivityEvent[] }
    try {
      mapped = mapApiOrderDetailToWorkspaceOrderDetail(api)
    } catch (mapperErr) {
      console.error("[OrderDetail] mapper crash mapApiOrderDetailToWorkspaceOrderDetail failed", mapperErr)
      throw mapperErr instanceof Error
        ? mapperErr
        : new Error(`Mapper failed: ${String(mapperErr)}`)
    }
    return mapped
  } catch (err) {
    const status = (err as any)?.status
    if (status === 404) return null
    const msg = err instanceof Error ? err.message : String(err)
    if (notify) {
      try {
        notify(
          "Unable to load order details",
          msg || `GET /api/orders/${orderId}/ failed${status ? ` (HTTP ${status})` : ""}`,
          "destructive"
        )
      } catch {
        void 0
      }
    }
    throw err
  }
}

export function buildEmptyMapped(order: DemoOrder): { detail: DemoOrderDetail; activity: OrderActivityEvent[] } {
  const detail = buildDemoOrderDetail(order)
  const activity = buildDemoOrderActivity(detail)
  return { detail, activity }
}

function toBackendProductId(productId: string): number | null {
  if (typeof productId === "number") return productId
  const m = /(\d+)/.exec(String(productId || ""))
  if (!m) return null
  const n = parseInt(m[1], 10)
  return Number.isFinite(n) ? n : null
}

export interface CreateOrderBackendInput {
  cart: import("@/lib/order-wizard").CartLine[]
  customerName: string
  mobileNumber: string
  email?: string | null
  address: import("@/services/demo-orders-create").DeliveryAddress
  deliveryFee?: number | string | null
  discountPercentage?: number | string | null
  discountAmount?: number | string | null
  notes?: string | null
  paymentMethod?: string | null
  paymentStatus?: string | null
  source?: string
}

export interface CreateOrderBackendResult {
  orderId: string
  orderNumber: string
  summary?: DemoOrder | null
}

export function mapCreateOrderInputToApi(input: CreateOrderBackendInput): ApiCreateOrderRequest | null {
  const items: ApiCreateOrderItem[] = input.cart
    .map((l) => {
      const productId = toBackendProductId(l.productId)
      if (!productId) return null
      const itemAddons: NonNullable<ApiCreateOrderItem["addons"]> = l.addons
        .map((a) => {
          const addonProductId = toBackendProductId(a.productId)
          if (!addonProductId) return null
          const qty = Math.max(1, Math.floor(a.quantity || 1))
          return {
            product_id: addonProductId,
            quantity: qty,
          }
        })
        .filter((x): x is NonNullable<typeof x> => !!x)
      const mapped: ApiCreateOrderItem = {
        product_id: productId,
        quantity: Math.max(1, Math.floor(l.quantity || 1)),
        addons: itemAddons.length > 0 ? itemAddons : [],
      }
      return mapped
    })
    .filter((x): x is NonNullable<typeof x> => !!x)
  if (items.length === 0) return null

  const zone = input.address?.zone ? String(input.address.zone).trim() : ""
  const street = input.address?.street ? String(input.address.street).trim() : ""
  const building = input.address?.buildingNumber ? String(input.address.buildingNumber).trim() : ""
  const latitude = Number(input.address?.location?.latitude)
  const longitude = Number(input.address?.location?.longitude)
  const label = input.address?.location?.locationLabel
    ? String(input.address.location.locationLabel).trim()
    : ""

  const hasLat = Number.isFinite(latitude) && !Number.isNaN(latitude)
  const hasLng = Number.isFinite(longitude) && !Number.isNaN(longitude)

  const rawPartsRaw = [zone, street, building ? `Bldg ${building}` : "", label].filter((s) => typeof s === "string" && s.length > 0)
  const rawAddress = rawPartsRaw.length > 0 ? rawPartsRaw.join(" - ") : ""
  const hasAnyAddress = Boolean(zone || street || building || hasLat || hasLng || label)

  const address: ApiCreateOrderRequest["address"] = hasAnyAddress
    ? {
        zone: zone || "",
        street: street || "",
        building: building || "",
        raw: rawAddress || "",
        location_url: label || "",
        ...(hasLat ? { latitude: Number(latitude.toFixed(6)) } : null),
        ...(hasLng ? { longitude: Number(longitude.toFixed(6)) } : null),
      }
    : null

  const totalDiscount = Number(input.discountAmount ?? 0) || 0
  const deliveryFee = Number(input.deliveryFee ?? 0) || 0

  const rawPayment = input.paymentMethod ? String(input.paymentMethod).trim().toLowerCase() : ""
  const payment_method: string = (() => {
    if (!rawPayment) return "cash"
    if (rawPayment === "cash_on_delivery" || rawPayment.startsWith("cash") || rawPayment === "cod") {
      return "cash"
    }
    if (rawPayment === "card" || rawPayment === "card_online" || rawPayment === "online" || rawPayment === "prepaid") {
      return "card"
    }
    return rawPayment
  })()

  const payload: ApiCreateOrderRequest = {
    customer: {
      name: String(input.customerName ?? "").trim(),
      phone: String(input.mobileNumber ?? "").trim(),
      email: input.email ? String(input.email).trim() : "",
      notes: "",
    },
    items,
    payment_method,
    payment_status: input.paymentStatus ? String(input.paymentStatus).trim() : "unpaid",
    delivery_fee: deliveryFee,
    discount: totalDiscount,
    notes: input.notes ? String(input.notes).trim() || "Created from SaaS" : "Created from SaaS",
    source: input.source || "saas_frontend",
  }
  if (address) payload.address = address
  return payload
}

export class ApiCreateOrderError extends Error {
  readonly status: number
  readonly fieldErrors: Record<string, string[]>
  readonly rawBody: unknown
  constructor(
    status: number,
    message: string,
    rawBody: unknown,
    fieldErrors?: Record<string, string[]>
  ) {
    super(message)
    this.name = "ApiCreateOrderError"
    this.status = status
    this.rawBody = rawBody
    this.fieldErrors = fieldErrors ?? {}
  }
}

function readFieldErrors(body: unknown): Record<string, string[]> {
  if (!body || typeof body !== "object") return {}
  const anyBody = body as Record<string, unknown>
  const candidates: Record<string, unknown>[] = [body as Record<string, unknown>]
  if (anyBody.errors && typeof anyBody.errors === "object" && anyBody.errors !== null) {
    candidates.unshift(anyBody.errors as Record<string, unknown>)
  }
  const acc: Record<string, string[]> = {}
  for (const c of candidates) {
    for (const [k, v] of Object.entries(c)) {
      if (k === "detail" || k === "errors") continue
      if (acc[k] && acc[k].length > 0) continue
      if (Array.isArray(v)) {
        const msgs: string[] = v
          .map((x) => (typeof x === "string" ? x : x != null ? String(x) : null))
          .filter((x): x is string => !!x)
        if (msgs.length > 0) acc[k] = msgs
      } else if (typeof v === "string") {
        acc[k] = [v]
      } else if (v && typeof v === "object") {
        const nested = readFieldErrors(v)
        for (const [nk, nv] of Object.entries(nested)) {
          const composed = `${k}.${nk}`
          if (acc[composed] && acc[composed].length > 0) continue
          acc[composed] = nv
        }
      }
    }
  }
  return acc
}

export async function createOrderBackend(
  input: CreateOrderBackendInput,
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void
): Promise<CreateOrderBackendResult> {
  const payload = mapCreateOrderInputToApi(input)
  if (!payload) {
    throw new ApiCreateOrderError(400, "Cart must contain at least one valid product.", null)
  }
  if (!USE_BACKEND_API) {
    throw new ApiCreateOrderError(
      500,
      "Backend API is disabled (VITE_USE_BACKEND_API=false). Cannot create order.",
      null
    )
  }
  try {
    const resp = await apiFetch<unknown>("/orders/", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: payload as any,
      query: {},
    })
    let summary: DemoOrder | null = null
    let orderId: string | null = null
    let orderNumber: string = ""
    if (resp && typeof resp === "object") {
      const anyResp = resp as any
      const candidateOrderSummary = (() => {
        const keys = ["order", "data", "created_order", "result"] as const
        for (const k of keys) {
          if (anyResp[k] && typeof anyResp[k] === "object") return anyResp[k]
        }
        return null
      })()
      const maybeSummary = candidateOrderSummary ?? anyResp
      orderId = String(
        maybeSummary.id ??
          maybeSummary.order_id ??
          maybeSummary.pk ??
          anyResp.id ??
          anyResp.order_id ??
          anyResp.pk ??
          ""
      )
      orderNumber = String(
        maybeSummary.reference ??
          maybeSummary.order_number ??
          maybeSummary.orderNumber ??
          anyResp.reference ??
          anyResp.order_number ??
          anyResp.orderNumber ??
          ""
      )
      try {
        summary =
          maybeSummary && typeof maybeSummary === "object" && "id" in maybeSummary
            ? mapApiOrderSummaryToWorkspaceOrder(maybeSummary as ApiOrderSummary)
            : null
      } catch {
        summary = null
      }
    }
    if (!orderId) {
      throw new ApiCreateOrderError(502, "Order created but backend returned no order id.", resp)
    }
    return { orderId, orderNumber, summary }
  } catch (err) {
    const anyErr = err as any
    const status = Number(anyErr?.status ?? 500) || 500
    const body = (anyErr as any)?.responseBody
    const fieldErrors = readFieldErrors(body)
    if (typeof console !== "undefined") {
      try {
        console.warn("[CreateOrder] backend validation errors", {
          status,
          detail: body && typeof body === "object" ? (body as any).detail : null,
          errors: body && typeof body === "object" ? (body as any).errors : null,
          fieldErrors,
          rawBody: body,
        })
      } catch {
        void 0
      }
    }
    const detailMsg = body && typeof body === "object" && typeof (body as any).detail === "string"
      ? String((body as any).detail)
      : null
    const firstMsg = (() => {
      for (const msgs of Object.values(fieldErrors)) {
        if (msgs.length > 0) return msgs[0]
      }
      return null
    })()
    const baseMessage = detailMsg || firstMsg || anyErr?.message || "Unable to create order. Please try again."
    if (notify && status !== 401) {
      notify("Order creation failed", baseMessage, "destructive")
    }
    throw new ApiCreateOrderError(status, baseMessage, body, fieldErrors)
  }
}

void fallbackWarn

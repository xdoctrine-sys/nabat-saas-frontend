import * as React from "react"
import {
  apiFetch,
  USE_BACKEND_API,
  normalizeArrayResponse,
  fallbackWarn,
} from "./client"
import { resolveOrderItemImage } from "./orders"
import { textFromLocalized as safeText } from "./products"

export type PreparationStatus =
  | "pending"
  | "preparing"
  | "ready_for_delivery"
  | string

export const PREPARATION_STATUS_LABELS: Record<string, string> = {
  pending: "To Prepare",
  preparing: "Preparing",
  ready_for_delivery: "Ready for Delivery",
}

export const PREPARATION_STATUS_COLUMN_KEY: Record<
  string,
  "pending" | "preparing" | "ready"
> = {
  pending: "pending",
  preparing: "preparing",
  ready: "ready_for_delivery",
  ready_for_delivery: "ready",
}

export interface PreparationOrderItemAddon {
  id: string
  productId: string
  productName: string
  price: number
}

export interface PreparationOrderItem {
  id: string
  orderId: string
  orderNumber: string
  orderDate: Date
  customerName: string
  customerPhone?: string | null
  productName: string
  productImage: string | null
  quantity: number
  addons: PreparationOrderItemAddon[]
  preparationStatus: PreparationStatus
  lineTotal: number
  deliveryZone: string | null
  deliveryZoneLabel?: string | null
  orderReadyCount?: number
  orderTotalItems?: number
}

function toDate(v: unknown, fallback = new Date()): Date {
  if (v == null) return fallback
  if (v instanceof Date) return v
  const d = new Date(v as string | number)
  return Number.isNaN(d.getTime()) ? fallback : d
}

function toNumber(v: unknown, fallback = 0): number {
  if (v == null || v === "") return fallback
  if (typeof v === "number") return v
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

function normalizeStatus(raw: unknown): PreparationStatus {
  if (!raw) return "pending"
  const s = String(raw).toLowerCase().replace(/\s+/g, "_")
  if (s === "ready") return "ready_for_delivery"
  if (s === "pending" || s === "preparing" || s === "ready_for_delivery") return s
  if (s.includes("ready")) return "ready_for_delivery"
  if (s.includes("prepar")) return "preparing"
  return s || "pending"
}

interface ApiAddon {
  id?: unknown
  product_id?: unknown
  productId?: unknown
  product_name?: unknown
  productName?: unknown
  name?: unknown
  price?: unknown
  unit_price?: unknown
  quantity?: unknown
}

function parseAddons(raw: unknown): PreparationOrderItemAddon[] {
  const arr: unknown[] = Array.isArray(raw)
    ? raw
    : typeof raw === "string" && raw.trim().length
    ? (() => {
        try {
          const p = JSON.parse(raw)
          return Array.isArray(p) ? p : []
        } catch {
          return []
        }
      })()
    : []
  return arr
    .map((entry, i) => {
      if (!entry || typeof entry !== "object") return null
      const a = entry as ApiAddon & Record<string, unknown>
      const productId = String(a.productId ?? a.product_id ?? `addon-p-${i}`)
      const productName = safeText(
        a.productName ?? a.product_name ?? a.name ?? null,
        `Add-on ${i + 1}`
      )
      const price = toNumber(a.price ?? a.unit_price, 0)
      return {
        id: String(a.id ?? `addon-${i}-${productId}`),
        productId,
        productName,
        price,
      }
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
}

export function mapApiOrderItemToPreparation(raw: unknown): PreparationOrderItem | null {
  if (!raw || typeof raw !== "object") return null
  const o = raw as Record<string, unknown>
  const id = String(o.id ?? o.line_id ?? o.lineId ?? o.item_id ?? o.itemId ?? "")
  if (!id) return null
  const orderId = String(o.order_id ?? o.orderId ?? o.order ?? "")
  const orderNumber = String(o.order_number ?? o.orderNumber ?? o.order_reference ?? o.orderRef ?? `ORD-${orderId}`)
  const orderDate = toDate(o.order_date ?? o.orderDate ?? o.order_created_at ?? o.createdAt ?? new Date())
  const customerName = safeText(
    o.customer_name ?? o.customerName ?? o.customer ?? null,
    "Customer"
  )
  const customerPhone =
    (o.customer_phone ?? o.customerPhone ?? o.mobile_number ?? o.mobileNumber) != null
      ? String(o.customer_phone ?? o.customerPhone ?? o.mobile_number ?? o.mobileNumber ?? "")
      : null
  const productName = safeText(
    o.product_name ?? o.productName ?? o.name ?? o.item_name ?? null,
    `Item ${id}`
  )
  const productImage = resolveOrderItemImage(o)
  const quantity = toNumber(o.quantity ?? o.qty ?? 1, 1)
  const addons = parseAddons(o.addons ?? o.item_addons ?? o.order_item_addons ?? [])
  const preparationStatus = normalizeStatus(
    o.preparation_status ?? o.status ?? o.preparationStatus ?? null
  )
  const lineTotal = toNumber(o.line_total ?? o.lineTotal ?? o.total ?? o.subtotal ?? 0)
  const deliveryZone =
    o.delivery_zone ?? o.deliveryZone ?? o.zone ?? o.address_zone ?? null
  const deliveryZoneLabel =
    o.delivery_zone_label ?? o.deliveryZoneLabel ?? o.zone_label ?? null
  const orderReadyCount =
    o.order_ready_count != null ? toNumber(o.order_ready_count, null as unknown as number) : undefined
  const orderTotalItems =
    o.order_total_items != null ? toNumber(o.order_total_items, null as unknown as number) : undefined
  return {
    id,
    orderId,
    orderNumber,
    orderDate,
    customerName,
    customerPhone,
    productName,
    productImage,
    quantity,
    addons,
    preparationStatus,
    lineTotal,
    deliveryZone: deliveryZone != null ? String(deliveryZone) : null,
    deliveryZoneLabel: deliveryZoneLabel != null ? String(deliveryZoneLabel) : null,
    orderReadyCount,
    orderTotalItems,
  }
}

export interface FetchOrderItemsParams {
  page?: number
  page_size?: number
  status?: PreparationStatus
  search?: string
  date_from?: string
  date_to?: string
  zone?: string
}

export async function fetchOrderItems(
  params: FetchOrderItemsParams = {},
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void
): Promise<PreparationOrderItem[]> {
  if (!USE_BACKEND_API) {
    const fallback = await import("@/data/demo-order-items").then(
      (m) => m.demoPreparationItems ?? []
    ) as PreparationOrderItem[]
    console.warn("[PreparationBoard] USE_BACKEND_API=false, fallback demo items count=", fallback.length)
    return fallback.slice()
  }
  try {
    const query: Record<string, string | number> = {}
    if (params.page) query.page = params.page
    if (params.page_size) query.page_size = params.page_size
    if (params.status) query.status = params.status
    if (params.search) query.search = params.search
    if (params.date_from) query.date_from = params.date_from
    if (params.date_to) query.date_to = params.date_to
    if (params.zone) query.zone = params.zone
    const resp = await apiFetch<unknown>("/saas/order-items/", {
      method: "GET",
      query,
    })
    const rawList = normalizeArrayResponse(resp)
    const mapped: PreparationOrderItem[] = []
    for (const entry of rawList) {
      const item = mapApiOrderItemToPreparation(entry)
      if (item) mapped.push(item)
    }
    console.log("[PreparationBoard] api fetch count=", mapped.length)
    return mapped
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    const status = (err as any)?.status
    console.error("[PreparationBoard] fetchOrderItems failed", err)
    if (notify) {
      try {
        notify(
          "Unable to load preparation items",
          msg || `GET /api/saas/order-items/ failed${status ? ` (HTTP ${status})` : ""}`,
          "destructive"
        )
      } catch {}
    }
    throw err
  }
}

export async function patchOrderItemStatus(
  itemId: string,
  preparationStatus: PreparationStatus,
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void
): Promise<PreparationOrderItem | null> {
  if (!itemId) return null
  if (!USE_BACKEND_API) {
    return { id: itemId, preparationStatus } as PreparationOrderItem
  }
  try {
    const numericMatch = /(\d+)/.exec(String(itemId || ""))
    const targetId = numericMatch ? numericMatch[1] : String(itemId)
    const resp = await apiFetch<unknown>(`/saas/order-items/${encodeURIComponent(targetId)}/status/`, {
      method: "PATCH",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: { preparation_status: preparationStatus } as any,
    })
    if (!resp) return null
    const mapped = mapApiOrderItemToPreparation(resp)
    return mapped
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    const status = (err as any)?.status
    console.error("[PreparationBoard] patchOrderItemStatus failed", { itemId, preparationStatus, err })
    if (notify) {
      try {
        notify(
          "Could not update item status",
          msg || `PATCH /api/saas/order-items/${itemId}/status/ failed${status ? ` (HTTP ${status})` : ""}`,
          "destructive"
        )
      } catch {}
    }
    throw err
  }
}

export async function bulkPatchOrderItemsStatus(
  itemIds: string[],
  preparationStatus: PreparationStatus,
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void
): Promise<{
  succeeded: string[]
  failed: string[]
}> {
  const safeIds = Array.isArray(itemIds) ? itemIds.filter((s) => !!s) : []
  if (safeIds.length === 0) return { succeeded: [], failed: [] }
  if (!USE_BACKEND_API) {
    return { succeeded: safeIds.slice(), failed: [] }
  }
  const results = await Promise.allSettled(
    safeIds.map((id) => patchOrderItemStatus(id, preparationStatus, notify))
  )
  const succeeded: string[] = []
  const failed: string[] = []
  results.forEach((r, i) => {
    if (r.status === "fulfilled") succeeded.push(safeIds[i])
    else failed.push(safeIds[i])
  })
  return { succeeded, failed }
}

function fallbackWarnUnused<T>(label: string, fallback: T, err: unknown) {
  return fallbackWarn(label, fallback, err)
}
void React
void fallbackWarnUnused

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

export interface PreparationOrderItemAddon {
  id: string
  productId: string
  productName: string
  imageUrl: string | null
  price: number
  quantity: number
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
  productTotal: number
  addonsTotal: number
  lineTotal: number
  deliveryZone: string | null
  deliveryZoneLabel?: string | null
  orderReadyCount?: number
  orderTotalItems?: number
}

export interface PreparationStatusCounts {
  pending: number
  preparing: number
  ready_for_delivery: number
  total: number
}

export interface PreparationListResponse {
  items: PreparationOrderItem[]
  counts?: PreparationStatusCounts | null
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

export function normalizePreparationStatus(raw: unknown): PreparationStatus {
  if (!raw) return "pending"
  const s = String(raw).toLowerCase().replace(/\s+/g, "_").replace(/^preparation_status_/i, "")
  if (s === "ready") return "ready_for_delivery"
  if (s === "to_prepare" || s === "to_prep" || s === "waiting" || s === "new") return "pending"
  if (s === "pending" || s === "preparing" || s === "ready_for_delivery") return s
  if (s.includes("ready")) return "ready_for_delivery"
  if (s.includes("deliver")) return "ready_for_delivery"
  if (s.includes("prepar") || s.includes("processing") || s.includes("making")) return "preparing"
  return s || "pending"
}

interface ApiAddon {
  id?: unknown
  product_id?: unknown
  productId?: unknown
  product_name?: unknown
  productName?: unknown
  name?: unknown
  image_url?: unknown
  imageUrl?: unknown
  image?: unknown
  price?: unknown
  unit_price?: unknown
  quantity?: unknown
  qty?: unknown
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
      const quantity = Math.max(1, toNumber(a.quantity ?? a.qty ?? 1, 1))
      const imageUrl = (() => {
        const candidates = [a.image_url, a.imageUrl, a.image]
        for (const r of candidates) {
          const resolved = resolveOrderItemImage({ image_url: r, image: r } as any)
          if (resolved) return resolved
        }
        return null
      })()
      return {
        id: String(a.id ?? `addon-${i}-${productId}`),
        productId,
        productName,
        imageUrl,
        price,
        quantity,
      }
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
}

function resolveProductImage(o: Record<string, unknown>): string | null {
  const directKeys = [
    o.product_image_url,
    o.productImageUrl,
    o.product_image,
    o.productImage,
    o.image_url,
    o.imageUrl,
    o.thumbnail,
    o.cover_image,
    o.coverImage,
  ]
  for (const r of directKeys) {
    const resolved = resolveOrderItemImage({ image_url: r, image: r } as any)
    if (resolved) return resolved
  }
  const generic = resolveOrderItemImage(o)
  if (generic) return generic
  const product =
    o.product && typeof o.product === "object"
      ? (o.product as Record<string, unknown>)
      : null
  if (product) {
    const subKeys = [
      product.image_url,
      product.imageUrl,
      product.image,
      product.product_image_url,
      product.productImageUrl,
      product.thumbnail,
      product.cover_image,
      product.coverImage,
    ]
    for (const r of subKeys) {
      const resolved = resolveOrderItemImage({ image_url: r, image: r } as any)
      if (resolved) return resolved
    }
  }
  return null
}

export function mapApiOrderItemToPreparation(raw: unknown): PreparationOrderItem | null {
  if (!raw || typeof raw !== "object") return null
  const o = raw as Record<string, unknown>
  const id = String(o.id ?? o.line_id ?? o.lineId ?? o.item_id ?? o.itemId ?? "")
  if (!id) return null
  const orderId = String(o.order_id ?? o.orderId ?? o.order ?? "")
  const orderNumber = String(o.order_number ?? o.orderNumber ?? o.order_reference ?? o.orderRef ?? (o.order && typeof o.order === "object" ? String((o.order as any).order_number ?? (o.order as any).orderNumber ?? "") : "") || `ORD-${orderId}`)
  const orderDate = toDate(o.order_date ?? o.orderDate ?? o.order_created_at ?? o.orderCreatedAt ?? o.createdAt ?? o.created_at ?? new Date())
  const customerName = safeText(
    o.customer_name ?? o.customerName ?? o.customer ?? (o.order && typeof o.order === "object" ? (o.order as any).customer_name ?? (o.order as any).customer : null) ?? null,
    "Customer"
  )
  const customerPhone =
    (o.customer_phone ?? o.customerPhone ?? o.mobile_number ?? o.mobileNumber) != null
      ? String(o.customer_phone ?? o.customerPhone ?? o.mobile_number ?? o.mobileNumber ?? "")
      : null
  const productName = safeText(
    o.product_name ?? o.productName ?? o.name ?? o.item_name ?? (o.product && typeof o.product === "object" ? (o.product as any).product_name ?? (o.product as any).name : null) ?? null,
    `Item ${id}`
  )
  const productImage = resolveProductImage(o)
  const quantity = Math.max(1, toNumber(o.quantity ?? o.qty ?? 1, 1))
  const addons = parseAddons(o.addons ?? o.item_addons ?? o.order_item_addons ?? o.line_addons ?? [])
  const preparationStatus = normalizePreparationStatus(
    o.preparation_status ?? o.status ?? o.preparationStatus ?? (o.preparation && typeof o.preparation === "object" ? (o.preparation as any).status : null) ?? null
  )
  const unitPrice = toNumber(
    o.unit_price ?? o.unitPrice ?? o.price ?? o.product_price ?? o.productPrice,
    0
  )
  const productTotalFallback = unitPrice * quantity
  const productTotal = toNumber(
    o.product_total ?? o.productTotal ?? o.item_total ?? o.itemTotal,
    productTotalFallback
  )
  const addonsTotalFallback = addons.reduce(
    (s, a) => s + toNumber(a.price, 0) * Math.max(1, toNumber(a.quantity, 1)),
    0
  )
  const addonsTotal = toNumber(
    o.addons_total ?? o.addonsTotal,
    addonsTotalFallback
  )
  const lineTotalFallback = Math.max(productTotal + addonsTotal, productTotal)
  const lineTotal = toNumber(
    o.line_total ?? o.lineTotal ?? o.total ?? o.grand_total ?? o.grandTotal ?? o.subtotal ?? o.lineSubtotal ?? o.line_subtotal,
    lineTotalFallback
  )
  const deliveryZone =
    o.delivery_zone ?? o.deliveryZone ?? o.zone ?? o.address_zone ?? (o.address && typeof o.address === "object" ? (o.address as any).zone : null) ?? null
  const deliveryZoneLabel =
    o.delivery_zone_label ?? o.deliveryZoneLabel ?? o.zone_label ?? (o.address && typeof o.address === "object" ? (o.address as any).zone_label ?? (o.address as any).zoneName : null) ?? null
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
    productTotal,
    addonsTotal,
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

function parseCountsFromResp(resp: unknown): PreparationStatusCounts | null {
  if (!resp || typeof resp !== "object") return null
  const r = resp as Record<string, unknown>
  const c = (() => {
    const candidates = [r.status_counts, r.statusCounts, r.counts, r.meta, (r as any).pagination?.counts]
    for (const c0 of candidates) {
      if (c0 && typeof c0 === "object") return c0 as Record<string, unknown>
    }
    return null
  })()
  if (!c) return null
  const pending = toNumber(c.pending ?? c.to_prepare ?? c.toPrepare ?? null as unknown as number, 0)
  const preparing = toNumber(c.preparing ?? c.processing ?? null as unknown as number, 0)
  const ready = toNumber(c.ready_for_delivery ?? c.readyForDelivery ?? c.ready ?? c.delivered ?? null as unknown as number, 0)
  return {
    pending,
    preparing,
    ready_for_delivery: ready,
    total: toNumber(c.total ?? (pending + preparing + ready), pending + preparing + ready),
  }
}

export async function fetchPreparationList(
  params: FetchOrderItemsParams = {},
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void
): Promise<PreparationListResponse> {
  if (!USE_BACKEND_API) {
    const fallback = await import("@/data/demo-order-items").then(
      (m) => m.demoPreparationItems ?? []
    ) as PreparationOrderItem[]
    const items = fallback.map((it) => ({
      ...it,
      productTotal: it.productTotal ?? (it as any).lineTotal ?? 0,
      addonsTotal: it.addonsTotal ?? Array.isArray((it as any).addons) ? (it as any).addons.reduce((s: number, a: any) => s + (a.price ?? 0) * (a.quantity ?? 1), 0) : 0,
      lineTotal: it.lineTotal ?? 0,
    })) as PreparationOrderItem[]
    const counts: PreparationStatusCounts = {
      pending: items.filter((i) => i.preparationStatus === "pending").length,
      preparing: items.filter((i) => i.preparationStatus === "preparing").length,
      ready_for_delivery: items.filter((i) => i.preparationStatus === "ready_for_delivery").length,
      total: items.length,
    }
    console.warn("[PreparationBoard] USE_BACKEND_API=false, fallback demo", counts)
    return { items, counts }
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
    const counts = parseCountsFromResp(resp)
    console.log("[PreparationBoard] fetch count=", mapped.length, "counts=", counts)
    return { items: mapped, counts }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    const status = (err as any)?.status
    console.error("[PreparationBoard] fetchPreparationList failed", err)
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
): Promise<{
  success: boolean
  updated: PreparationOrderItem | null
  httpOk: boolean
}> {
  if (!itemId) return { success: false, updated: null, httpOk: false }
  if (!USE_BACKEND_API) {
    return { success: true, updated: { id: itemId, preparationStatus } as PreparationOrderItem, httpOk: true }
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
    if (!resp) {
      return { success: true, updated: null, httpOk: true }
    }
    const mapped = mapApiOrderItemToPreparation(resp)
    return { success: true, updated: mapped, httpOk: true }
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
    return { success: false, updated: null, httpOk: false }
  }
}

export async function bulkPatchOrderItemsStatus(
  itemIds: string[],
  preparationStatus: PreparationStatus,
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void
): Promise<{
  succeeded: string[]
  failed: string[]
  updatedItems: PreparationOrderItem[]
}> {
  const safeIds = Array.isArray(itemIds) ? itemIds.filter((s) => !!s) : []
  if (safeIds.length === 0) return { succeeded: [], failed: [], updatedItems: [] }
  if (!USE_BACKEND_API) {
    return { succeeded: safeIds.slice(), failed: [], updatedItems: [] }
  }
  const results = await Promise.allSettled(
    safeIds.map((id) => patchOrderItemStatus(id, preparationStatus, undefined))
  )
  const succeeded: string[] = []
  const failed: string[] = []
  const updatedItems: PreparationOrderItem[] = []
  results.forEach((r, i) => {
    if (r.status === "fulfilled" && r.value.success) {
      succeeded.push(safeIds[i])
      if (r.value.updated) updatedItems.push(r.value.updated)
    } else {
      failed.push(safeIds[i])
    }
  })
  void notify
  return { succeeded, failed, updatedItems }
}

function fallbackWarnUnused<T>(label: string, fallback: T, err: unknown) {
  return fallbackWarn(label, fallback, err)
}
void React
void fallbackWarnUnused

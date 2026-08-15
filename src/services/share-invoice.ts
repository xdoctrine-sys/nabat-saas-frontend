import type { CreatedOrder } from "@/services/demo-orders-create"
import { DEMO_QATAR_ZONES } from "@/data/demo-qatar-zones"
import { formatOrderDate } from "@/services/demo-orders-create"
import { downloadInvoicePdf } from "./invoice-pdf"

export const formatQarNumber = (v: number): string => `QAR ${v.toFixed(2)}`

const resolveZoneLabel = (value: string | null | undefined): string | null => {
  if (!value) return null
  return DEMO_QATAR_ZONES.find((z) => z.value === value)?.label || value
}

export function buildShareMessage(order: CreatedOrder): string {
  const parts: string[] = []
  parts.push(`Nabat Order ${order.orderNumber}`)
  parts.push("")
  parts.push("Customer:")
  parts.push(order.customerName)
  parts.push(`Mobile: ${order.mobileNumber}`)
  parts.push(`Date: ${formatOrderDate(order.createdAt)}`)
  parts.push("")
  parts.push("Products:")
  for (const line of order.lines) {
    const addonsStr =
      line.addons.length > 0
        ? ` + ${line.addons.map((a) => a.productName).join(" + ")}`
        : ""
    parts.push(
      `• ${line.productName}${addonsStr} × ${line.quantity} — ${formatQarNumber(line.lineTotal)}`
    )
  }
  parts.push("")
  parts.push(`Subtotal: ${formatQarNumber(order.subtotal)}`)
  if (order.discountPercentage > 0) {
    parts.push(
      `Discount: ${order.discountPercentage}% (— ${formatQarNumber(order.discountAmount)})`
    )
  }
  parts.push(`Total: ${formatQarNumber(order.total)}`)

  const addrParts: string[] = []
  const zoneLabel = resolveZoneLabel(order.address.zone)
  if (zoneLabel) addrParts.push(`Zone: ${zoneLabel}`)
  if (order.address.street) addrParts.push(`Street: ${order.address.street}`)
  if (order.address.buildingNumber)
    addrParts.push(`Building: ${order.address.buildingNumber}`)
  if (
    order.address.location?.locationLabel ||
    (order.address.location?.latitude != null &&
      order.address.location?.longitude != null)
  ) {
    const loc = order.address.location
    const label =
      loc.locationLabel ||
      `${loc.latitude?.toFixed(5)}, ${loc.longitude?.toFixed(5)}`
    addrParts.push(`Location: ${label}`)
  }
  if (addrParts.length > 0) {
    parts.push("")
    parts.push("Delivery:")
    for (const l of addrParts) parts.push(l)
  }

  return parts.join("\n")
}

export function openWhatsAppWithMessage(message: string): void {
  // TODO PRODUCTION:
  // For fully automatic WhatsApp document delivery,
  // move invoice generation/storage and WhatsApp sending
  // to the backend/integration layer.
  //
  // Frontend Web Share is the current demo/local solution.
  const encoded = encodeURIComponent(message)
  const url = `https://wa.me/?text=${encoded}`
  window.open(url, "_blank", "noopener,noreferrer")
}

export interface ShareInvoiceResult {
  method: "web-share-files" | "web-share-text" | "fallback"
  ok: boolean
  error?: string
}

export interface ShareInvoiceInput {
  order: CreatedOrder
  pdfFile: File
  message?: string
}

export async function shareInvoice(
  input: ShareInvoiceInput
): Promise<ShareInvoiceResult> {
  const { order, pdfFile } = input
  const message = input.message ?? buildShareMessage(order)
  const title = `Nabat Invoice ${order.orderNumber}`
  const nav = navigator as Navigator & {
    canShare?: (data?: ShareData) => boolean
    share?: (data: ShareData) => Promise<void>
  }

  // Case 1: Web Share API supports files (Android Chrome, Edge mobile, Safari iOS 15+)
  if (typeof nav.share === "function" && typeof nav.canShare === "function") {
    const shareDataWithFile: ShareData = {
      title,
      text: message,
      files: [pdfFile],
    }
    try {
      if (nav.canShare(shareDataWithFile)) {
        await nav.share(shareDataWithFile)
        return { method: "web-share-files", ok: true }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if (msg.toLowerCase().includes("abort")) {
        return { method: "web-share-files", ok: false, error: "User cancelled" }
      }
    }
    // Fallback inside Web Share: no file support → text-only share
    try {
      const textOnly: ShareData = { title, text: message }
      if (nav.canShare(textOnly)) {
        await nav.share(textOnly)
        return { method: "web-share-text", ok: true }
      }
    } catch (_err) {
      void _err
    }
  }

  // Case 2: No Web Share file support → WhatsApp text message + Download PDF buttons
  openWhatsAppWithMessage(message)
  downloadInvoicePdf(pdfFile)
  return { method: "fallback", ok: true }
}

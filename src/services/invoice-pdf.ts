import jsPDF from "jspdf"
import type { CreatedOrder } from "@/services/demo-orders-create"
import type { DemoOrderDetail } from "@/data/demo-order-details"
import { DEMO_QATAR_ZONES } from "@/data/demo-qatar-zones"
import { USE_BACKEND_API } from "@/services/api/client"
import { getBackendInvoiceSettings } from "@/services/api/invoice-settings"
import {
  DEFAULT_INVOICE_SETTINGS,
  getInvoiceSettings,
  type InvoiceSettings,
} from "@/settings/invoice-settings"

const pad = (n: number): string => (n < 10 ? `0${n}` : String(n))

export const formatQarNumber = (v: number): string => `QAR ${v.toFixed(2)}`

const resolveZoneLabel = (value: string | null | undefined): string | null => {
  if (!value) return null
  return DEMO_QATAR_ZONES.find((z) => z.value === value)?.label || value
}

const formatDateLong = (d: Date): string => {
  const dd = pad(d.getDate())
  const mm = pad(d.getMonth() + 1)
  const yyyy = d.getFullYear()
  const hh = pad(d.getHours())
  const mi = pad(d.getMinutes())
  return `${dd}/${mm}/${yyyy} ${hh}:${mi}`
}

/* =========================================================
   A4 ONLY — 210 × 297 mm.
   The previous thermal (58/80 mm) branch has been removed:
   the invoice document is always generated on a real A4 page,
   regardless of any stored paper_size preference.
   ======================================================*/
const PAGE_W = 210
const PAGE_H = 297
const MARGIN = 15
const CONTENT_W = PAGE_W - MARGIN * 2
const BOTTOM_LIMIT = PAGE_H - 30

export interface InvoicePdfOrder extends CreatedOrder {
  /** Optional VAT — the row is rendered only when a rate > 0 is provided. */
  vatPercentage?: number | null
  vatAmount?: number | null
}

export interface InvoicePdfResult {
  blob: Blob
  file: File
  filename: string
  mime: string
}

export function buildInvoiceFilename(order: CreatedOrder): string {
  return `Nabat-Invoice-${order.orderNumber}.pdf`
}

/** Adapts a workspace order detail into the shape consumed by the PDF generator. */
export function invoiceOrderFromDetail(detail: DemoOrderDetail): InvoicePdfOrder {
  return {
    id: detail.id,
    orderNumber: detail.orderNumber,
    customerName: detail.customerName,
    mobileNumber: detail.mobileNumber,
    address: detail.address,
    lines: detail.lines.map((l) => ({
      productId: l.productId,
      productName: l.productName,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      addons: l.addons,
      lineTotal: l.lineTotal,
    })),
    subtotal: detail.subtotal,
    selectedDiscount: null,
    discountPercentage: detail.discountPercentage,
    discountAmount: detail.discountAmount,
    total: detail.total,
    createdAt: detail.createdAt,
  }
}

const hexToRgb = (hex: string): { r: number; g: number; b: number } => {
  const clean = hex.replace("#", "").trim()
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean
  const n = Number.parseInt(full, 16) || 0
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

/* =========================================================
   Settings resolution
   ---------------------------------------------------------
   Company identity (name/address/phone/logo) lives in the
   backend invoice settings. We resolve it once per session and
   fall back to local/default settings when unavailable.
   ======================================================*/

let backendSettingsPromise: Promise<InvoiceSettings | null> | null = null

async function loadImageAsDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { credentials: "include" })
    if (!res.ok) return null
    const blob = await res.blob()
    if (!blob.type.startsWith("image/")) return null
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null)
      reader.onerror = () => resolve(null)
      reader.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

async function loadBackendInvoiceSettings(): Promise<InvoiceSettings | null> {
  if (!USE_BACKEND_API) return null
  try {
    const res = await getBackendInvoiceSettings()
    if (!res || res.demoFallback || !res.settings) return null
    // The invoice is always A4, whatever paper_size the backend stored.
    const merged: InvoiceSettings = { ...res.settings, paperSize: "A4" }
    if (merged.showLogo && !merged.logoDataUrl && res.logoUrl) {
      const dataUrl = await loadImageAsDataUrl(res.logoUrl)
      if (dataUrl) merged.logoDataUrl = dataUrl
    }
    return merged
  } catch {
    return null
  }
}

export async function resolveInvoiceSettings(): Promise<InvoiceSettings> {
  const local: InvoiceSettings = { ...getInvoiceSettings(), paperSize: "A4" }
  if (!USE_BACKEND_API) return local
  if (!backendSettingsPromise) {
    backendSettingsPromise = loadBackendInvoiceSettings()
  }
  const backend = await backendSettingsPromise
  return backend ?? { ...DEFAULT_INVOICE_SETTINGS, ...local, paperSize: "A4" }
}

/* =========================================================
   A4 invoice generator
   ======================================================*/

export async function generateInvoicePdf(
  order: InvoicePdfOrder,
  options?: { settings?: InvoiceSettings }
): Promise<InvoicePdfResult> {
  const settings = options?.settings ?? (await resolveInvoiceSettings())
  const primary = hexToRgb(settings.primaryColor || DEFAULT_INVOICE_SETTINGS.primaryColor)
  const company = (settings.companyName || DEFAULT_INVOICE_SETTINGS.companyName).trim()
  const title = (settings.invoiceTitle || DEFAULT_INVOICE_SETTINGS.invoiceTitle).trim()
  const prefix = settings.invoicePrefix ?? DEFAULT_INVOICE_SETTINGS.invoicePrefix
  const invoiceNo = `${prefix}${order.orderNumber.replace(/^[A-Z]{2,}-/i, "")}`

  // Always a real A4 page (210 × 297 mm) — never a thermal template.
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true })
  doc.setFont("helvetica", "normal")

  const rightX = PAGE_W - MARGIN

  /* ---------- Header: company (left) + invoice identity (right) ---------- */
  let leftY = MARGIN
  if (settings.showLogo && settings.logoDataUrl) {
    try {
      const fmt = settings.logoDataUrl.startsWith("data:image/png") ? "PNG" : "JPEG"
      doc.addImage(settings.logoDataUrl, fmt, MARGIN, leftY, 36, 16)
      leftY += 20
    } catch {
      /* invalid logo — skip */
    }
  }

  doc.setFont("helvetica", "bold")
  doc.setFontSize(17)
  doc.setTextColor(primary.r, primary.g, primary.b)
  doc.text(company, MARGIN, leftY + 5)
  leftY += 9

  doc.setFont("helvetica", "normal")
  doc.setFontSize(8.5)
  doc.setTextColor(105)
  const companyMeta = [settings.address, settings.phone, settings.email, settings.website].filter(
    (v): v is string => typeof v === "string" && v.trim().length > 0
  )
  for (const line of companyMeta) {
    doc.text(line, MARGIN, leftY + 3)
    leftY += 4
  }

  doc.setFont("helvetica", "bold")
  doc.setFontSize(24)
  doc.setTextColor(primary.r, primary.g, primary.b)
  doc.text(title.toUpperCase(), rightX, MARGIN + 8, { align: "right" })

  doc.setFont("helvetica", "normal")
  doc.setFontSize(10)
  doc.setTextColor(60)
  doc.text(invoiceNo, rightX, MARGIN + 14.5, { align: "right" })
  doc.setFontSize(9)
  doc.setTextColor(115)
  if (settings.showOrderDate) {
    doc.text(`Date: ${formatDateLong(order.createdAt)}`, rightX, MARGIN + 19.5, { align: "right" })
  }

  let y = Math.max(leftY, MARGIN + 22) + 4
  doc.setDrawColor(primary.r, primary.g, primary.b)
  doc.setLineWidth(0.7)
  doc.line(MARGIN, y, rightX, y)
  y += 8

  /* ---------- Bill to ---------- */
  doc.setFont("helvetica", "bold")
  doc.setFontSize(8.5)
  doc.setTextColor(120)
  doc.text("BILL TO", MARGIN, y)
  y += 5

  doc.setFont("helvetica", "bold")
  doc.setFontSize(11.5)
  doc.setTextColor(20)
  doc.text(order.customerName || "—", MARGIN, y)
  y += 5.5

  doc.setFont("helvetica", "normal")
  doc.setFontSize(9.5)
  doc.setTextColor(60)
  if (settings.showCustomerMobile && order.mobileNumber) {
    doc.text(`Mobile: ${order.mobileNumber}`, MARGIN, y)
    y += 4.6
  }
  if (settings.showDeliveryAddress) {
    const addr = order.address
    const zone = resolveZoneLabel(addr.zone)
    const addrLines: string[] = []
    if (zone) addrLines.push(`Zone: ${zone}`)
    if (addr.street) addrLines.push(`Street: ${addr.street}`)
    if (addr.buildingNumber) addrLines.push(`Building No.: ${addr.buildingNumber}`)
    const loc = addr.location
    if (loc?.locationLabel || (loc?.latitude != null && loc?.longitude != null)) {
      addrLines.push(
        `Location: ${loc.locationLabel || `${loc.latitude?.toFixed(5)}, ${loc.longitude?.toFixed(5)}`}`
      )
    }
    for (const line of addrLines) {
      doc.text(line, MARGIN, y)
      y += 4.4
    }
  }
  y += 4

  /* ---------- Items table ---------- */
  const colDescX = MARGIN + 3
  const colQtyX = MARGIN + CONTENT_W - 60
  const colUnitX = MARGIN + CONTENT_W - 32
  const colTotalX = MARGIN + CONTENT_W - 3
  const nameWidth = colQtyX - colDescX - 6

  const drawTableHeader = () => {
    doc.setFillColor(primary.r, primary.g, primary.b)
    doc.rect(MARGIN, y, CONTENT_W, 9, "F")
    doc.setFont("helvetica", "bold")
    doc.setFontSize(8.5)
    doc.setTextColor(255, 255, 255)
    doc.text("DESCRIPTION", colDescX, y + 6)
    doc.text("QTY", colQtyX, y + 6, { align: "center" })
    doc.text("UNIT PRICE", colUnitX, y + 6, { align: "right" })
    doc.text("AMOUNT", colTotalX, y + 6, { align: "right" })
    y += 9
  }
  drawTableHeader()

  order.lines.forEach((line, idx) => {
    // Produit principal + add-ons sur une seule ligne de description, séparés par " + ".
    const description = [line.productName || "—", ...(line.addons ?? []).map((a) => a.productName)]
      .map((s) => String(s ?? "").trim())
      .filter((s) => s.length > 0)
      .join(" + ")
    doc.setFont("helvetica", "bold")
    doc.setFontSize(9.5)
    // Retour à la ligne automatique dans la cellule DESCRIPTION si nécessaire.
    const descLines = doc.splitTextToSize(description || "—", nameWidth) as string[]
    const rowH = 4.5 + descLines.length * 4.4 + 3
    if (y + rowH > BOTTOM_LIMIT) {
      doc.addPage()
      y = MARGIN
      drawTableHeader()
    }
    if (idx % 2 === 1) {
      doc.setFillColor(246, 247, 249)
      doc.rect(MARGIN, y, CONTENT_W, rowH, "F")
    }

    doc.setFont("helvetica", "bold")
    doc.setFontSize(9.5)
    doc.setTextColor(25)
    let cursorY = y + 5.4
    for (const dl of descLines) {
      doc.text(dl, colDescX, cursorY)
      cursorY += 4.4
    }

    doc.setFont("helvetica", "normal")
    doc.setFontSize(9.5)
    doc.setTextColor(25)
    doc.text(String(line.quantity), colQtyX, y + 5.4, { align: "center" })
    doc.text(formatQarNumber(line.unitPrice), colUnitX, y + 5.4, { align: "right" })
    doc.setFont("helvetica", "bold")
    doc.text(formatQarNumber(line.lineTotal), colTotalX, y + 5.4, { align: "right" })

    doc.setDrawColor(228, 231, 234)
    doc.setLineWidth(0.1)
    doc.line(MARGIN, y + rowH, MARGIN + CONTENT_W, y + rowH)
    y += rowH
  })

  /* ---------- Totals ---------- */
  y += 8
  const boxW = 78
  const labelX = MARGIN + CONTENT_W - boxW
  const valueX = MARGIN + CONTENT_W

  if (y > BOTTOM_LIMIT - 40) {
    doc.addPage()
    y = MARGIN + 10
  }

  const drawTotalRow = (label: string, value: string, emphasize = false) => {
    doc.setFont("helvetica", emphasize ? "bold" : "normal")
    doc.setFontSize(emphasize ? 12 : 9.5)
    if (emphasize) {
      doc.setTextColor(20)
      doc.text(label, labelX, y)
      doc.setTextColor(primary.r, primary.g, primary.b)
      doc.setFontSize(14)
      doc.text(value, valueX, y, { align: "right" })
      return
    }
    doc.setTextColor(95)
    doc.text(label, labelX, y)
    doc.setTextColor(20)
    doc.text(value, valueX, y, { align: "right" })
    y += 6.4
  }

  drawTotalRow("Subtotal", formatQarNumber(order.subtotal))
  if (settings.showDiscount && order.discountPercentage > 0) {
    drawTotalRow(`Discount (${order.discountPercentage}%)`, `- ${formatQarNumber(order.discountAmount)}`)
  }
  const vatPct = Number(order.vatPercentage ?? 0)
  if (Number.isFinite(vatPct) && vatPct > 0) {
    const base = order.subtotal - order.discountAmount
    const vatAmt = order.vatAmount != null ? order.vatAmount : (base * vatPct) / 100
    drawTotalRow(`VAT (${vatPct}%)`, formatQarNumber(vatAmt))
  }

  doc.setDrawColor(primary.r, primary.g, primary.b)
  doc.setLineWidth(0.5)
  doc.line(labelX, y - 2, valueX, y - 2)
  y += 5
  drawTotalRow("TOTAL", formatQarNumber(order.total), true)

  /* ---------- Footer ---------- */
  const pageCount = doc.getNumberOfPages()
  const footer =
    (settings.footerText || DEFAULT_INVOICE_SETTINGS.footerText).trim() ||
    "Thank you for your business."
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i)
    doc.setDrawColor(230, 232, 235)
    doc.setLineWidth(0.2)
    doc.line(MARGIN, PAGE_H - 18, rightX, PAGE_H - 18)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(8)
    doc.setTextColor(130)
    doc.text(footer, PAGE_W / 2, PAGE_H - 13, { align: "center" })
    doc.text(`Page ${i} / ${pageCount}`, PAGE_W / 2, PAGE_H - 8.5, { align: "center" })
  }

  const blob = doc.output("blob")
  const filename = buildInvoiceFilename(order)
  const file = new File([blob], filename, { type: "application/pdf" })

  return { blob, file, filename, mime: "application/pdf" }
}

/* =========================================================
   Output helpers
   ======================================================*/

export function downloadInvoicePdf(file: File): void {
  const url = URL.createObjectURL(file)
  try {
    const a = document.createElement("a")
    a.href = url
    a.download = file.name
    document.body.appendChild(a)
    a.click()
    a.remove()
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 5000)
  }
}

/** Opens the generated A4 PDF in a new tab (user can read/print from there). */
export function openInvoicePdfInNewTab(file: File): void {
  const url = URL.createObjectURL(file)
  try {
    window.open(url, "_blank", "noopener,noreferrer")
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 120_000)
  }
}

export function printInvoicePdf(file: File): void {
  const url = URL.createObjectURL(file)
  try {
    const w = window.open(url, "_blank", "noopener,noreferrer")
    if (w) {
      w.addEventListener("load", () => {
        try {
          w.print()
        } catch (_e) {
          void _e
        }
      })
    }
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 120_000)
  }
}

import jsPDF from "jspdf"
import type { CreatedOrder } from "@/services/demo-orders-create"
import { DEMO_QATAR_ZONES } from "@/data/demo-qatar-zones"
import {
  DEFAULT_INVOICE_SETTINGS,
  getInvoiceSettings,
  type InvoiceSettings,
} from "@/settings/invoice-settings"

const pad = (n: number): string => (n < 10 ? `0${n}` : String(n))

export const formatQarNumber = (v: number): string =>
  `QAR ${v.toFixed(2)}`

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

const PAGE_W_A4 = 210
const PAGE_W_THERMAL = 80
const MARGIN_A4 = 18
const MARGIN_THERMAL = 6

const _CONTENT_W_A4 = PAGE_W_A4 - MARGIN_A4 * 2
void _CONTENT_W_A4

const drawLine = (
  doc: jsPDF,
  y: number,
  pageW: number,
  margin: number
) => {
  doc.setLineWidth(0.2)
  doc.setDrawColor(170)
  doc.line(margin, y, pageW - margin, y)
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

const hexToRgb = (hex: string): { r: number; g: number; b: number } => {
  const clean = hex.replace("#", "").trim()
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean
  const n = Number.parseInt(full, 16) || 0
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

export async function generateInvoicePdf(
  order: CreatedOrder,
  options?: { settings?: InvoiceSettings }
): Promise<InvoicePdfResult> {
  const settings: InvoiceSettings = options?.settings ?? getInvoiceSettings()
  const isThermal = settings.paperSize === "80mm"
  const pageW: number = isThermal ? PAGE_W_THERMAL : PAGE_W_A4
  const margin: number = isThermal ? MARGIN_THERMAL : MARGIN_A4
  const format: "a4" | [number, number] = isThermal ? [80, 200] : "a4"
  const doc = new jsPDF({ unit: "mm", format, compress: true })
  if (isThermal) {
    doc.deletePage(1)
    doc.addPage([80, 297], "portrait")
  }
  doc.setFont("helvetica", "normal")
  const primaryRgb = hexToRgb(settings.primaryColor || DEFAULT_INVOICE_SETTINGS.primaryColor)
  let y = margin
  const rightX = pageW - margin

  if (settings.showLogo && settings.logoDataUrl) {
    try {
      const format = settings.logoDataUrl.startsWith("data:image/png") ? "PNG" : "JPEG"
      doc.addImage(settings.logoDataUrl, format, margin, y - 4, isThermal ? 20 : 32, isThermal ? 12 : 18)
      if (isThermal) y += 10
      y += 4
    } catch {
      /* skip invalid logo */
    }
  }

  doc.setFont("helvetica", "bold")
  doc.setFontSize(isThermal ? 14 : 20)
  doc.setTextColor(primaryRgb.r, primaryRgb.g, primaryRgb.b)
  doc.text(settings.companyName || DEFAULT_INVOICE_SETTINGS.companyName, margin, y)
  if (settings.companyNameArabic) {
    doc.setFontSize(isThermal ? 10 : 12)
    doc.text(settings.companyNameArabic, margin + 50, y)
  }
  y += isThermal ? 5 : 6

  doc.setFont("helvetica", "normal")
  doc.setFontSize(isThermal ? 7 : 9)
  doc.setTextColor(90)
  const meta = [settings.address, settings.phone, settings.email, settings.website].filter(Boolean)
  for (const line of meta.slice(0, isThermal ? 2 : 4)) {
    doc.text(line, margin, y)
    y += isThermal ? 2.2 : 2
  }
  y += 2

  doc.setFont("helvetica", "bold")
  doc.setFontSize(isThermal ? 11 : 14)
  doc.setTextColor(20)
  doc.text(settings.invoiceTitle || DEFAULT_INVOICE_SETTINGS.invoiceTitle, rightX, margin + (isThermal ? 2 : 4), { align: "right" })
  y += isThermal ? 6 : 8

  drawLine(doc, y, pageW, margin)
  y += isThermal ? 4 : 6

  doc.setFontSize(isThermal ? 8 : 10)
  doc.setFont("helvetica", "bold")
  doc.setTextColor(80)
  const orderHeaderLeft = margin
  const orderHeaderMid = margin + (isThermal ? 24 : 80)
  if (settings.showOrderNumber) doc.text("Order Number", orderHeaderLeft, y)
  if (settings.showOrderDate) doc.text("Date", orderHeaderMid, y)
  y += isThermal ? 2.6 : 4

  doc.setFont("helvetica", "bold")
  doc.setTextColor(20)
  doc.setFontSize(isThermal ? 9 : 12)
  if (settings.showOrderNumber) doc.text((settings.invoicePrefix || "") + order.orderNumber.replace(/^[A-Z]{2,}-/i, ""), orderHeaderLeft, y)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(isThermal ? 8 : 10)
  if (settings.showOrderDate) doc.text(formatDateLong(order.createdAt), orderHeaderMid, y)
  y += isThermal ? 4.4 : 8

  drawLine(doc, y, pageW, margin)
  y += isThermal ? 3.6 : 7

  doc.setFontSize(isThermal ? 8 : 10)
  doc.setFont("helvetica", "bold")
  doc.setTextColor(80)
  doc.text("CUSTOMER", margin, y)
  y += isThermal ? 2.6 : 5

  doc.setFont("helvetica", "bold")
  doc.setTextColor(20)
  doc.text(order.customerName, margin, y)
  y += isThermal ? 2.6 : 5
  doc.setFont("helvetica", "normal")
  doc.setTextColor(40)
  if (settings.showCustomerMobile) doc.text(`Mobile: ${order.mobileNumber}`, margin, y)
  y += isThermal ? 4 : 8

  if (settings.showDeliveryAddress) {
    doc.setFont("helvetica", "bold")
    doc.setTextColor(80)
    doc.text("DELIVERY ADDRESS", margin, y)
    y += isThermal ? 2.6 : 5

    doc.setFont("helvetica", "normal")
    doc.setTextColor(40)
    const zoneLabel = resolveZoneLabel(order.address.zone)
    const lines: string[] = []
    if (zoneLabel) lines.push(`Zone: ${zoneLabel}`)
    if (order.address.street) lines.push(`Street: ${order.address.street}`)
    if (order.address.buildingNumber) lines.push(`Building No.: ${order.address.buildingNumber}`)
    if (
      order.address.location?.locationLabel ||
      (order.address.location?.latitude != null &&
        order.address.location?.longitude != null)
    ) {
      const label =
        order.address.location.locationLabel ||
        `${order.address.location.latitude?.toFixed(5)}, ${order.address.location.longitude?.toFixed(5)}`
      lines.push(`Location: ${label}`)
    }
    if (lines.length === 0) lines.push("No address details provided.")
    for (const l of lines) {
      doc.text(l, margin, y)
      y += isThermal ? 2.6 : 5
    }
  }
  y += isThermal ? 3.2 : 6

  drawLine(doc, y, pageW, margin)
  y += isThermal ? 3.6 : 7

  doc.setFont("helvetica", "bold")
  doc.setFontSize(isThermal ? 8 : 10)
  doc.setTextColor(80)
  doc.text("ITEMS", margin, y)
  y += isThermal ? 2.6 : 6

  doc.setFontSize(isThermal ? 7 : 9)
  doc.setFont("helvetica", "bold")
  doc.setTextColor(60)
  const colProduct = margin
  const colQty = margin + (isThermal ? 36 : 100)
  const colUnit = margin + (isThermal ? 50 : 122)
  const colTotal = rightX

  doc.text("Product", colProduct, y)
  doc.text("Qty", colQty, y, { align: "right" })
  doc.text("Unit", colUnit, y, { align: "right" })
  doc.text("Total", colTotal, y, { align: "right" })
  y += isThermal ? 1.8 : 3
  drawLine(doc, y, pageW, margin)
  y += isThermal ? 2.4 : 4

  doc.setFont("helvetica", "normal")
  doc.setTextColor(20)
  for (const line of order.lines) {
    if (y > (isThermal ? 250 : 260)) {
      doc.addPage()
      y = margin + (isThermal ? 4 : 6)
    }
    doc.setFont("helvetica", "bold")
    doc.text(line.productName, colProduct, y)
    y += isThermal ? 2.6 : 5
    if (line.addons.length > 0) {
      for (const a of line.addons) {
        doc.setFont("helvetica", "italic")
        doc.setTextColor(70)
        doc.text(`+ ${a.productName}`, colProduct + 1.5, y)
        doc.setTextColor(20)
        y += isThermal ? 2.6 : 5
      }
    }
    doc.setFont("helvetica", "normal")
    doc.text(String(line.quantity), colQty, y, { align: "right" })
    doc.text(formatQarNumber(line.unitPrice), colUnit, y, { align: "right" })
    doc.text(formatQarNumber(line.lineTotal), colTotal, y, { align: "right" })
    y += isThermal ? 3.6 : 7
  }

  y += 1
  if (y > (isThermal ? 245 : 255)) {
    doc.addPage()
    y = margin + 6
  }
  drawLine(doc, y, pageW, margin)
  y += isThermal ? 3.2 : 6

  const summaryRight = rightX
  const labelX = rightX - (isThermal ? 40 : 80)

  doc.setFontSize(isThermal ? 8 : 10)
  doc.setFont("helvetica", "normal")
  doc.setTextColor(60)
  doc.text("Subtotal", labelX, y)
  doc.setTextColor(20)
  doc.text(formatQarNumber(order.subtotal), summaryRight, y, {
    align: "right",
  })
  y += isThermal ? 3.2 : 6

  if (settings.showDiscount && order.discountPercentage > 0) {
    doc.setTextColor(60)
    doc.text(
      `Discount ${order.discountPercentage}%`,
      labelX,
      y
    )
    doc.setTextColor(primaryRgb.r, primaryRgb.g, primaryRgb.b)
    doc.text(`— ${formatQarNumber(order.discountAmount)}`, summaryRight, y, {
      align: "right",
    })
    y += isThermal ? 3.2 : 6
  }

  drawLine(doc, y, pageW, margin)
  y += isThermal ? 3.2 : 6

  doc.setFont("helvetica", "bold")
  doc.setFontSize(isThermal ? 10 : 12)
  doc.setTextColor(20)
  doc.text("TOTAL", labelX, y)
  doc.setTextColor(primaryRgb.r, primaryRgb.g, primaryRgb.b)
  doc.text(formatQarNumber(order.total), summaryRight, y, { align: "right" })

  doc.setFont("helvetica", "normal")
  doc.setFontSize(isThermal ? 7 : 9)
  doc.setTextColor(120)
  const pageCount = doc.getNumberOfPages()
  const footerMain = [settings.footerText, settings.footerTextArabic].filter(Boolean).join(" · ") || `Thank you for choosing NABAT.`
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i)
    doc.text(
      `${footerMain}${isThermal ? "" : ` — Page ${i} / ${pageCount}`}`,
      pageW / 2,
      isThermal ? 290 : 292,
      { align: "center" }
    )
  }

  const blob = doc.output("blob")
  const filename = buildInvoiceFilename(order)
  const file = new File([blob], filename, { type: "application/pdf" })

  return { blob, file, filename, mime: "application/pdf" }
}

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

import { useIsMobile } from "@/hooks/use-mobile"
import { OrderDetailsHeader } from "@/components/orders/details/order-details-header"
import { OrderCustomerSection } from "@/components/orders/details/order-customer-section"
import { OrderDeliverySection } from "@/components/orders/details/order-delivery-section"
import { OrderDeliveryStatusSection } from "@/components/orders/details/order-delivery-status-section"
import { OrderPaymentSection } from "@/components/orders/details/order-payment-section"
import { PaymentVerificationDialog } from "@/components/orders/details/payment-verification-dialog"
import { OrderNotesSection } from "@/components/orders/details/order-notes-section"
import { OrderItemsSection } from "@/components/orders/details/order-items-section"
import { OrderSummarySection } from "@/components/orders/details/order-summary-section"
import { OrderInvoiceSection } from "@/components/orders/details/order-invoice-section"
import { SendInvoiceDialog } from "@/components/orders/details/send-invoice-dialog"
import { OrderActivity } from "@/components/orders/details/order-activity"
import { AddProductDialog } from "@/components/orders/details/add-product-dialog"
import { ChangeAddonDialog } from "@/components/orders/details/change-addon-dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"
import type {
  DemoOrderDetail,
  DemoOrderLineItem,
  OrderActivityEvent,
  ActivityEventType,
  ActivityFilterCategory,
  ActivityActor,
} from "@/data/demo-order-details"
import type { OrderStatus, OrderPaymentVerification, PaymentStatus } from "@/data/demo-orders"
import type { DeliveryAddress } from "@/services/demo-orders-create"
import type { VerifyPaymentResult, SendInvoiceResult } from "@/services/api/orders"
import { PAYMENT_METHOD_LABELS } from "@/data/demo-orders"
// Exigence #4: jsPDF / generateInvoicePdf local frontend generator remplacé par backend PDF officiel.
import {
  generateInvoicePdf as _legacyGenerateInvoicePdf,
  printInvoicePdf as _legacyPrintInvoicePdf,
  downloadInvoicePdf as _legacyDownloadInvoicePdf,
  type InvoicePdfResult,
} from "@/services/invoice-pdf"
import { shareInvoice, buildShareMessage, openWhatsAppWithMessage } from "@/services/share-invoice"
import type { DemoProduct, ProductCategory } from "@/data/demo-products"
import type { OrderNote, CurrentUser, NoteType, StaffRole } from "@/lib/order-note-permissions"
import { NOTE_TYPE_LABELS, STAFF_ROLE_LABELS } from "@/lib/order-note-permissions"
import * as React from "react"
import { useNavigate } from "react-router-dom"
import { USE_BACKEND_API } from "@/services/api/client"
import {
  buildBackendOrderInvoiceUrl,
  openBackendInvoiceInNewTab,
} from "@/services/api/invoice-settings"

export type UpdatedDraft = Pick<
  DemoOrderDetail,
  | "customerName"
  | "mobileNumber"
  | "customerPhone"
  | "status"
  | "address"
  | "lines"
  | "subtotal"
  | "discountPercentage"
  | "discountAmount"
  | "total"
  | "itemsCount"
  | "orderNotes"
>

export interface OrderDetailsViewProps {
  order: DemoOrderDetail
  initialActivity: OrderActivityEvent[]
  onUpdate: (updater: (draft: DemoOrderDetail) => UpdatedDraft | void) => void
  onPushActivity: (event: Omit<OrderActivityEvent, "id" | "orderId" | "createdAt"> & { createdAt?: Date }) => string
  onViewLocation?: (address: DeliveryAddress) => void
  onViewDelivery?: () => void
  className?: string
}

// Demo current user — for frontend role-based UX only.
// TODO: Django backend must enforce visibility/permissions.
const CURRENT_ACTOR: ActivityActor = { name: "Sarah", type: "staff" }
const CURRENT_USER: CurrentUser = {
  id: "staff-sarah",
  name: "Sarah",
  role: "admin",
}

function recomputeTotals(lines: DemoOrderLineItem[], discountPct: number) {
  const safeLines = Array.isArray(lines) ? lines : []
  const subtotal = safeLines.reduce((a, l) => a + l.lineTotal, 0)
  const discountAmount = Math.round((subtotal * discountPct) / 100)
  const itemsCount = safeLines.reduce((a, l) => a + l.quantity, 0)
  return {
    subtotal,
    discountAmount,
    total: Math.max(0, subtotal - discountAmount),
    itemsCount,
  }
}

function relineUnitTotals(lines: DemoOrderLineItem[]): DemoOrderLineItem[] {
  const safeLines = Array.isArray(lines) ? lines : []
  return safeLines.map((l) => {
    const safeAddons = Array.isArray(l?.addons) ? l.addons : []
    const addonsSum = safeAddons.reduce((s, a) => s + a.price, 0)
    const base = l.unitPrice - addonsSum
    const unit = Math.max(base, 0) + addonsSum
    return {
      ...l,
      unitPrice: unit,
      lineTotal: unit * l.quantity,
    }
  })
}

function cloneOrderNotes(notes: OrderNote[]): OrderNote[] {
  const safeNotes = Array.isArray(notes) ? notes : []
  return safeNotes.map((n) => ({
    ...n,
    attachments: Array.isArray(n?.attachments) ? n.attachments.map((a) => ({ ...a })) : [],
    author: n?.author ? { ...n.author } : { id: "unknown", name: "Unknown", role: "admin" as StaffRole },
    targetRoles: Array.isArray(n?.targetRoles) ? [...n.targetRoles] : [],
  }))
}

function cloneSnapshot(order: DemoOrderDetail): Snapshot {
  const safeLines = Array.isArray(order?.lines) ? order.lines : []
  return {
    customerName: order.customerName,
    mobileNumber: order.mobileNumber,
    status: order.status,
    address: {
      ...order.address,
      location: order.address.location ? { ...order.address.location } : undefined,
    },
    lines: safeLines.map((l) => {
      const safeAddons = Array.isArray(l?.addons) ? l.addons : []
      return { ...l, addons: safeAddons.map((a) => ({ ...a })) }
    }),
    discountPercentage: order.discountPercentage,
    discountInvalid: false,
  }
}

function lineCategoryFromName(name: string): ProductCategory {
  const lower = name.toLowerCase()
  if (lower.includes(" + ") || lower.includes("with pot")) return "plant_with_pot"
  if (lower.includes("pot")) return "pot"
  return "plant"
}

type Snapshot = {
  customerName: string
  mobileNumber: string
  status: OrderStatus
  address: DeliveryAddress
  lines: DemoOrderLineItem[]
  discountPercentage: number
  discountInvalid: boolean
}

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

function roleLabels(roles: StaffRole[]): string {
  return roles.map((r) => STAFF_ROLE_LABELS[r] ?? r).join(", ")
}

export function OrderDetailsView({
  order,
  initialActivity,
  onUpdate,
  onPushActivity,
  onViewLocation,
  onViewDelivery,
  className,
}: OrderDetailsViewProps) {
  const isMobile = useIsMobile()
  const navigate = useNavigate()
  const [editing, setEditing] = React.useState(false)
  const [busy, setBusy] = React.useState<{
    print?: boolean
    download?: boolean
    share?: boolean
    discount?: boolean
  }>({})
  const [filter, setFilter] = React.useState<ActivityFilterCategory>("all")
  const [mobileTab, setMobileTab] = React.useState<"details" | "activity">("details")
  const cached = React.useRef<InvoicePdfResult | null>(null)

  const [snapshot, setSnapshot] = React.useState<Snapshot | null>(null)

  const [addProductOpen, setAddProductOpen] = React.useState(false)
  const [changeAddonTarget, setChangeAddonTarget] = React.useState<{
    lineId: string
    productName: string
    category: ProductCategory
    currentAddonIds: string[]
  } | null>(null)

  const push = React.useCallback(
    (
      data: Omit<OrderActivityEvent, "id" | "orderId" | "createdAt"> & {
        createdAt?: Date
      }
    ) => {
      const id = onPushActivity(data)
      return id
    },
    [onPushActivity]
  )

  const [paymentVerifyOpen, setPaymentVerifyOpen] = React.useState(false)
  const [sendInvoiceOpen, setSendInvoiceOpen] = React.useState(false)
  // Set when payment verification succeeds; the Send Invoice dialog is opened
  // only after the verification dialog has fully closed (no overlapping dialogs).
  const openSendInvoiceAfterVerifyRef = React.useRef(false)

  React.useEffect(() => {
    if (!paymentVerifyOpen && openSendInvoiceAfterVerifyRef.current) {
      openSendInvoiceAfterVerifyRef.current = false
      setSendInvoiceOpen(true)
    }
  }, [paymentVerifyOpen])

  const handlePaymentVerified = React.useCallback((res: VerifyPaymentResult) => {
    const v = res.verification
    if (!v) return
    onUpdate((draft) => {
      draft.paymentVerification = v as OrderPaymentVerification
      draft.paymentVerified = true
      // PAID != PAYMENT VERIFIED. Only adopt a canonical financial status when
      // the backend actually returns one; never derive it from verification.
      // When the response has no paymentStatus, leave the existing financial
      // status unchanged until authoritative backend data provides a new value.
      if (res.paymentStatus) {
        draft.paymentStatus = res.paymentStatus
      }
      draft.paymentMethod = v.paymentMethod
      draft.paymentVerifiedBy = v.verifiedBy
      draft.paymentVerifiedAt = v.verifiedAt
    })
    try {
      const amtLabel = `QAR ${Number(v.amountReceived ?? 0).toFixed(2)}`
      const methodLabel = (PAYMENT_METHOD_LABELS as Record<string, string>)[v.paymentMethod] ?? v.paymentMethod
      push({
        type: "payment_verified",
        title: "Payment verified",
        description: `${methodLabel} · ${amtLabel}${v.reference ? ` · Ref: ${v.reference}` : ""}${v.verifiedBy?.name ? ` · by ${v.verifiedBy.name}` : ""}`,
        actor: CURRENT_ACTOR,
        metadata: {
          method: v.paymentMethod,
          amount: v.amountReceived,
          reference: v.reference ?? null,
          verifier: v.verifiedBy?.name ?? null,
        },
      })
    } catch { /* ignore */ }
    // §7 — after a successful verification, automatically OPEN the Send Invoice
    // flow. The staff still chooses the destination and clicks Send Invoice.
    openSendInvoiceAfterVerifyRef.current = true
  }, [onUpdate, push])

  const handleInvoiceSent = React.useCallback((res: SendInvoiceResult) => {
    // Reconcile the invoice payment badge from the backend-authoritative status.
    if (res.paymentStatus) {
      const status = res.paymentStatus as PaymentStatus
      onUpdate((draft) => {
        draft.paymentStatus = status
      })
    }
    try {
      push({
        type: "invoice_sent",
        title: "Invoice sent",
        description: res.maskedPhone
          ? `Invoice ${order.orderNumber} sent to ${res.maskedPhone}`
          : `Invoice ${order.orderNumber} sent`,
        actor: CURRENT_ACTOR,
        metadata: {
          invoiceNumber: order.orderNumber,
          destination: res.destination ?? null,
          maskedPhone: res.maskedPhone ?? null,
        },
      })
    } catch { /* ignore */ }
  }, [onUpdate, push, order.orderNumber])

  // Live notes state (mutable independently of Edit Mode)
  const [liveNotes, setLiveNotes] = React.useState<OrderNote[]>(() =>
    cloneOrderNotes(order.orderNotes)
  )
  React.useEffect(() => {
    setLiveNotes(cloneOrderNotes(order.orderNotes))
  }, [order.id, order.orderNotes])

  React.useEffect(() => {
    setEditing(false)
    setSnapshot(null)
    setMobileTab("details")
    setFilter("all")
    cached.current = null
    setAddProductOpen(false)
    setChangeAddonTarget(null)
    setSendInvoiceOpen(false)
    openSendInvoiceAfterVerifyRef.current = false
  }, [order.id])

  const liveSnapshot = React.useMemo<Snapshot>(() => {
    if (editing && snapshot) return snapshot
    return cloneSnapshot(order)
  }, [editing, snapshot, order])

  // Totals for live edit preview
  const displayTotals = React.useMemo(() => {
    const snap = snapshot
    if (editing && snap) {
      const effectivePct = snap.discountInvalid ? 0 : snap.discountPercentage
      const raw = recomputeTotals(snap.lines, snap.discountPercentage)
      const effective = recomputeTotals(snap.lines, effectivePct)
      return {
        subtotal: raw.subtotal,
        discountPercentage: snap.discountPercentage,
        discountAmount: snap.discountInvalid ? raw.discountAmount : effective.discountAmount,
        total: snap.discountInvalid ? raw.total : effective.total,
        itemsCount: raw.itemsCount,
      }
    }
    return {
      subtotal: order.subtotal,
      discountPercentage: order.discountPercentage,
      discountAmount: order.discountAmount,
      total: order.total,
      itemsCount: order.itemsCount,
    }
  }, [editing, snapshot, order])

  const draftAsOrderForInvoice = React.useMemo(() => {
    const l = liveSnapshot
    return {
      orderNumber: order.orderNumber,
      customerName: l.customerName,
      mobileNumber: l.mobileNumber,
      address: l.address,
      lines: l.lines.map((l) => ({
        productId: l.productId,
        productName: l.productName,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        addons: l.addons,
        lineTotal: l.lineTotal,
      })),
      subtotal: displayTotals.subtotal,
      selectedDiscount: null,
      discountPercentage: liveSnapshot.discountPercentage,
      discountAmount: displayTotals.discountAmount,
      total: displayTotals.total,
      createdAt: order.createdAt,
    }
  }, [liveSnapshot, order.orderNumber, order.createdAt, displayTotals])

  const getOrBuildInvoice = React.useCallback(async () => {
    const hit = cached.current
    if (hit && hit.filename.includes(order.orderNumber)) return hit
    // Exigence #4: USE_BACKEND_API=true → pas de génération locale (jsPDF), stub minimal.
    if (USE_BACKEND_API) {
      const url = buildBackendOrderInvoiceUrl(order.id ?? order.orderNumber, {
        useOrderNumber: typeof order.id === "undefined" || String(order.id).length === 0,
      })
      const stub: InvoicePdfResult = {
        file: new File([""], `${order.orderNumber}-invoice.pdf`, { type: "application/pdf" }),
        url,
        filename: `${order.orderNumber}-invoice.pdf`,
      }
      cached.current = stub
      return stub
    }
    const built = await _legacyGenerateInvoicePdf(draftAsOrderForInvoice)
    cached.current = built
    return built
  }, [draftAsOrderForInvoice, order.id, order.orderNumber])

  const handlePrint = React.useCallback(async () => {
    try {
      setBusy((b) => ({ ...b, print: true }))
      let inv: InvoicePdfResult
      if (USE_BACKEND_API) {
        // Exigence #6: pas de génération frontend → ouvre backend URL PDF officiel.
        const url = buildBackendOrderInvoiceUrl(order.id ?? order.orderNumber, {
          useOrderNumber: typeof order.id === "undefined" || String(order.id).length === 0,
        })
        openBackendInvoiceInNewTab(url)
        inv = {
          file: new File([""], `${order.orderNumber}-invoice.pdf`, { type: "application/pdf" }),
          url,
          filename: `${order.orderNumber}-invoice.pdf`,
        }
      } else {
        inv = await getOrBuildInvoice()
        _legacyPrintInvoicePdf(inv.file)
      }
      push({
        type: "invoice_printed",
        title: "Invoice printed",
        description: `Invoice ${order.orderNumber}`,
        actor: CURRENT_ACTOR,
        metadata: { invoiceNumber: order.orderNumber, filename: inv.filename },
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      console.error("[invoice-print]", msg)
    } finally {
      setBusy((b) => ({ ...b, print: false }))
    }
  }, [getOrBuildInvoice, order.id, order.orderNumber, push])

  const handleDownload = React.useCallback(async () => {
    try {
      setBusy((b) => ({ ...b, download: true }))
      let inv: InvoicePdfResult
      if (USE_BACKEND_API) {
        // Exigence #6: window.open backend URL officiel.
        const url = buildBackendOrderInvoiceUrl(order.id ?? order.orderNumber, {
          useOrderNumber: typeof order.id === "undefined" || String(order.id).length === 0,
        })
        openBackendInvoiceInNewTab(url)
        inv = {
          file: new File([""], `${order.orderNumber}-invoice.pdf`, { type: "application/pdf" }),
          url,
          filename: `${order.orderNumber}-invoice.pdf`,
        }
      } else {
        inv = await getOrBuildInvoice()
        _legacyDownloadInvoicePdf(inv.file)
      }
      push({
        type: "invoice_downloaded",
        title: "Invoice downloaded",
        description: inv.filename,
        actor: CURRENT_ACTOR,
        metadata: { invoiceNumber: order.orderNumber, filename: inv.filename },
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      console.error("[invoice-download]", msg)
    } finally {
      setBusy((b) => ({ ...b, download: false }))
    }
  }, [getOrBuildInvoice, order.id, order.orderNumber, push])

  const handleShare = React.useCallback(async () => {
    try {
      setBusy((b) => ({ ...b, share: true }))
      if (USE_BACKEND_API) {
        // Exigence #6: pas de génération frontend blob, fallback share URL backend + message.
        const url = buildBackendOrderInvoiceUrl(order.id ?? order.orderNumber, {
          useOrderNumber: typeof order.id === "undefined" || String(order.id).length === 0,
        })
        const msg = buildShareMessage(draftAsOrderForInvoice)
        openWhatsAppWithMessage(msg + "\n\nPDF: " + url)
      } else {
        const inv = await getOrBuildInvoice()
        await shareInvoice({ order: draftAsOrderForInvoice, pdfFile: inv.file })
      }
      push({
        type: "invoice_shared",
        title: "Invoice shared",
        description: `Invoice ${order.orderNumber}`,
        actor: CURRENT_ACTOR,
        metadata: { invoiceNumber: order.orderNumber },
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      console.error("[invoice-share]", msg)
    } finally {
      setBusy((b) => ({ ...b, share: false }))
    }
  }, [draftAsOrderForInvoice, getOrBuildInvoice, order.id, order.orderNumber, push])

  const beginEdit = () => {
    setSnapshot(cloneSnapshot(order))
    setEditing(true)
  }

  const cancelEdit = () => {
    setSnapshot(null)
    setEditing(false)
    setChangeAddonTarget(null)
    setAddProductOpen(false)
  }

  const applySnapshot = (updater: (s: Snapshot) => Snapshot, invalidateDiscount = false) => {
    setSnapshot((prev) => {
      const base = prev ?? cloneSnapshot(order)
      const next = updater(base)
      if (invalidateDiscount) next.discountInvalid = true
      return next
    })
  }

  const setCustomer = (v: string) =>
    applySnapshot((s) => ({ ...s, customerName: v }))
  const setMobile = (v: string) =>
    applySnapshot((s) => ({ ...s, mobileNumber: v }))
  const setStatus = (v: OrderStatus) =>
    applySnapshot((s) => ({ ...s, status: v }))
  const setZone = (v: string) =>
    applySnapshot((s) => ({ ...s, address: { ...s.address, zone: v || null } }))
  const setStreet = (v: string) =>
    applySnapshot((s) => ({ ...s, address: { ...s.address, street: v || null } }))
  const setBuilding = (v: string) =>
    applySnapshot((s) => ({
      ...s,
      address: { ...s.address, buildingNumber: v || null },
    }))

  const handleChangeLocation = () => {
    applySnapshot((s) => {
      const rand = (min: number, max: number) => +(min + Math.random() * (max - min)).toFixed(4)
      return {
        ...s,
        address: {
          ...s.address,
          location: {
            latitude: rand(25.2, 25.4),
            longitude: rand(51.4, 51.6),
            locationLabel: "Updated drop pin",
          },
        },
      }
    })
  }

  const setQty = (lineId: string, qty: number) => {
    applySnapshot((s) => {
      const lines = relineUnitTotals(
        s.lines.map((l) =>
          l.lineId === lineId ? { ...l, quantity: Math.max(1, qty) } : l
        )
      )
      return { ...s, lines }
    }, true)
  }

  const removeLine = (lineId: string) => {
    applySnapshot(
      (s) => ({
        ...s,
        lines: relineUnitTotals(s.lines.filter((l) => l.lineId !== lineId)),
      }),
      true
    )
  }

  const toggleAddon = (lineId: string) => {
    openChangeAddon(lineId)
  }

  const addAddonToLine = (
    lineId: string,
    addon: { productId: string; productName: string; price: number }
  ) => {
    applySnapshot((s) => {
      const lines = s.lines.map((l) => {
        if (l.lineId !== lineId) return l
        if (l.addons.some((a) => a.productId === addon.productId)) return l
        const addonObj = {
          productId: addon.productId,
          productName: addon.productName,
          price: addon.price,
          imagePrompt: addon.productName,
        }
        const newAddons = [...l.addons, addonObj]
        const oldSum = l.addons.reduce((x, a) => x + a.price, 0)
        const newSum = newAddons.reduce((x, a) => x + a.price, 0)
        const delta = newSum - oldSum
        const newUnit = Math.max(0, l.unitPrice + delta)
        return {
          ...l,
          addons: newAddons,
          unitPrice: newUnit,
          lineTotal: newUnit * l.quantity,
        }
      })
      return { ...s, lines }
    }, true)
  }

  const removeAddonFromLine = (lineId: string, addonProductId: string) => {
    applySnapshot((s) => {
      const lines = s.lines.map((l) => {
        if (l.lineId !== lineId) return l
        const target = l.addons.find((a) => a.productId === addonProductId)
        if (!target) return l
        const newAddons = l.addons.filter((a) => a.productId !== addonProductId)
        const oldSum = l.addons.reduce((x, a) => x + a.price, 0)
        const newSum = newAddons.reduce((x, a) => x + a.price, 0)
        const delta = newSum - oldSum
        const newUnit = Math.max(0, l.unitPrice + delta)
        return {
          ...l,
          addons: newAddons,
          unitPrice: newUnit,
          lineTotal: newUnit * l.quantity,
        }
      })
      return { ...s, lines }
    }, true)
  }

  const openChangeAddon = (lineId: string) => {
    const line = (snapshot ?? liveSnapshot).lines.find((l) => l.lineId === lineId)
    if (!line) return
    setChangeAddonTarget({
      lineId,
      productName: line.productName,
      category: lineCategoryFromName(line.productName),
      currentAddonIds: line.addons.map((a) => a.productId),
    })
  }

  const handleSelectAddon = (
    addon: { productId: string; productName: string; price: number } | null
  ) => {
    const t = changeAddonTarget
    if (!t) return
    if (addon) {
      addAddonToLine(t.lineId, addon)
    }
  }

  const handleAddProduct = (product: DemoProduct) => {
    applySnapshot((s) => {
      const line: DemoOrderLineItem = {
        lineId: `new-${uid()}`,
        productId: product.id,
        productName: product.name,
        quantity: 1,
        unitPrice: product.price,
        addons: [],
        lineTotal: product.price,
      }
      return { ...s, lines: relineUnitTotals([...s.lines, line]) }
    }, true)
    setAddProductOpen(false)
  }

  const handleCheckDiscount = async () => {
    setBusy((b) => ({ ...b, discount: true }))
    await new Promise((r) => setTimeout(r, 350))
    setSnapshot((prev) => {
      if (!prev) return prev
      const snap = cloneSnapshot(order)
      return {
        ...prev,
        discountPercentage: snap.discountPercentage,
        discountInvalid: false,
      }
    })
    push({
      type: "discount_checked",
      title: "Discount rechecked",
      description: `Discount validated against edited order.`,
      actor: CURRENT_ACTOR,
    })
    setBusy((b) => ({ ...b, discount: false }))
  }

  // ========= Order Notes handlers (outside Edit Mode) =========
  const persistNotes = (next: OrderNote[]) => {
    setLiveNotes(next)
    onUpdate((draft) => {
      draft.orderNotes = cloneOrderNotes(next)
    })
  }

  const handleAddNote = (note: OrderNote) => {
    const next = [...liveNotes, note]
    persistNotes(next)
    const typeLabel = NOTE_TYPE_LABELS[note.type as NoteType] ?? note.type
    const descLines = [
      `Type: ${typeLabel}`,
      note.targetRoles.length > 0 ? `Assigned to: ${roleLabels(note.targetRoles)}` : null,
      note.attachments.length > 0 ? `${note.attachments.length} photo(s) attached` : null,
    ].filter(Boolean) as string[]
    push({
      type: "note_created",
      title: "Order note added",
      description: descLines.join("\n"),
      actor: { name: note.author.name, type: "staff" },
      metadata: {
        noteId: note.id,
        noteType: note.type,
        targetRoles: note.targetRoles,
        attachmentsCount: note.attachments.length,
      },
      createdAt: note.createdAt,
    })
  }

  const handleEditNote = (note: OrderNote) => {
    const idx = liveNotes.findIndex((n) => n.id === note.id)
    if (idx === -1) return
    const previous = liveNotes[idx]
    const next = liveNotes.map((n, i) => (i === idx ? note : n))
    persistNotes(next)
    const typeLabel = NOTE_TYPE_LABELS[note.type as NoteType] ?? note.type
    push({
      type: "note_updated",
      title: "Order note updated",
      description: [
        `Type: ${typeLabel}`,
        note.targetRoles.length > 0 ? `Assigned to: ${roleLabels(note.targetRoles)}` : null,
        note.attachments.length > 0 ? `${note.attachments.length} photo(s) attached` : null,
      ]
        .filter(Boolean)
        .join("\n"),
      actor: CURRENT_ACTOR,
      metadata: {
        noteId: note.id,
        noteType: note.type,
        targetRoles: note.targetRoles,
        attachmentsCount: note.attachments.length,
        previousType: previous.type,
      },
      createdAt: note.updatedAt,
    })
  }

  const handleDeleteNote = (noteId: string) => {
    const target = liveNotes.find((n) => n.id === noteId)
    if (!target) return
    const next = liveNotes.filter((n) => n.id !== noteId)
    persistNotes(next)
    const typeLabel = NOTE_TYPE_LABELS[target.type as NoteType] ?? target.type
    push({
      type: "note_deleted",
      title: "Order note deleted",
      description: `Type: ${typeLabel}`,
      actor: CURRENT_ACTOR,
      metadata: {
        noteId: target.id,
        noteType: target.type,
      },
    })
  }

  const save = () => {
    if (!snapshot) return
    const eventsToPush: Array<{
      type: ActivityEventType
      title: string
      description: string
      metadata?: Record<string, unknown>
    }> = []

    if (snapshot.customerName !== order.customerName) {
      eventsToPush.push({
        type: "customer_updated",
        title: "Customer updated",
        description: `Name:\n${order.customerName} → ${snapshot.customerName}`,
        metadata: { oldValue: order.customerName, newValue: snapshot.customerName },
      })
    }
    if (snapshot.mobileNumber !== order.mobileNumber) {
      eventsToPush.push({
        type: "mobile_updated",
        title: "Mobile updated",
        description: `${order.mobileNumber} → ${snapshot.mobileNumber}`,
        metadata: { oldValue: order.mobileNumber, newValue: snapshot.mobileNumber },
      })
    }
    if (snapshot.status !== order.status) {
      eventsToPush.push({
        type: "status_changed",
        title: "Status changed",
        description: `${order.status} → ${snapshot.status}`,
        metadata: { oldValue: order.status, newValue: snapshot.status },
      })
    }

    const addrChanged =
      snapshot.address.zone !== order.address.zone ||
      snapshot.address.street !== order.address.street ||
      snapshot.address.buildingNumber !== order.address.buildingNumber
    if (addrChanged) {
      const describe = (a: DeliveryAddress) =>
        [
          a.zone && `Zone ${String(a.zone).replace(/^Zone\s*/i, "")}`,
          a.street,
          a.buildingNumber && `Building ${a.buildingNumber}`,
        ]
          .filter(Boolean)
          .join(" · ")
      const parts: string[] = []
      if (snapshot.address.zone !== order.address.zone)
        parts.push(`Zone ${order.address.zone ?? "—"} → Zone ${snapshot.address.zone ?? "—"}`)
      if (snapshot.address.street !== order.address.street)
        parts.push(`Street ${order.address.street ?? "—"} → ${snapshot.address.street ?? "—"}`)
      if (snapshot.address.buildingNumber !== order.address.buildingNumber)
        parts.push(`Building ${order.address.buildingNumber ?? "—"} → ${snapshot.address.buildingNumber ?? "—"}`)
      eventsToPush.push({
        type: "location_updated",
        title: "Delivery address updated",
        description: parts.join("\n") || `${describe(order.address)} → ${describe(snapshot.address)}`,
        metadata: { oldValue: order.address, newValue: snapshot.address },
      })
      if (snapshot.address.zone !== order.address.zone) {
        eventsToPush.push({
          type: "zone_updated",
          title: "Zone updated",
          description: `${order.address.zone ?? "—"} → ${snapshot.address.zone ?? "—"}`,
          metadata: { oldValue: order.address.zone, newValue: snapshot.address.zone },
        })
      }
      if (snapshot.address.street !== order.address.street) {
        eventsToPush.push({
          type: "street_updated",
          title: "Street updated",
          description: `${order.address.street ?? "—"} → ${snapshot.address.street ?? "—"}`,
          metadata: { oldValue: order.address.street, newValue: snapshot.address.street },
        })
      }
      if (snapshot.address.buildingNumber !== order.address.buildingNumber) {
        eventsToPush.push({
          type: "building_updated",
          title: "Building updated",
          description: `${order.address.buildingNumber ?? "—"} → ${snapshot.address.buildingNumber ?? "—"}`,
          metadata: {
            oldValue: order.address.buildingNumber,
            newValue: snapshot.address.buildingNumber,
          },
        })
      }
    }

    const loc = order.address.location
    const nloc = snapshot.address.location
    const locChanged =
      (loc?.latitude ?? null) !== (nloc?.latitude ?? null) ||
      (loc?.longitude ?? null) !== (nloc?.longitude ?? null) ||
      (loc?.locationLabel ?? null) !== (nloc?.locationLabel ?? null)
    if (locChanged) {
      eventsToPush.push({
        type: "location_updated",
        title: "Delivery location updated",
        description:
          [
            nloc?.locationLabel,
            nloc?.latitude != null ? `lat ${nloc.latitude.toFixed(4)}` : null,
            nloc?.longitude != null ? `lng ${nloc.longitude.toFixed(4)}` : null,
          ]
            .filter(Boolean)
            .join(" · ") || "Location pin updated.",
        metadata: { oldValue: loc, newValue: nloc },
      })
    }

    for (const nl of snapshot.lines) {
      const old = order.lines.find((o) => o.lineId === nl.lineId)
      if (!old) {
        eventsToPush.push({
          type: "item_added",
          title: "Order item added",
          description: `${nl.productName}\nQty ${nl.quantity}\n${nl.unitPrice.toFixed(2)} QAR`,
          metadata: { lineId: nl.lineId, quantity: nl.quantity, unitPrice: nl.unitPrice },
        })
        continue
      }
      if (old.quantity !== nl.quantity) {
        eventsToPush.push({
          type: "quantity_changed",
          title: "Quantity updated",
          description: `${nl.productName}\n${old.quantity} → ${nl.quantity}`,
          metadata: { lineId: nl.lineId, oldValue: old.quantity, newValue: nl.quantity },
        })
      }
      const oldAddonIds = new Set(old.addons.map((a) => a.productId))
      const newAddonIds = new Set(nl.addons.map((a) => a.productId))
      const oldAddonMap = new Map(old.addons.map((a) => [a.productId, a]))
      const newAddonMap = new Map(nl.addons.map((a) => [a.productId, a]))
      for (const id of Array.from(newAddonIds)) {
        if (!oldAddonIds.has(id)) {
          const a = newAddonMap.get(id)!
          eventsToPush.push({
            type: "addon_added",
            title: "Add-on added",
            description: `${a.productName} added to ${nl.productName}`,
            metadata: { lineId: nl.lineId, addon: a.productName },
          })
        }
      }
      for (const id of Array.from(oldAddonIds)) {
        if (!newAddonIds.has(id)) {
          const a = oldAddonMap.get(id)!
          eventsToPush.push({
            type: "addon_removed",
            title: "Add-on removed",
            description: `${a.productName} removed from ${nl.productName}`,
            metadata: { lineId: nl.lineId, addon: a.productName },
          })
        }
      }
    }
    for (const ol of order.lines) {
      const still = snapshot.lines.find((n) => n.lineId === ol.lineId)
      if (!still) {
        eventsToPush.push({
          type: "item_removed",
          title: "Order item removed",
          description: `${ol.productName}`,
          metadata: { lineId: ol.lineId, productName: ol.productName },
        })
      }
    }

    if (snapshot.discountInvalid) {
      eventsToPush.push({
        type: "discount_removed",
        title: "Discount invalidated",
        description: `Discount required recheck after edits.`,
        metadata: { invalidated: true },
      })
    }

    const finalDiscountPct = snapshot.discountInvalid ? 0 : snapshot.discountPercentage
    const totals = recomputeTotals(snapshot.lines, finalDiscountPct)

    onUpdate((draft) => {
      draft.customerName = snapshot.customerName
      draft.customerPhone = snapshot.mobileNumber
      draft.mobileNumber = snapshot.mobileNumber
      draft.status = snapshot.status
      draft.address = snapshot.address
      draft.lines = snapshot.lines
      draft.subtotal = totals.subtotal
      draft.discountPercentage = finalDiscountPct
      draft.discountAmount = totals.discountAmount
      draft.total = totals.total
      draft.itemsCount = totals.itemsCount
      draft.orderNotes = cloneOrderNotes(liveNotes)
    })

    for (const e of eventsToPush) push(e)
    setSnapshot(null)
    setEditing(false)
    setChangeAddonTarget(null)
    setAddProductOpen(false)
  }

  const invoiceDisabled = editing

  const sidebarThemeOverride =
    "bg-sidebar text-sidebar-foreground [&_.text-foreground]:text-sidebar-foreground [&_.text-muted-foreground]:text-sidebar-foreground/60 [&_.bg-muted]:bg-sidebar-accent [&_.bg-muted.text-muted-foreground]:text-sidebar-accent-foreground [&_section]:border-t-sidebar-border [&_section.border-t]:border-t-sidebar-border [&_img.border-border]:border-sidebar-border [&_hr]:bg-sidebar-border [&_[role=separator]]:bg-sidebar-border [&_div.rounded-lg.border.border-border.border-border]:border-sidebar-border [&_div.bg-card.bg-card]:bg-card [&_.h-px.bg-border]:bg-sidebar-border [&_label]:text-sidebar-foreground/60 [&_.border-border.border-border]:border-sidebar-border"

  const view = (
    <div className="flex min-h-0 flex-1 w-full flex-col overflow-hidden bg-background">
      <div className="grid min-h-0 flex-1 w-full overflow-hidden grid-cols-1 xl:grid-cols-[minmax(0,1fr)_420px] hidden md:grid">
        <div className={cn("min-h-0 min-w-0 flex flex-col overflow-hidden xl:border-r border-sidebar-border", sidebarThemeOverride)}>
          <div className="shrink-0 border-b border-sidebar-border px-4 py-4 sm:px-5 sm:py-5 xl:px-6 xl:py-5">
            <OrderDetailsHeader
              orderNumber={order.orderNumber}
              createdAt={order.createdAt}
              status={liveSnapshot.status}
              editing={editing}
              onEdit={beginEdit}
              onCancelEdit={cancelEdit}
              onSave={save}
              onStatusChange={setStatus}
              className="!border-b-0 !bg-transparent !p-0 !pb-0"
            />
          </div>
          <ScrollArea className="min-h-0 flex-1">
            <div className="flex flex-col gap-0 divide-y divide-sidebar-border px-4 py-0 sm:px-5 xl:px-6 xl:pr-5">
              <OrderCustomerSection
                customerName={liveSnapshot.customerName}
                mobileNumber={liveSnapshot.mobileNumber}
                editing={editing}
                onCustomerNameChange={setCustomer}
                onMobileChange={setMobile}
                className="!border-t-0"
              />
              <OrderDeliverySection
                address={liveSnapshot.address}
                editing={editing}
                onZoneChange={setZone}
                onStreetChange={setStreet}
                onBuildingChange={setBuilding}
                onViewLocation={() => onViewLocation?.(liveSnapshot.address)}
                onChangeLocation={handleChangeLocation}
                className="!border-t-0"
              />
              <OrderDeliveryStatusSection
                delivery={liveSnapshot.delivery}
                onViewDelivery={onViewDelivery}
                className="!border-t-0"
              />
              <OrderPaymentSection
                order={order}
                orderTotal={displayTotals.total}
                onValidate={() => setPaymentVerifyOpen(true)}
                className="!border-t-0"
              />
              <OrderNotesSection
                notes={liveNotes}
                orderId={order.id}
                currentUser={CURRENT_USER}
                editing={editing}
                onAddNote={handleAddNote}
                onEditNote={handleEditNote}
                onDeleteNote={handleDeleteNote}
                className="!border-t-0"
              />
              <OrderItemsSection
                lines={liveSnapshot.lines}
                editing={editing}
                onQuantityChange={setQty}
                onRemoveLine={removeLine}
                onToggleAddon={toggleAddon}
                onChangeAddon={openChangeAddon}
                onAddProduct={() => setAddProductOpen(true)}
                onRemoveAddon={removeAddonFromLine}
                onAddAddon={openChangeAddon}
                className="!border-t-0"
              />
              <OrderSummarySection
                subtotal={displayTotals.subtotal}
                discountPercentage={displayTotals.discountPercentage}
                discountAmount={displayTotals.discountAmount}
                total={displayTotals.total}
                discountInvalid={editing ? snapshot?.discountInvalid ?? false : false}
                onCheckDiscount={handleCheckDiscount}
                discountBusy={busy.discount}
                className="!border-t-0"
              />
              <OrderInvoiceSection
                orderNumber={order.orderNumber}
                paymentStatus={order.paymentStatus}
                onPrint={handlePrint}
                onDownload={handleDownload}
                onSend={() => setSendInvoiceOpen(true)}
                onShare={handleShare}
                busyPrint={busy.print}
                busyDownload={busy.download}
                busyShare={busy.share}
                disabled={invoiceDisabled}
                className="!border-t-0"
              />
            </div>
          </ScrollArea>
        </div>

        <aside className="hidden xl:flex min-h-0 flex-col xl:border-l border-border bg-background overflow-y-auto">
          <div className="w-full max-w-full xl:w-[420px] mx-auto h-full min-h-0">
            <OrderActivity
              events={initialActivity}
              filter={filter}
              onFilterChange={setFilter}
              className="min-h-0 h-full flex-1 bg-transparent"
              headerClassName="!bg-transparent"
            />
          </div>
        </aside>
      </div>

      {isMobile && (
        <div className="flex flex-col border-t border-border md:hidden flex-1 min-h-0">
          <div className="flex items-center gap-1 border-b border-border px-2 py-1.5">
            <button
              type="button"
              onClick={() => navigate("/orders", { replace: true })}
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-foreground/80 transition hover:bg-muted hover:text-foreground"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>
              Orders
            </button>
          </div>
          <div
            role="tablist"
            className="grid grid-cols-2 border-b border-border bg-background"
          >
            {(["details", "activity"] as const).map((t) => (
              <button
                key={t}
                role="tab"
                aria-selected={mobileTab === t}
                type="button"
                onClick={() => setMobileTab(t)}
                className={cn(
                  "relative h-11 text-xs font-medium capitalize text-muted-foreground transition",
                  mobileTab === t && "text-foreground"
                )}
              >
                {t}
                {mobileTab === t && (
                  <span className="absolute inset-x-6 bottom-0 h-0.5 bg-primary rounded-full" />
                )}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 md:hidden overflow-y-auto">
            {mobileTab === "details" ? (
              <div className={cn("md:hidden flex flex-col gap-0 divide-y divide-sidebar-border", sidebarThemeOverride)}>
                <div className="shrink-0 border-b border-sidebar-border px-4 py-4 sm:px-5">
                  <OrderDetailsHeader
                    orderNumber={order.orderNumber}
                    createdAt={order.createdAt}
                    status={liveSnapshot.status}
                    editing={editing}
                    onEdit={beginEdit}
                    onCancelEdit={cancelEdit}
                    onSave={save}
                    onStatusChange={setStatus}
                    className="!border-b-0 !bg-transparent !p-0 !pb-0"
                  />
                </div>
                <div className="flex flex-col gap-0 divide-y divide-sidebar-border">
                  <OrderCustomerSection
                    customerName={liveSnapshot.customerName}
                    mobileNumber={liveSnapshot.mobileNumber}
                    editing={editing}
                    onCustomerNameChange={setCustomer}
                    onMobileChange={setMobile}
                    className="!border-t-0"
                  />
                  <OrderDeliverySection
                    address={liveSnapshot.address}
                    editing={editing}
                    onZoneChange={setZone}
                    onStreetChange={setStreet}
                    onBuildingChange={setBuilding}
                    onViewLocation={() => onViewLocation?.(liveSnapshot.address)}
                    onChangeLocation={handleChangeLocation}
                    className="!border-t-0"
                  />
                  <OrderDeliveryStatusSection
                    delivery={liveSnapshot.delivery}
                    onViewDelivery={onViewDelivery}
                    className="!border-t-0"
                  />
                  <OrderPaymentSection
                    order={order}
                    orderTotal={displayTotals.total}
                    onValidate={() => setPaymentVerifyOpen(true)}
                    className="!border-t-0"
                  />
                  <OrderNotesSection
                    notes={liveNotes}
                    orderId={order.id}
                    currentUser={CURRENT_USER}
                    editing={editing}
                    onAddNote={handleAddNote}
                    onEditNote={handleEditNote}
                    onDeleteNote={handleDeleteNote}
                    className="!border-t-0"
                  />
                  <OrderItemsSection
                    lines={liveSnapshot.lines}
                    editing={editing}
                    onQuantityChange={setQty}
                    onRemoveLine={removeLine}
                    onToggleAddon={toggleAddon}
                    onChangeAddon={openChangeAddon}
                    onAddProduct={() => setAddProductOpen(true)}
                    onRemoveAddon={removeAddonFromLine}
                    onAddAddon={openChangeAddon}
                    className="!border-t-0"
                  />
                  <OrderSummarySection
                    subtotal={displayTotals.subtotal}
                    discountPercentage={displayTotals.discountPercentage}
                    discountAmount={displayTotals.discountAmount}
                    total={displayTotals.total}
                    discountInvalid={editing ? snapshot?.discountInvalid ?? false : false}
                    onCheckDiscount={handleCheckDiscount}
                    discountBusy={busy.discount}
                    className="!border-t-0"
                  />
                  <OrderInvoiceSection
                    orderNumber={order.orderNumber}
                    paymentStatus={order.paymentStatus}
                    onPrint={handlePrint}
                    onDownload={handleDownload}
                    onSend={() => setSendInvoiceOpen(true)}
                    onShare={handleShare}
                    busyPrint={busy.print}
                    busyDownload={busy.download}
                    busyShare={busy.share}
                    disabled={invoiceDisabled}
                    className="!border-t-0"
                  />
                </div>
              </div>
            ) : (
              <div className="md:hidden h-full min-h-0">
                <OrderActivity
                  events={initialActivity}
                  filter={filter}
                  onFilterChange={setFilter}
                  className="h-full min-h-0"
                  headerClassName="!border-b-0 !bg-transparent"
                />
              </div>
            )}
          </div>
        </div>
      )}

      <AddProductDialog
        open={addProductOpen}
        onOpenChange={setAddProductOpen}
        onAdd={handleAddProduct}
      />
      {changeAddonTarget && (
        <ChangeAddonDialog
          open={!!changeAddonTarget}
          onOpenChange={(v) => !v && setChangeAddonTarget(null)}
          lineProductCategory={changeAddonTarget.category}
          lineProductName={changeAddonTarget.productName}
          currentAddonProductIds={changeAddonTarget.currentAddonIds}
          onSelect={handleSelectAddon}
        />
      )}
      <PaymentVerificationDialog
        open={paymentVerifyOpen}
        onOpenChange={setPaymentVerifyOpen}
        order={order}
        orderTotal={displayTotals.total}
        onSuccess={handlePaymentVerified}
      />
      <SendInvoiceDialog
        open={sendInvoiceOpen}
        onOpenChange={setSendInvoiceOpen}
        orderId={order.id}
        orderNumber={order.orderNumber}
        paymentStatus={order.paymentStatus}
        orderPhone={order.mobileNumber || order.customerPhone || ""}
        onSent={handleInvoiceSent}
      />
    </div>
  )

  return <div className={cn("flex h-full min-h-0 w-full flex-col", className)}>{view}</div>
}

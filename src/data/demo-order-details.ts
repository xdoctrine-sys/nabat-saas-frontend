import type {
  DemoOrder,
  OrderStatus,
  OrderPaymentVerification,
  OrderCreatedBy,
  PaymentMethod,
} from "@/data/demo-orders"
import type {
  InvoiceLineItem,
  DeliveryAddress,
  CreatedOrder,
} from "@/services/demo-orders-create"
import type {
  OrderNote,
  NoteAttachment,
  NoteType,
  StaffRole,
  ActivityAuthor,
} from "@/lib/order-note-permissions"
import type {
  Delivery,
  DeliveryStatus,
  DeliveryProofAttachment,
} from "@/lib/delivery-permissions"

export type ActivityActor = {
  name: string | null | undefined
  type: "staff" | "system" | null | undefined
  role?: StaffRole
  id?: string
}

export type ActivityEventType =
  | "order_created"
  | "order_updated"
  | "status_changed"
  | "customer_updated"
  | "mobile_updated"
  | "location_updated"
  | "zone_updated"
  | "street_updated"
  | "building_updated"
  | "delivery_note_updated"
  | "item_added"
  | "item_removed"
  | "item_updated"
  | "quantity_changed"
  | "addon_added"
  | "addon_removed"
  | "addon_changed"
  | "discount_checked"
  | "discount_applied"
  | "discount_removed"
  | "invoice_generated"
  | "invoice_printed"
  | "invoice_downloaded"
  | "invoice_sent"
  | "invoice_shared"
  | "order_cancelled"
  | "order_completed"
  | "note_created"
  | "note_updated"
  | "note_deleted"
  | "delivery_ready"
  | "delivery_assigned"
  | "delivery_taken"
  | "delivery_started"
  | "delivery_arrived"
  | "delivery_completed"
  | "delivery_failed"
  | "delivery_rescheduled"
  | "delivery_proof_added"
  | "delivery_note_added"

export type ActivityFilterCategory =
  | "all"
  | "order"
  | "status"
  | "delivery"
  | "invoice"
  | "notes"

export const ACTIVITY_FILTER_CATEGORIES: Array<{
  value: ActivityFilterCategory
  label: string
  matches: ActivityEventType[]
}> = [
  { value: "all", label: "All Activity", matches: [] },
  {
    value: "order",
    label: "Order",
    matches: [
      "order_created",
      "order_updated",
      "customer_updated",
      "mobile_updated",
      "item_added",
      "item_removed",
      "item_updated",
      "quantity_changed",
      "addon_added",
      "addon_removed",
      "discount_checked",
      "discount_applied",
      "discount_removed",
      "order_cancelled",
      "order_completed",
    ],
  },
  {
    value: "status",
    label: "Status",
    matches: ["status_changed"],
  },
  {
    value: "delivery",
    label: "Delivery",
    matches: [
      "location_updated",
      "zone_updated",
      "street_updated",
      "building_updated",
      "delivery_note_updated",
      "delivery_ready",
      "delivery_assigned",
      "delivery_taken",
      "delivery_started",
      "delivery_arrived",
      "delivery_completed",
      "delivery_failed",
      "delivery_rescheduled",
      "delivery_proof_added",
      "delivery_note_added",
    ],
  },
  {
    value: "invoice",
    label: "Invoice",
    matches: [
      "invoice_generated",
      "invoice_printed",
      "invoice_downloaded",
      "invoice_sent",
      "invoice_shared",
    ],
  },
  {
    value: "notes",
    label: "Notes",
    matches: ["note_created", "note_updated", "note_deleted"],
  },
]

export interface OrderActivityEvent {
  id: string
  orderId: string
  type: ActivityEventType
  title: string
  description: string
  actor?: ActivityActor | null | undefined
  metadata?: Record<string, unknown>
  createdAt: Date
}

export interface DemoOrderLineItem extends InvoiceLineItem {
  lineId: string
}

export interface DemoOrderDetail extends DemoOrder {
  mobileNumber: string
  address: DeliveryAddress
  lines: DemoOrderLineItem[]
  subtotal: number
  discountPercentage: number
  discountAmount: number
  orderNotes: OrderNote[]
  delivery: Delivery
  updatedAt: Date
  paymentVerification: OrderPaymentVerification | null
}

export const detailFromCreated = (
  base: DemoOrder,
  created: CreatedOrder
): DemoOrderDetail => ({
  ...base,
  mobileNumber: created.mobileNumber,
  address: created.address,
  lines: created.lines.map((l, i) => ({ ...l, lineId: `l-${base.id}-${i}` })),
  subtotal: created.subtotal,
  discountPercentage: created.discountPercentage,
  discountAmount: created.discountAmount,
  orderNotes: [],
  delivery: buildBlankDelivery(base, created.address, base.status === "Ready"),
  paymentVerification: null,
})

function buildBlankDelivery(
  order: DemoOrder,
  address: DeliveryAddress,
  markReady = false
): Delivery {
  const now = new Date()
  const zone = address.zone?.toString() ?? "Zone 1"
  const normZone = /zone/i.test(zone) ? zone : `Zone ${zone}`
  return {
    id: `del-${order.id}`,
    orderId: order.id,
    status: markReady ? "unassigned" : "unassigned",
    driverId: null,
    assignedAt: null,
    pickedUpAt: null,
    startedAt: null,
    arrivedAt: null,
    deliveredAt: null,
    zone: normZone,
    street: address.street ?? "",
    buildingNumber: address.buildingNumber ?? "",
    latitude: address.location?.latitude ?? null,
    longitude: address.location?.longitude ?? null,
    notes: [],
    proofPhotos: [],
    failedReason: null,
    failedNote: null,
    failedAt: null,
    failedBy: null,
    reschedule: null,
    readyAt: markReady ? order.createdAt ?? now : null,
    createdAt: order.createdAt ?? now,
    updatedAt: now,
  }
}

interface DeliverySeedInput {
  id: string
  orderId: string
  status: DeliveryStatus
  zone: string
  street: string
  bld: string
  driverId?: string | null
  readyOffsetMin: number
  assignedOffsetMin?: number
  pickedOffsetMin?: number
  startedOffsetMin?: number
  arrivedOffsetMin?: number
  deliveredOffsetMin?: number
  failedOffsetMin?: number
  rescheduled?: { date: string; window: string } | null
  proofUrls?: { url: string; name: string }[]
  baseDate: Date
  lat?: number
  lng?: number
}

function seedProofPhotos(
  input: DeliverySeedInput,
  actorId: string,
  actorName: string,
  time: Date
): DeliveryProofAttachment[] {
  if (!input.proofUrls || input.proofUrls.length === 0) return []
  return input.proofUrls.map((p, i) => ({
    id: `p-${input.orderId}-${i}-${time.getTime()}`,
    type: "image",
    url: p.url,
    name: p.name,
    createdAt: new Date(time.getTime() + i * 5000),
    actorId,
    actorName,
  }))
}

function buildSeededDelivery(input: DeliverySeedInput): Delivery {
  const base = input.baseDate
  const readyAt = seedAddMinutes(base, input.readyOffsetMin)
  const assignedAt = input.assignedOffsetMin != null
    ? seedAddMinutes(base, input.assignedOffsetMin) : null
  const pickedUpAt = input.pickedOffsetMin != null
    ? seedAddMinutes(base, input.pickedOffsetMin) : null
  const startedAt = input.startedOffsetMin != null
    ? seedAddMinutes(base, input.startedOffsetMin) : null
  const arrivedAt = input.arrivedOffsetMin != null
    ? seedAddMinutes(base, input.arrivedOffsetMin) : null
  const deliveredAt = input.deliveredOffsetMin != null
    ? seedAddMinutes(base, input.deliveredOffsetMin) : null
  const failedAt = input.failedOffsetMin != null
    ? seedAddMinutes(base, input.failedOffsetMin) : null

  const updatedAt = deliveredAt ?? failedAt ?? arrivedAt ?? startedAt ?? pickedUpAt ?? assignedAt ?? readyAt

  const proofAt = deliveredAt ?? failedAt ?? assignedAt ?? readyAt
  const proof =
    input.driverId && input.proofUrls && input.proofUrls.length > 0
      ? seedProofPhotos(input, input.driverId, input.driverId.replace("driver-", ""), proofAt)
      : []

  return {
    id: input.id,
    orderId: input.orderId,
    status: input.status,
    driverId: input.driverId ?? null,
    assignedAt,
    pickedUpAt,
    startedAt,
    arrivedAt,
    deliveredAt,
    zone: input.zone,
    street: input.street,
    buildingNumber: input.bld,
    latitude: input.lat ?? null,
    longitude: input.lng ?? null,
    notes: [],
    proofPhotos: proof,
    failedReason: failedAt ? "customer_unavailable" : null,
    failedNote: failedAt ? "Customer did not answer phone after 3 calls." : null,
    failedAt,
    failedBy: failedAt ? input.driverId ?? "system" : null,
    reschedule: input.rescheduled
      ? {
          scheduledDate: input.rescheduled.date,
          scheduledWindow: input.rescheduled.window as any,
          note: "Customer requested morning slot.",
          at: failedAt ?? readyAt,
          by: input.driverId ?? "manager-1",
        }
      : null,
    readyAt,
    createdAt: readyAt,
    updatedAt,
  }
}

function buildSeedDeliveries(baseDate: Date): Record<string, Delivery> {
  const today = new Date(baseDate)
  today.setHours(0, 0, 0, 0)

  const seeds: DeliverySeedInput[] = [
    {
      id: "del-order-1",
      orderId: "order-1",
      status: "unassigned",
      zone: "Zone 55",
      street: "Street 830",
      bld: "21",
      readyOffsetMin: 45,
      baseDate: today,
      lat: 25.3036, lng: 51.5177,
    },
    {
      id: "del-order-12",
      orderId: "order-12",
      status: "assigned",
      zone: "Zone 55",
      street: "Street 810",
      bld: "18",
      driverId: "driver-ahmed",
      readyOffsetMin: 30,
      assignedOffsetMin: 40,
      baseDate: today,
      lat: 25.3045, lng: 51.5195,
    },
    {
      id: "del-order-2",
      orderId: "order-2",
      status: "in_transit",
      zone: "Zone 55",
      street: "Street 210",
      bld: "14B",
      driverId: "driver-mohammed",
      readyOffsetMin: 20,
      assignedOffsetMin: 24,
      pickedOffsetMin: 30,
      startedOffsetMin: 36,
      baseDate: today,
      lat: 25.3022, lng: 51.5151,
    },
    {
      id: "del-order-11",
      orderId: "order-11",
      status: "delivered",
      zone: "Zone 55",
      street: "Street 610",
      bld: "5",
      driverId: "driver-youssef",
      readyOffsetMin: 0,
      assignedOffsetMin: 2,
      pickedOffsetMin: 10,
      startedOffsetMin: 18,
      arrivedOffsetMin: 32,
      deliveredOffsetMin: 34,
      proofUrls: [
        { url: "https://picsum.photos/seed/del-order-11-p1/600/400", name: "handover.jpg" },
        { url: "https://picsum.photos/seed/del-order-11-p2/600/400", name: "package.jpg" },
      ],
      baseDate: today,
      lat: 25.3065, lng: 51.5224,
    },
    {
      id: "del-order-4",
      orderId: "order-4",
      status: "unassigned",
      zone: "Zone 56",
      street: "Street 950",
      bld: "33",
      readyOffsetMin: 55,
      baseDate: today,
      lat: 25.3102, lng: 51.5314,
    },
    {
      id: "del-order-7",
      orderId: "order-7",
      status: "arrived",
      zone: "Zone 56",
      street: "Street 770",
      bld: "40",
      driverId: "driver-ahmed",
      readyOffsetMin: 18,
      assignedOffsetMin: 22,
      pickedOffsetMin: 28,
      startedOffsetMin: 34,
      arrivedOffsetMin: 48,
      baseDate: today,
      lat: 25.3088, lng: 51.5297,
    },
    {
      id: "del-order-5",
      orderId: "order-5",
      status: "failed",
      zone: "Zone 56",
      street: "C Ring Rd",
      bld: "112",
      driverId: "driver-mohammed",
      readyOffsetMin: 12,
      assignedOffsetMin: 16,
      pickedOffsetMin: 22,
      startedOffsetMin: 28,
      failedOffsetMin: 42,
      rescheduled: { date: new Date(today.getTime() + 86400000).toISOString().slice(0,10), window: "10-12" },
      baseDate: today,
      lat: 25.3059, lng: 51.5350,
    },
    {
      id: "del-order-9",
      orderId: "order-9",
      status: "assigned",
      zone: "Zone 57",
      street: "Street 380",
      bld: "19",
      driverId: "driver-youssef",
      readyOffsetMin: 33,
      assignedOffsetMin: 38,
      baseDate: today,
      lat: 25.3136, lng: 51.5453,
    },
    {
      id: "del-order-3",
      orderId: "order-3",
      status: "unassigned",
      zone: "Zone 57",
      street: "Al Corniche",
      bld: "7",
      readyOffsetMin: 50,
      baseDate: today,
      lat: 25.3150, lng: 51.5431,
    },
  ]

  const out: Record<string, Delivery> = {}
  for (const s of seeds) {
    out[s.orderId] = buildSeededDelivery(s)
  }
  return out
}

const DELIVERY_SEEDS_KEY = Symbol("delivery-seeds") as unknown as string
function getCachedSeeds(baseDate: Date): Record<string, Delivery> {
  // Cache by day to keep same seeds across renders. Attach on module scope.
  const win = (globalThis as any)
  if (
    win[DELIVERY_SEEDS_KEY] &&
    win[DELIVERY_SEEDS_KEY].dayStr === new Date(baseDate).toDateString()
  ) {
    return win[DELIVERY_SEEDS_KEY].data
  }
  const data = buildSeedDeliveries(baseDate)
  win[DELIVERY_SEEDS_KEY] = { dayStr: new Date(baseDate).toDateString(), data }
  return data
}

const statusCycle: Record<OrderStatus, { from: OrderStatus; atHour: number; atMin: number; actor: string }[]> = {
  New: [],
  Confirmed: [{ from: "New", atHour: 0, atMin: 7, actor: "Mohammed" }],
  Preparing: [
    { from: "New", atHour: 0, atMin: 8, actor: "Sarah" },
    { from: "Confirmed", atHour: 0, atMin: 18, actor: "Sarah" },
  ],
  Ready: [
    { from: "New", atHour: 0, atMin: 20, actor: "Mohammed" },
    { from: "Confirmed", atHour: 0, atMin: 30, actor: "Mohammed" },
    { from: "Preparing", atHour: 1, atMin: 12, actor: "Mohammed" },
  ],
  "Out for Delivery": [
    { from: "Ready", atHour: 1, atMin: 55, actor: "Sarah" },
  ],
  Delivered: [
    { from: "Out for Delivery", atHour: 2, atMin: 40, actor: "System" },
  ],
  Cancelled: [{ from: "New", atHour: 3, atMin: 15, actor: "System" }],
}

function seedAddMinutes(base: Date, mins: number): Date {
  const d = new Date(base)
  d.setMinutes(d.getMinutes() + mins)
  return d
}

function initials(name: string): string {
  return name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase()
}

export function actorInitials(actor: ActivityActor): string {
  const type = actor?.type
  const name = actor?.name ?? ""
  if (type === "system") return "SYS"
  return initials(name)
}

export function actorAccent(actor: ActivityActor): string {
  const type = actor?.type
  const name = actor?.name ?? ""
  if (type === "system") return "bg-muted text-muted-foreground"
  const pool = [
    "bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-200",
    "bg-sky-100 text-sky-700 dark:bg-sky-900 dark:text-sky-200",
    "bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-200",
    "bg-violet-100 text-violet-700 dark:bg-violet-900 dark:text-violet-200",
  ]
  let sum = 0
  for (let i = 0; i < name.length; i++) sum += name.charCodeAt(i)
  return pool[sum % pool.length]
}

const PRODUCT_LOOKUP: Record<string, { name: string; zone?: string; street?: string; bld?: string }> = {
  "order-1": { name: "Fiddle Leaf Fig", zone: "Zone 55", street: "Street 830", bld: "21" },
  "order-2": { name: "Peace Lily", zone: "Zone 42", street: "Street 210", bld: "14B" },
  "order-3": { name: "ZZ Plant", zone: "Zone 18", street: "Al Corniche", bld: "7" },
  "order-4": { name: "Monstera", zone: "Zone 66", street: "Street 950", bld: "33" },
  "order-5": { name: "Snake Plant", zone: "Zone 31", street: "C Ring Rd", bld: "112" },
  "order-6": { name: "Succulent Mix", zone: "Zone 12", street: "Street 41", bld: "3" },
  "order-7": { name: "Areca Palm", zone: "Zone 54", street: "Street 770", bld: "40" },
  "order-8": { name: "Golden Pothos", zone: "Zone 24", street: "Street 140", bld: "8" },
  "order-9": { name: "Snake Plant + Grey Pot", zone: "Zone 47", street: "Street 380", bld: "19" },
  "order-10": { name: "Ceramic White Pot", zone: "Zone 22", street: "Al Sadd", bld: "27" },
  "order-11": { name: "Fiddle Leaf + Tall White", zone: "Zone 58", street: "Street 610", bld: "5" },
  "order-12": { name: "Monstera + White Pot", zone: "Zone 55", street: "Street 810", bld: "18" },
}

const ADDONS_LOOKUP: Record<string, Array<{ name: string; price: number }> | undefined> = {
  "order-1": [{ name: "Grey Pot", price: 55 }],
  "order-2": [{ name: "Ceramic White Pot", price: 60 }, { name: "Plant Food", price: 25 }],
  "order-4": [{ name: "Copper Metallic Pot", price: 90 }, { name: "Gift Wrapping", price: 15 }],
  "order-5": [{ name: "Modern Grey Pot", price: 55 }],
  "order-7": [{ name: "Terracotta Pot", price: 45 }, { name: "Greeting Card", price: 12 }, { name: "Decorative Stones", price: 18 }],
  "order-9": undefined,
  "order-11": undefined,
  "order-12": undefined,
}

// Explicit per-order discount overrides to match exact test cases:
// - order-1 (A) 0%  Sub=140 Tot=140
// - order-9 (B) 10% Sub=300 Tot=270
// - order-7 (C) 15% Sub=400 Tot=340
const DISCOUNT_PCT_OVERRIDES: Record<string, number> = {
  "order-1": 0,
  "order-9": 10,
  "order-7": 15,
}

function resolveDiscountPct(order: DemoOrder, subtotal: number, targetTotal: number): number {
  if (DISCOUNT_PCT_OVERRIDES[order.id] != null) {
    return DISCOUNT_PCT_OVERRIDES[order.id]
  }
  if (subtotal > 0 && targetTotal > 0 && targetTotal < subtotal) {
    const derived = Math.round((1 - targetTotal / subtotal) * 100)
    if (derived >= 0 && derived <= 50) return derived
  }
  return order.status === "Cancelled" || order.status === "Confirmed" ? 10 : 0
}

function buildLines(
  order: DemoOrder,
  targetSubtotal: number
): DemoOrderLineItem[] {
  const main = PRODUCT_LOOKUP[order.id]?.name ?? "Monstera"
  const priceApprox = Math.max(
    35,
    Math.round(targetSubtotal / Math.max(1, order.itemsCount))
  )
  const lines: DemoOrderLineItem[] = []
  const mainQty = order.itemsCount >= 2 ? order.itemsCount - 1 : 1
  const addons = ADDONS_LOOKUP[order.id] ?? []
  const addonObjs = addons.map((a) => ({
    productId: `demo-${order.id}-addon-${a.name}`,
    productName: a.name,
    price: a.price,
    imagePrompt: a.name,
  }))
  const addonsSum = addonObjs.reduce((s, a) => s + a.price, 0)
  lines.push({
    lineId: `${order.id}-l1`,
    productId: `demo-${order.id}-main`,
    productName: main,
    quantity: mainQty,
    unitPrice: priceApprox + addonsSum,
    addons: addonObjs,
    lineTotal: mainQty * (priceApprox + addonsSum),
  })
  if (order.itemsCount >= 2) {
    lines.push({
      lineId: `${order.id}-l2`,
      productId: `demo-${order.id}-acc`,
      productName: "Snake Plant",
      quantity: 1,
      unitPrice: 65,
      addons: [],
      lineTotal: 65,
    })
  }
  // normalize line totals so sum matches targetSubtotal
  const currentSum = lines.reduce((acc, l) => acc + l.lineTotal, 0)
  const diff = targetSubtotal - currentSum
  if (lines.length > 0 && Math.abs(diff) > 0) {
    lines[0] = { ...lines[0], lineTotal: lines[0].lineTotal + diff }
  }
  return lines
}

function computeTotals(order: DemoOrder): {
  lines: DemoOrderLineItem[]
  subtotal: number
  discountPercentage: number
  discountAmount: number
} {
  // First pass: build lines and get a subtotal approximation
  const rawLines = buildLines(order, order.total)
  const rawSub = rawLines.reduce((acc, l) => acc + l.lineTotal, 0)
  const pct = resolveDiscountPct(order, rawSub, order.total)
  // Compute target subtotal such that: sub - (pct * sub)/100 = order.total
  let targetSub: number
  if (pct > 0 && pct < 100) {
    targetSub = Math.round((order.total * 100) / (100 - pct))
  } else {
    targetSub = order.total
  }
  const lines = buildLines(order, targetSub)
  const subtotal = lines.reduce((acc, l) => acc + l.lineTotal, 0)
  const discountAmount = pct > 0 ? subtotal - order.total : 0
  return {
    lines,
    subtotal,
    discountPercentage: pct,
    discountAmount,
  }
}

function seedAttachments(orderId: string, count: number): NoteAttachment[] {
  const out: NoteAttachment[] = []
  for (let i = 0; i < count; i++) {
    const seed = `${orderId}-note-photo-${i}-${Date.now() + i}`
    out.push({
      id: `att-${seed}`,
      type: "image",
      // Use picsum.photos for demo frontend-only placeholders
      url: `https://picsum.photos/seed/${encodeURIComponent(seed)}/600/400`,
      name: `photo-${i + 1}.jpg`,
    })
  }
  return out
}

function buildDemoNotes(order: DemoOrder, base: Date): OrderNote[] {
  // Only order-9 (CASE B test order) gets 3 rich notes for demo.
  if (order.id !== "order-9") return []
  const sarah: ActivityAuthor = {
    id: "staff-sarah",
    name: "Sarah",
    role: "sales",
  }
  const mohammed: ActivityAuthor = {
    id: "staff-mohammed",
    name: "Mohammed",
    role: "warehouse",
  }
  const manager: ActivityAuthor = {
    id: "staff-manager",
    name: "Manager",
    role: "manager",
  }
  const notes: OrderNote[] = [
    {
      id: `${order.id}-note-customer`,
      orderId: order.id,
      type: "customer_request",
      content: "Call before delivery.",
      author: sarah,
      targetRoles: ["sales", "driver"],
      attachments: [],
      createdAt: seedAddMinutes(base, 2),
      updatedAt: seedAddMinutes(base, 2),
    },
    {
      id: `${order.id}-note-warehouse`,
      orderId: order.id,
      type: "warehouse",
      content: "Use the white ceramic pot from storage section B. Check label before packing.",
      author: mohammed,
      targetRoles: ["warehouse"],
      attachments: seedAttachments(order.id, 2),
      createdAt: seedAddMinutes(base, 15),
      updatedAt: seedAddMinutes(base, 15),
    },
    {
      id: `${order.id}-note-manager`,
      orderId: order.id,
      type: "manager",
      content: "Discount manually approved for this VIP customer.",
      author: manager,
      targetRoles: ["manager"],
      attachments: [],
      createdAt: seedAddMinutes(base, 19),
      updatedAt: seedAddMinutes(base, 19),
    },
  ]
  return notes
}

export function buildDemoOrderDetail(base: DemoOrder): DemoOrderDetail {
  const info = PRODUCT_LOOKUP[base.id]
  const { lines, subtotal, discountPercentage, discountAmount } =
    computeTotals(base)
  const notes = buildDemoNotes(base, base.createdAt)
  const seeds = getCachedSeeds(base.createdAt)
  const delivery =
    seeds[base.id] ??
    buildBlankDelivery(
      base,
      {
        zone: info?.zone ?? "Zone 1",
        street: info?.street ?? "Street 1",
        buildingNumber: info?.bld ?? "1",
        location: {
          latitude: 25.2854,
          longitude: 51.531,
          locationLabel: "Drop pin",
        },
      },
      base.status === "Ready" || base.status === "Out for Delivery" || base.status === "Delivered"
    )
  const paymentVerification = buildDemoPaymentVerification(base)
  return {
    ...base,
    mobileNumber: base.customerPhone,
    address: {
      zone: info?.zone ?? "Zone 1",
      street: info?.street ?? "Street 1",
      buildingNumber: info?.bld ?? "1",
      location: {
        latitude: 25.2854,
        longitude: 51.531,
        locationLabel: "Drop pin",
      },
    },
    lines,
    subtotal,
    discountPercentage,
    discountAmount,
    orderNotes: notes,
    delivery,
    paymentVerification,
  }
}

const PAYMENT_VERIFICATION_SEEDS: Record<
  string,
  {
    method: PaymentMethod
    amountFactor?: number
    verified?: boolean
    verifier?: string
    verifierId?: string
    ref?: string
    offsetMin?: number
    withProof?: boolean
  } | undefined
> = {
  "order-11": {
    method: "fawran",
    verified: true,
    verifier: "Ahmed",
    verifierId: "staff-ahmed",
    ref: "FWR-ABC123",
    offsetMin: 52,
    withProof: true,
  },
  "order-2": {
    method: "cash",
    amountFactor: 1,
  },
  "order-12": {
    method: "transfer",
  },
}

function buildDemoPaymentVerification(order: DemoOrder): OrderPaymentVerification | null {
  const seed = PAYMENT_VERIFICATION_SEEDS[order.id]
  if (!seed) return null
  const amount = Math.round(order.total * (seed.amountFactor ?? 1))
  const createdAt = seedAddMinutes(order.createdAt, seed.offsetMin ?? 10)
  const verifiedAt = seed.verified ? seedAddMinutes(createdAt, 2) : null
  return {
    id: `pay-verif-${order.id}`,
    status: seed.verified ? "verified" : "pending",
    paymentMethod: seed.method,
    amountReceived: amount,
    currency: "QAR",
    reference: seed.ref ?? null,
    note: seed.verified ? "Payment verified at delivery." : null,
    proof: seed.withProof
      ? {
          name: "receipt.jpg",
          contentType: "image/jpeg",
          size: 524288,
          downloadUrl: `/api/saas/orders/${order.id}/payment-verification/proof/`,
        }
      : null,
    verifiedBy: seed.verified && seed.verifier
      ? {
          id: seed.verifierId ?? `staff-${seed.verifier.toLowerCase()}`,
          name: seed.verifier,
        }
      : null,
    verifiedAt,
    createdAt,
  }
}

function buildStatusEvents(
  order: DemoOrderDetail,
  createdAt: Date
): OrderActivityEvent[] {
  const events: OrderActivityEvent[] = []
  const transitions = statusCycle[order.status]
  let current: OrderStatus = "New"
  let t0 = createdAt
  for (const t of transitions) {
    const d = seedAddMinutes(t0, (t.atHour * 60) + t.atMin)
    events.push({
      id: `${order.id}-evt-status-${current}-${t.from}`,
      orderId: order.id,
      type: "status_changed",
      title: "Status changed",
      description: `${t.from} → ${current === t.from ? order.status : current}`,
      actor: { name: t.actor, type: t.actor === "System" ? "system" : "staff" },
      metadata: { oldValue: t.from, newValue: order.status },
      createdAt: d,
    })
    current = order.status
    t0 = d
  }
  if (events.length === 0 && order.status !== "New") {
    events.push({
      id: `${order.id}-evt-status-init`,
      orderId: order.id,
      type: "status_changed",
      title: "Status changed",
      description: `New → ${order.status}`,
      actor: { name: "Sarah", type: "staff" },
      metadata: { oldValue: "New", newValue: order.status },
      createdAt: seedAddMinutes(createdAt, 22),
    })
  }
  return events
}

export function buildDemoOrderActivity(
  order: DemoOrderDetail
): OrderActivityEvent[] {
  const events: OrderActivityEvent[] = []
  const base = order.createdAt
  events.push({
    id: `${order.id}-evt-create`,
    orderId: order.id,
    type: "order_created",
    title: "Order created",
    description: `${order.itemsCount} item(s) · QAR ${order.total.toFixed(2)}`,
    actor: { name: "Sarah", type: "staff" },
    metadata: { itemCount: order.itemsCount, total: order.total },
    createdAt: base,
  })
  events.push(...buildStatusEvents(order, base))
  if (order.address.zone || order.address.street || order.address.buildingNumber) {
    events.push({
      id: `${order.id}-evt-location`,
      orderId: order.id,
      type: "location_updated",
      title: "Delivery location updated",
      description: [
        order.address.zone ? `Zone ${order.address.zone.replace(/^Zone\s*/i, "")}` : "",
        order.address.street ? order.address.street : "",
        order.address.buildingNumber ? `Building ${order.address.buildingNumber}` : "",
      ]
        .filter(Boolean)
        .join(" · "),
      actor: { name: "Sarah", type: "staff" },
      metadata: { location: order.address },
      createdAt: seedAddMinutes(base, 13),
    })
  }
  // Seeded note_created timeline events based on demo notes
  for (const note of order.orderNotes) {
    events.push({
      id: `${order.id}-evt-note-${note.id}`,
      orderId: order.id,
      type: "note_created",
      title: "Order note added",
      description: [
        `Type: ${note.type}`,
        note.targetRoles.length > 0 ? `Assigned to: ${note.targetRoles.join(", ")}` : null,
        note.attachments.length > 0 ? `${note.attachments.length} photo(s) attached` : null,
      ]
        .filter(Boolean)
        .join("\n"),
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
  if (order.discountPercentage > 0) {
    events.push({
      id: `${order.id}-evt-discount`,
      orderId: order.id,
      type: "discount_applied",
      title: "Discount applied",
      description: `${order.discountPercentage}% · — QAR ${order.discountAmount.toFixed(2)}`,
      actor: { name: "Mohammed", type: "staff" },
      metadata: {
        percentage: order.discountPercentage,
        amount: order.discountAmount,
      },
      createdAt: seedAddMinutes(base, 20),
    })
  }
  events.push({
    id: `${order.id}-evt-invoice`,
    orderId: order.id,
    type: "invoice_printed",
    title: "Invoice printed",
    description: `Invoice ${order.orderNumber}`,
    actor: { name: "Mohammed", type: "staff" },
    metadata: { invoiceNumber: order.orderNumber },
    createdAt: seedAddMinutes(base, 28),
  })

  // --- SEED delivery timeline events for delivery records that have reached specific states
  const del = order.delivery
  if (del && del.readyAt) {
    events.push({
      id: `${order.id}-evt-delivery-ready`,
      orderId: order.id,
      type: "delivery_ready",
      title: "Delivery ready",
      description: [
        del.zone ?? "",
        del.street ?? "",
        del.buildingNumber ? `Building ${del.buildingNumber}` : "",
      ]
        .filter(Boolean)
        .join(" · "),
      actor: { name: "Warehouse", type: "staff", role: "warehouse" },
      metadata: {
        zone: del.zone,
        street: del.street,
        building: del.buildingNumber,
      },
      createdAt: del.readyAt,
    })
  }
  if (del && del.assignedAt && del.driverId) {
    const driverName = del.driverId.replace("driver-", "")
    events.push({
      id: `${order.id}-evt-delivery-assigned`,
      orderId: order.id,
      type: "delivery_assigned",
      title: "Delivery assigned",
      description: `Driver:\n${driverName.charAt(0).toUpperCase()}${driverName.slice(1)}`,
      actor: { name: "Sarah", type: "staff", role: "manager" },
      metadata: {
        driverId: del.driverId,
        driverName,
      },
      createdAt: del.assignedAt,
    })
  }
  if (del && del.startedAt && del.driverId) {
    const driverName = del.driverId.replace("driver-", "")
    events.push({
      id: `${order.id}-evt-delivery-started`,
      orderId: order.id,
      type: "delivery_started",
      title: "Delivery started",
      description: `${driverName.charAt(0).toUpperCase()}${driverName.slice(1)} started delivery to ${del.zone ?? ""}`,
      actor: {
        name: driverName.charAt(0).toUpperCase() + driverName.slice(1),
        type: "staff",
        role: "driver",
        id: del.driverId,
      },
      metadata: {
        driverId: del.driverId,
        zone: del.zone,
        street: del.street,
      },
      createdAt: del.startedAt,
    })
  }
  if (del && del.arrivedAt && del.driverId) {
    const driverName = del.driverId.replace("driver-", "")
    events.push({
      id: `${order.id}-evt-delivery-arrived`,
      orderId: order.id,
      type: "delivery_arrived",
      title: "Driver arrived",
      description: [
        del.zone ?? "",
        del.street ?? "",
        del.buildingNumber ? `Building ${del.buildingNumber}` : "",
      ]
        .filter(Boolean)
        .join(" · "),
      actor: {
        name: driverName.charAt(0).toUpperCase() + driverName.slice(1),
        type: "staff",
        role: "driver",
        id: del.driverId,
      },
      metadata: { location: { zone: del.zone, street: del.street, building: del.buildingNumber } },
      createdAt: del.arrivedAt,
    })
  }
  if (del && del.deliveredAt && del.driverId) {
    const driverName = del.driverId.replace("driver-", "")
    events.push({
      id: `${order.id}-evt-delivery-completed`,
      orderId: order.id,
      type: "delivery_completed",
      title: "Order delivered",
      description: `Delivered by ${driverName.charAt(0).toUpperCase()}${driverName.slice(1)}`,
      actor: {
        name: driverName.charAt(0).toUpperCase() + driverName.slice(1),
        type: "staff",
        role: "driver",
        id: del.driverId,
      },
      metadata: { driverId: del.driverId, total: order.total },
      createdAt: del.deliveredAt,
    })
    if (del.proofPhotos && del.proofPhotos.length > 0) {
      events.push({
        id: `${order.id}-evt-delivery-proof`,
        orderId: order.id,
        type: "delivery_proof_added",
        title: "Delivery proof added",
        description: `${del.proofPhotos.length} photos attached`,
        actor: {
          name: driverName.charAt(0).toUpperCase() + driverName.slice(1),
          type: "staff",
          role: "driver",
          id: del.driverId,
        },
        metadata: { attachmentsCount: del.proofPhotos.length },
        createdAt: del.deliveredAt,
      })
    }
  }
  if (del && del.failedAt && del.driverId) {
    const driverName = del.driverId.replace("driver-", "")
    const reason = del.failedReason ?? "other"
    events.push({
      id: `${order.id}-evt-delivery-failed`,
      orderId: order.id,
      type: "delivery_failed",
      title: "Delivery failed",
      description: [
        `Reason:\n${reason.replace("_", " ")}`,
        "",
        `Driver:\n${driverName.charAt(0).toUpperCase()}${driverName.slice(1)}`,
      ].join("\n"),
      actor: {
        name: driverName.charAt(0).toUpperCase() + driverName.slice(1),
        type: "staff",
        role: "driver",
        id: del.driverId,
      },
      metadata: { reason, driverId: del.driverId, note: del.failedNote ?? null },
      createdAt: del.failedAt,
    })
    if (del.reschedule && del.status === "failed") {
      events.push({
        id: `${order.id}-evt-delivery-rescheduled`,
        orderId: order.id,
        type: "delivery_rescheduled",
        title: "Delivery rescheduled",
        description: [
          del.reschedule.scheduledDate,
          del.reschedule.scheduledWindow
            ? del.reschedule.scheduledWindow.replace("-", " – ")
            : "",
        ]
          .filter(Boolean)
          .join("\n"),
        actor: { name: "Sarah", type: "staff", role: "manager" },
        metadata: { ...del.reschedule },
        createdAt: del.reschedule.at ?? del.failedAt,
      })
    }
  }

  return events.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
}

// TODO:
// Backend activity events must be immutable audit records.
// Frontend timeline only renders them.
//
// TODO:
// Django backend must enforce note visibility and permissions.
// Frontend role filtering is UX only and must not be trusted
// as a security boundary. Internal notes must never reach
// invoice PDF / share payloads / customer messages.
void 0 as NoteType | StaffRole | undefined

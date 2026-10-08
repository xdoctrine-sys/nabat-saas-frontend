export type OrderStatus =
  | "New"
  | "Confirmed"
  | "Preparing"
  | "Ready"
  | "Out for Delivery"
  | "Delivered"
  | "Cancelled"

export type PaymentMethod = "cash" | "fawran" | "transfer" | "card" | "link"

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Cash",
  fawran: "Fawran",
  transfer: "Bank Transfer",
  card: "Card / POS",
  link: "Payment Link",
}

export const MANUAL_PAYMENT_METHODS: PaymentMethod[] = ["cash", "fawran", "transfer", "card"]

export interface PaymentProof {
  name: string
  contentType: string
  size: number
  downloadUrl: string
}

export interface PaymentVerifier {
  id: string
  name: string
}

export interface OrderCreatedBy {
  id: string
  name: string
}

export type PaymentStatus =
  | "unpaid"
  | "pending"
  | "partially_paid"
  | "paid"
  | "verified"

export interface OrderPaymentVerification {
  id: string
  status: string
  paymentMethod: PaymentMethod
  amountReceived: number
  currency: string
  reference: string | null
  note: string | null
  proof: PaymentProof | null
  verifiedBy: PaymentVerifier | null
  verifiedAt: Date | null
  createdAt: Date
}

export interface DemoOrder {
  id: string
  orderNumber: string
  customerName: string
  customerPhone: string
  total: number
  itemsCount: number
  status: OrderStatus
  createdAt: Date
  updatedAt?: Date
  whatsappConversationId?: string | null
  whatsappConversationStatus?: "open" | "expired" | "closed" | null
  deliveryId?: string | null
  paymentStatus?: PaymentStatus | null
  paymentVerified?: boolean | null
  paymentVerifiedAt?: Date | null
  paymentVerifiedBy?: PaymentVerifier | null
  paymentVerification?:
    | (Pick<
        OrderPaymentVerification,
        | "id"
        | "status"
        | "paymentMethod"
        | "amountReceived"
        | "reference"
        | "verifiedBy"
        | "verifiedAt"
        | "proof"
        | "createdAt"
      > & {
        note?: string | null
        currency?: string | null
      })
    | null
  createdBy?: OrderCreatedBy | null
  paymentMethod?: PaymentMethod | null
}

export const ORDER_STATUSES: OrderStatus[] = [
  "New",
  "Confirmed",
  "Preparing",
  "Ready",
  "Out for Delivery",
  "Delivered",
  "Cancelled",
]

export type DateRange = "all" | "today" | "yesterday" | "7d"

export const DATE_RANGES: { value: DateRange; label: string }[] = [
  { value: "all", label: "All Orders" },
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "7d", label: "Last 7 Days" },
]

function shiftDays(base: Date, days: number, hours = 0, minutes = 0): Date {
  const d = new Date(base)
  d.setDate(d.getDate() - days)
  d.setHours(hours, minutes, 0, 0)
  return d
}

export function buildDemoOrders(baseDate: Date = new Date()): DemoOrder[] {
  const statusCycle: OrderStatus[] = [
    "New",
    "Confirmed",
    "Preparing",
    "Ready",
    "Out for Delivery",
    "Delivered",
    "New",
    "Cancelled",
    "Confirmed",
    "Preparing",
    "Delivered",
    "New",
  ]
  const customers = [
    { name: "Khalid Ahmed", phone: "55123456" },
    { name: "Fatima Al-Thani", phone: "55789012" },
    { name: "Mohammed Hassan", phone: "55223344" },
    { name: "Noor Abdulrahman", phone: "55661122" },
    { name: "Sara Mansour", phone: "55440011" },
    { name: "Omar Farouk", phone: "55998877" },
    { name: "Layla Sharif", phone: "55001122" },
    { name: "Youssef Nouri", phone: "55334455" },
    { name: "Amira Said", phone: "55119988" },
    { name: "Tariq Al-Jaber", phone: "55667788" },
    { name: "Reem Hammadi", phone: "55220011" },
    { name: "Hamad Bu-Samra", phone: "55889944" },
  ]
  const totals = [140, 320, 85, 520, 210, 97, 340, 75, 270, 180, 610, 125]
  const items = [2, 4, 1, 6, 3, 1, 7, 1, 5, 3, 8, 2]

  const schedule: Array<[number, number, number]> = [
    [0, 10, 42],
    [0, 9, 15],
    [0, 8, 30],
    [1, 19, 12],
    [1, 15, 40],
    [1, 12, 8],
    [2, 20, 55],
    [2, 14, 25],
    [3, 18, 5],
    [4, 11, 33],
    [6, 16, 48],
    [0, 11, 5],
  ]

  // Chat ↔ Delivery ↔ Conversation explicit IDs.
  // Pattern: conv by customer name index → conv-khalid / conv-fatima / conv-mohammed ...
  const convIds: (string | null)[] = [
    "conv-khalid",    // Khalid → NB-1056 (order-1)
    "conv-fatima",    // Fatima → NB-9930 (order-2) dlv-9930
    "conv-mohammed",  // Mohammed (no order yet)
    "conv-noor",      // Noor
    "conv-sara",      // Sara → Ali Mansour already conv-ali? No index flip.
    "conv-ali",       // Ali Mansour conv-ali closed
    "conv-maryam",    // Maryam (no order) — skipped since index 6 Layla; she's conv-maryam below.
    "conv-hamad",     // Hamad — NB-1052 order-8? Let's fix: below explicit object map.
    null,             // Amira order-9
    null,             // Tariq order-10
    null,             // Reem order-11
    null,             // Youssef order-12  — but we want Hamad conv for index 7 = Youssef Nouri no change.
  ]
  const explicitConversations: Record<string, { conversationId: string; status: any; deliveryId?: string }> = {
    "NB-1056": { conversationId: "conv-khalid", status: "open", deliveryId: "dlv-1056" },
    "NB-9930": { conversationId: "conv-fatima", status: "open", deliveryId: "dlv-9930" },
    "NB-8821": { conversationId: "conv-ali", status: "closed", deliveryId: "dlv-8821" },
    "NB-7701": { conversationId: "conv-sara", status: "open", deliveryId: "dlv-7701" },
    "NB-6612": { conversationId: "conv-hamad", status: "open", deliveryId: "dlv-6612" },
  }

  return customers.map((c, i) => {
    const [daysAgo, h, m] = schedule[i]
    const orderNumber = `NB-${1045 + i}`
    const info = explicitConversations[orderNumber] ?? null
    const creator = (() => {
      const staffPool: OrderCreatedBy[] = [
        { id: "staff-sarah", name: "Sarah" },
        { id: "staff-mohammed", name: "Mohammed" },
        { id: "staff-youssef", name: "Youssef" },
      ]
      return staffPool[i % staffPool.length]
    })()
    return {
      id: `order-${i + 1}`,
      orderNumber,
      customerName: c.name,
      customerPhone: c.phone,
      total: totals[i],
      itemsCount: items[i],
      status: statusCycle[i],
      createdAt: shiftDays(baseDate, daysAgo, h, m),
      whatsappConversationId: info?.conversationId ?? convIds[i] ?? null,
      whatsappConversationStatus: info?.status ?? null,
      deliveryId: info?.deliveryId ?? null,
      createdBy: creator,
      paymentStatus: "unpaid" as PaymentStatus,
      paymentVerified: false,
    }
  })
}

export const demoOrders: DemoOrder[] = buildDemoOrders()

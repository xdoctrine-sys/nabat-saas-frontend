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

export type PaymentStatus = "unpaid" | "pending" | "verified"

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
  paymentStatus?: PaymentStatus | null
  paymentVerified?: boolean | null
  paymentVerifiedAt?: Date | null
  paymentVerifiedBy?: PaymentVerifier | null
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
  return customers.map((c, i) => {
    const [daysAgo, h, m] = schedule[i]
    const orderNumber = `NB-${1045 + i}`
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
      createdBy: creator,
      paymentStatus: "unpaid" as PaymentStatus,
      paymentVerified: false,
    }
  })
}

export const demoOrders: DemoOrder[] = buildDemoOrders()

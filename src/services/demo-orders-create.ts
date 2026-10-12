import type { CartLine, CartLineAddon } from "@/lib/order-wizard"
import type { AvailableDiscount } from "./demo-discount"

export interface DeliveryLocation {
  latitude?: number | null
  longitude?: number | null
  locationLabel?: string | null
}

export interface DeliveryAddress {
  zone?: string | null
  street?: string | null
  buildingNumber?: string | null
  location?: DeliveryLocation | null
}

export interface InvoiceLineItem {
  productId: string
  productName: string
  quantity: number
  unitPrice: number
  addons: CartLineAddon[]
  lineTotal: number
  image?: string | null
}

export interface CreatedOrder {
  id?: string
  orderNumber: string
  customerName: string
  mobileNumber: string
  address: DeliveryAddress
  lines: InvoiceLineItem[]
  subtotal: number
  selectedDiscount: AvailableDiscount | null
  discountPercentage: number
  discountAmount: number
  total: number
  createdAt: Date
}

export interface CreateOrderInput {
  cart: CartLine[]
  customerName: string
  mobileNumber: string
  address: DeliveryAddress
  subtotal: number
  selectedDiscount: AvailableDiscount | null
  discountPercentage: number
  discountAmount: number
  total: number
}

let orderCounter = 1056
const nextOrderNumber = () => `NB-${++orderCounter}`

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

export async function createDemoOrder(
  input: CreateOrderInput
): Promise<CreatedOrder> {
  await sleep(600)
  // TODO:
  // Django backend must recalculate product prices,
  // discount eligibility, discount amount and final total
  // before creating the real order.
  //
  // Frontend values are presentation/demo values only.
  const lines: InvoiceLineItem[] = input.cart.map((l) => {
    const addonsSum = l.addons.reduce((s, a) => s + a.price, 0)
    const unit = l.product.price + addonsSum
    return {
      productId: l.productId,
      productName: l.product.name,
      quantity: l.quantity,
      unitPrice: unit,
      addons: l.addons,
      lineTotal: l.quantity * unit,
    }
  })
  const address: DeliveryAddress = {
    zone: input.address.zone ? input.address.zone.trim() || null : null,
    street: input.address.street ? input.address.street.trim() || null : null,
    buildingNumber: input.address.buildingNumber
      ? input.address.buildingNumber.trim() || null
      : null,
    location: input.address.location || null,
  }
  return {
    orderNumber: nextOrderNumber(),
    customerName: input.customerName.trim(),
    mobileNumber: input.mobileNumber.trim(),
    address,
    lines,
    subtotal: input.subtotal,
    selectedDiscount: input.selectedDiscount,
    discountPercentage: input.discountPercentage,
    discountAmount: input.discountAmount,
    total: input.total,
    createdAt: new Date(),
  }
}

export const formatOrderDate = (d: Date): string => {
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

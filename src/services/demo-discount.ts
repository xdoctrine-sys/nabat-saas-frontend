import type { CartLine } from "@/lib/order-wizard"

export interface AvailableDiscount {
  id: string
  label: string
  percentage: number
}

export interface DiscountCheckInput {
  items: CartLine[]
  subtotal: number
}

export interface DiscountCheckResult {
  availableDiscounts: AvailableDiscount[]
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

export async function getAvailableDiscounts(
  input: DiscountCheckInput
): Promise<DiscountCheckResult> {
  await sleep(650)
  const { subtotal } = input
  const discounts: AvailableDiscount[] = []
  if (subtotal >= 100) {
    discounts.push({ id: "10pct", label: "10%", percentage: 10 })
  }
  if (subtotal >= 250) {
    discounts.push({ id: "15pct", label: "15%", percentage: 15 })
  }
  return { availableDiscounts: discounts }
}

export const NO_DISCOUNT_OPTION: AvailableDiscount = {
  id: "none",
  label: "No discount",
  percentage: 0,
}

import type { DemoProduct } from "@/data/demo-products"

export interface CartLineAddon {
  productId: string
  productName: string
  price: number
  imagePrompt: string
  quantity: number
  image?: string | null
}

export const addonFromProduct = (p: DemoProduct, quantity: number = 1): CartLineAddon => ({
  productId: p.id,
  productName: p.name,
  price: p.price,
  imagePrompt: p.imagePrompt,
  quantity: Math.max(1, Math.floor(quantity || 1)),
})

export interface CartLine {
  id: string
  productId: string
  product: DemoProduct
  quantity: number
  addons: CartLineAddon[]
}

export interface OrderDraft {
  cart: CartLine[]
}

export const emptyOrderDraft = (): OrderDraft => ({ cart: [] })

export const lineUnitPrice = (line: CartLine): number => {
  const addonsSum = line.addons.reduce((s, a) => s + a.price * Math.max(1, a.quantity || 1), 0)
  return line.product.price + addonsSum
}

export const lineTotalPrice = (line: CartLine): number =>
  lineUnitPrice(line) * line.quantity

export const cartItemsCount = (draft: OrderDraft): number =>
  draft.cart.reduce((sum, l) => sum + l.quantity, 0)

export const cartSubtotal = (draft: OrderDraft): number =>
  draft.cart.reduce((sum, l) => sum + lineTotalPrice(l), 0)

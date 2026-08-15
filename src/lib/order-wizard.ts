import type { DemoProduct } from "@/data/demo-products"

export interface CartLineAddon {
  productId: string
  productName: string
  price: number
  imagePrompt: string
}

export const addonFromProduct = (p: DemoProduct): CartLineAddon => ({
  productId: p.id,
  productName: p.name,
  price: p.price,
  imagePrompt: p.imagePrompt,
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
  const addonsSum = line.addons.reduce((s, a) => s + a.price, 0)
  return line.product.price + addonsSum
}

export const lineTotalPrice = (line: CartLine): number =>
  lineUnitPrice(line) * line.quantity

export const cartItemsCount = (draft: OrderDraft): number =>
  draft.cart.reduce((sum, l) => sum + l.quantity, 0)

export const cartSubtotal = (draft: OrderDraft): number =>
  draft.cart.reduce((sum, l) => sum + lineTotalPrice(l), 0)

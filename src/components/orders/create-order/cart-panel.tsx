import * as React from "react"
import { cn } from "@/lib/utils"
import { formatQAR } from "@/data/demo-products"
import type { CartLineAddon, OrderDraft } from "@/lib/order-wizard"
import {
  cartItemsCount,
  cartSubtotal,
} from "@/lib/order-wizard"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Button } from "@/components/ui/button"
import { CartItem } from "./cart-item"
import { AddonModal } from "./addon-selector"
import type { CartLine } from "@/lib/order-wizard"
import {
  DiscountSelector,
  computeDiscountFromValue,
  emptyDiscountValue,
  type DiscountSelectorValue,
} from "./discount-selector"
import { CheckoutPanel } from "./checkout-panel"
import type { CreatedOrder } from "@/services/demo-orders-create"
import type { CreateOrderBackendResult } from "@/services/api/orders"

export interface CartPanelProps {
  draft: OrderDraft
  onUpdateDraft: (
    updater: (prev: OrderDraft) => OrderDraft
  ) => void
  className?: string
  onClose?: () => void
  onOrderCreated?: (order: CreatedOrder, backend?: CreateOrderBackendResult) => void
}

type CartView = "cart" | "checkout"

const serializeCartSignature = (draft: OrderDraft): string => {
  return draft.cart
    .map(
      (l) =>
        `${l.id}|${l.productId}|${l.quantity}|${l.addons.map(a => a.productId + ":" + a.price).join("&")}`
    )
    .join("||")
}

export function CartPanel({
  draft,
  onUpdateDraft,
  className,
  onClose: _onClose,
  onOrderCreated,
}: CartPanelProps) {
  void _onClose
  const [cartView, setCartView] = React.useState<CartView>("cart")
  const [discountValue, setDiscountValue] =
    React.useState<DiscountSelectorValue>(emptyDiscountValue())
  const [selectedAddonLineId, setSelectedAddonLineId] = React.useState<string | null>(null)

  const items = draft.cart
  const count = cartItemsCount(draft)
  const subtotal = cartSubtotal(draft)
  const hasItems = items.length > 0

  const selectedAddonLine = React.useMemo<CartLine | null>(() => {
    if (!selectedAddonLineId) return null
    return draft.cart.find((l) => l.id === selectedAddonLineId) ?? null
  }, [draft.cart, selectedAddonLineId])

  const openAddonModal = React.useCallback((line: CartLine) => {
    if (typeof console !== "undefined") {
      try {
        console.info("[CartPanel] openAddonModal", { lineId: line.id })
      } catch {
        void 0
      }
    }
    setSelectedAddonLineId(line.id)
  }, [])

  const lastSignature = React.useRef<string>(serializeCartSignature(draft))
  React.useEffect(() => {
    const sig = serializeCartSignature(draft)
    if (sig !== lastSignature.current) {
      lastSignature.current = sig
      setDiscountValue(emptyDiscountValue())
    }
  }, [draft])

  const discountCalc = computeDiscountFromValue(discountValue, subtotal)
  const finalTotal = discountCalc.total

  const onIncrement = (lineId: string) =>
    onUpdateDraft((prev) => ({
      ...prev,
      cart: prev.cart.map((l) =>
        l.id === lineId ? { ...l, quantity: l.quantity + 1 } : l
      ),
    }))

  const onDecrement = (lineId: string) =>
    onUpdateDraft((prev) => ({
      ...prev,
      cart: prev.cart.map((l) =>
        l.id === lineId
          ? { ...l, quantity: Math.max(1, l.quantity - 1) }
          : l
      ),
    }))

  const onRemove = (lineId: string) =>
    onUpdateDraft((prev) => ({
      ...prev,
      cart: prev.cart.filter((l) => l.id !== lineId),
    }))

  const onAddAddon = (lineId: string, addon: CartLineAddon) =>
    onUpdateDraft((prev) => ({
      ...prev,
      cart: prev.cart.map((l) =>
        l.id === lineId
          ? l.addons.some((a) => a.productId === addon.productId)
            ? l
            : { ...l, addons: [...l.addons, addon] }
          : l
      ),
    }))

  const onRemoveAddon = (lineId: string, addonProductId: string) =>
    onUpdateDraft((prev) => ({
      ...prev,
      cart: prev.cart.map((l) =>
        l.id === lineId
          ? {
              ...l,
              addons: l.addons.filter((a) => a.productId !== addonProductId),
            }
          : l
      ),
    }))

  const onClearCart = () =>
    onUpdateDraft((prev) => ({
      ...prev,
      cart: [],
    }))

  const onCheckout = () => {
    if (!hasItems) return
    setCartView("checkout")
  }

  const discountInput = { items, subtotal }

  return (
    <div
      className={cn(
        "relative flex h-full w-full flex-col overflow-hidden border-l bg-sidebar text-sidebar-foreground",
        className
      )}
    >
      <div className="flex h-full w-full flex-col">
        <div className="flex items-center justify-between border-b px-4 py-3.5">
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-foreground">Cart</h3>
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-medium text-primary-foreground">
                {count}
              </span>
            </div>
            <div className="text-xs text-muted-foreground">
              {items.length === 0
                ? "No items"
                : `${items.length} line${items.length === 1 ? "" : "s"}`}
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClearCart}
            disabled={!hasItems}
            className="h-8 text-xs text-muted-foreground hover:text-destructive"
          >
            Clear Cart
          </Button>
        </div>

        <div className="flex-1 min-h-0 overflow-hidden">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 px-5 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-muted/60 text-muted-foreground">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-6 w-6"
                >
                  <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                  <path d="M3 6h18" />
                  <path d="M16 10a4 4 0 0 1-8 0" />
                </svg>
              </div>
              <div className="flex flex-col gap-1">
                <div className="text-sm font-medium text-foreground">
                  Cart is empty
                </div>
                <div className="text-xs text-muted-foreground">
                  Add products to start the order.
                </div>
              </div>
            </div>
          ) : (
            <ScrollArea className="h-full w-full">
              <ul className="flex flex-col gap-3 p-4">
                {items.map((line) => (
                  <CartItem
                    key={line.id}
                    line={line}
                    onIncrement={onIncrement}
                    onDecrement={onDecrement}
                    onRemove={onRemove}
                    onAddAddon={onAddAddon}
                    onRemoveAddon={onRemoveAddon}
                    onRequestOpenAddons={openAddonModal}
                  />
                ))}
              </ul>
            </ScrollArea>
          )}
        </div>

        <div className="shrink-0 border-t bg-sidebar px-4 py-4">
          <div className="space-y-1.5 rounded-xl border border-border bg-card/60 p-3 text-sm">
            <div className="flex items-center justify-between text-muted-foreground">
              <span>Subtotal</span>
              <span className="tabular-nums text-foreground">
                {formatQAR(subtotal)}
              </span>
            </div>
            <div className="flex items-center justify-between text-muted-foreground">
              <span>Items</span>
              <span className="tabular-nums text-foreground">{count}</span>
            </div>

            <div className="mt-2 border-t border-border pt-2">
              <DiscountSelector
                value={discountValue}
                onChange={setDiscountValue}
                input={discountInput}
                subtotal={subtotal}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between border-t border-border pt-2 text-base font-semibold">
              <span>Total</span>
              <span className="tabular-nums text-primary">
                {formatQAR(finalTotal)}
              </span>
            </div>
          </div>

          <Button
            type="button"
            variant="default"
            onClick={onCheckout}
            disabled={!hasItems}
            className="mt-3 h-10 w-full font-medium shadow-none"
          >
            Checkout
          </Button>
        </div>
      </div>

      {cartView === "checkout" ? (
        <CheckoutPanel
          draft={draft}
          discountValue={discountValue}
          onBack={() => setCartView("cart")}
          onOrderCreated={onOrderCreated}
        />
      ) : null}

      <AddonModal
        open={selectedAddonLine !== null}
        line={selectedAddonLine}
        onClose={() => setSelectedAddonLineId(null)}
        onAdd={onAddAddon}
        onRemove={onRemoveAddon}
      />
    </div>
  )
}

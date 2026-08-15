import * as React from "react"
import type { DemoProduct, ProductCategory } from "@/data/demo-products"
import { DEMO_PRODUCTS, PRODUCT_CATEGORIES } from "@/data/demo-products"
import type { CartLine, OrderDraft } from "@/lib/order-wizard"
import { cartItemsCount } from "@/lib/order-wizard"
import { SharedProductGrid } from "../shared/shared-product-grid"
import type { ProductGridColumns } from "../shared/product-grid-column-control"
import { CartPanel } from "./cart-panel"
import {
  Sheet,
  SheetContent,
} from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { ShoppingCart } from "lucide-react"
import { fetchProducts } from "@/services/api/products"
import { USE_BACKEND_API } from "@/services/api/client"

export interface PosViewProps {
  draft: OrderDraft
  onUpdateDraft: (updater: (prev: OrderDraft) => OrderDraft) => void
  onClose?: () => void
  query?: string
  onQueryChange?: (v: string) => void
  gridColumns?: ProductGridColumns
  onGridColumnsChange?: (cols: ProductGridColumns) => void
  onOrderCreated?: (order: import("@/services/demo-orders-create").CreatedOrder) => void
}

const uid = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

export function PosView({
  draft,
  onUpdateDraft,
  onClose,
  query,
  onQueryChange,
  gridColumns,
  onGridColumnsChange,
  onOrderCreated,
}: PosViewProps) {
  const [category, setCategory] = React.useState<"all" | ProductCategory>("all")
  const [drawerOpen, setDrawerOpen] = React.useState(false)
  const [productsList, setProductsList] = React.useState<DemoProduct[]>(DEMO_PRODUCTS)
  const [productsLoading, setProductsLoading] = React.useState<boolean>(USE_BACKEND_API)

  React.useEffect(() => {
    if (!USE_BACKEND_API) {
      setProductsList(DEMO_PRODUCTS)
      setProductsLoading(false)
      return
    }
    let cancelled = false
    setProductsLoading(true)
    ;(async () => {
      try {
        const list = await fetchProducts({ page: 1, page_size: 200 })
        if (cancelled) return
        setProductsList(Array.isArray(list) && list.length > 0 ? list : DEMO_PRODUCTS)
      } catch (_err) {
        if (cancelled) return
        setProductsList(DEMO_PRODUCTS)
        void _err
      } finally {
        if (!cancelled) setProductsLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const cartCount = cartItemsCount(draft)

  const addProduct = React.useCallback(
    (product: DemoProduct) => {
      onUpdateDraft((prev) => {
        const existingIdx = prev.cart.findIndex(
          (l) => l.productId === product.id && l.addons.length === 0
        )
        if (existingIdx >= 0) {
          const cart = prev.cart.slice()
          const existing = cart[existingIdx]
          cart[existingIdx] = {
            ...existing,
            quantity: existing.quantity + 1,
          }
          return { ...prev, cart }
        }
        const line: CartLine = {
          id: uid(),
          productId: product.id,
          product,
          quantity: 1,
          addons: [],
        }
        return { ...prev, cart: [...prev.cart, line] }
      })
    },
    [onUpdateDraft]
  )

  return (
    <div className="relative flex h-full w-full flex-1 min-h-0 flex-col bg-background xl:flex-row">
      <div className="flex-1 min-w-0 min-h-0 overflow-hidden">
        <SharedProductGrid
          query={query}
          onQueryChange={onQueryChange}
          category={category}
          onCategoryChange={(v) => setCategory(v as ProductCategory)}
          columns={gridColumns}
          onColumnsChange={onGridColumnsChange}
          filterOptions={[
            { value: "all", label: "All" },
            ...PRODUCT_CATEGORIES.map((c) => ({
              value: c.value as ProductCategory | "all",
              label: c.label,
              description: c.description,
            })),
          ]}
          products={productsList}
          loading={productsLoading}
          onAdd={addProduct}
          showSearch={false}
          showColumnControl={false}
        />
      </div>

      <div className="hidden xl:flex xl:w-[440px] xl:shrink-0 xl:flex-col xl:border-l xl:border-sidebar-border xl:bg-sidebar xl:text-sidebar-foreground">
        <CartPanel
          draft={draft}
          onUpdateDraft={onUpdateDraft}
          onClose={onClose}
          onOrderCreated={onOrderCreated}
          className="!border-l-0"
        />
      </div>

      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent
          side="right"
          showCloseButton={true}
          className="w-[440px] sm:max-w-[440px] max-w-[92vw] !p-0 border-l border-sidebar-border bg-sidebar text-sidebar-foreground [&>button]:top-4 [&>button]:right-4"
        >
          <div className="flex h-full flex-col overflow-hidden pt-11">
            <CartPanel
              draft={draft}
              onUpdateDraft={onUpdateDraft}
              onClose={onClose}
              onOrderCreated={onOrderCreated}
              className="!border-l-0"
            />
          </div>
        </SheetContent>
      </Sheet>

      <Button
        type="button"
        variant="default"
        size="lg"
        onClick={() => setDrawerOpen(true)}
        className="fixed bottom-6 right-6 z-40 xl:hidden inline-flex items-center gap-2 rounded-2xl px-5 py-3 shadow-[0_10px_40px_-10px_rgba(0,0,0,0.3)] ring-1 ring-primary/20"
      >
        <ShoppingCart className="h-5 w-5" />
        <span className="font-semibold">Cart</span>
        <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-primary-foreground/20 px-1.5 text-[12px] font-bold tabular-nums">
          {cartCount}
        </span>
      </Button>
    </div>
  )
}

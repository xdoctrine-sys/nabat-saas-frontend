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
import { AlertTriangle, Loader2, RefreshCw, ShoppingCart } from "lucide-react"
import { fetchProducts } from "@/services/api/products"
import { USE_BACKEND_API } from "@/services/api/client"
import type { CreatedOrder } from "@/services/demo-orders-create"
import type { CreateOrderBackendResult } from "@/services/api/orders"

export interface PosViewProps {
  draft: OrderDraft
  onUpdateDraft: (updater: (prev: OrderDraft) => OrderDraft) => void
  onClose?: () => void
  query?: string
  onQueryChange?: (v: string) => void
  gridColumns?: ProductGridColumns
  onGridColumnsChange?: (cols: ProductGridColumns) => void
  onOrderCreated?: (order: CreatedOrder, backend?: CreateOrderBackendResult) => void
}

const uid = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

const PRODUCTS_PAGE_SIZE = 50

function hasStoredToken(): boolean {
  try {
    return !!window?.localStorage?.getItem("NABAT_SAAS_TOKEN")?.trim()
  } catch {
    return false
  }
}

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
  const [productsList, setProductsList] = React.useState<DemoProduct[]>([])
  const [productsLoading, setProductsLoading] = React.useState<boolean>(USE_BACKEND_API)
  const [productsError, setProductsError] = React.useState<string | null>(null)
  const [productsLoadNonce, setProductsLoadNonce] = React.useState(0)

  React.useEffect(() => {
    if (!USE_BACKEND_API) {
      setProductsList(DEMO_PRODUCTS.slice())
      setProductsLoading(false)
      setProductsError(null)
      return
    }
    if (!hasStoredToken()) {
      setProductsList(DEMO_PRODUCTS.slice())
      setProductsError("Login required to load products from the backend.")
      setProductsLoading(false)
      return
    }
    let cancelled = false
    setProductsLoading(true)
    setProductsError(null)
    ;(async () => {
      try {
        const list = await fetchProducts({ page: 1, page_size: PRODUCTS_PAGE_SIZE })
        if (cancelled) return
        const final = Array.isArray(list) && list.length > 0 ? list : DEMO_PRODUCTS.slice()
        setProductsList(final)
        setProductsError(null)
      } catch (err) {
        if (cancelled) return
        const msg = err instanceof Error ? err.message : String(err)
        setProductsError(msg)
        setProductsList(DEMO_PRODUCTS.slice())
      } finally {
        if (!cancelled) setProductsLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [productsLoadNonce])

  const retryLoadProducts = React.useCallback(() => {
    setProductsLoadNonce((n) => n + 1)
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
      <div className="flex-1 min-w-0 min-h-0 overflow-hidden flex flex-col">
        {productsError && !productsLoading ? (
          <div className="flex items-center gap-3 border-b px-4 py-3 bg-amber-500/10">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
            <div className="flex-1 text-xs text-amber-800 dark:text-amber-200 min-w-0 truncate">
              Unable to load products: <span className="font-medium">{productsError}</span>
              <span className="text-amber-700/80 dark:text-amber-200/80"> — Showing demo catalogue.</span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={retryLoadProducts}
              className="h-7 gap-1 text-xs shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </Button>
          </div>
        ) : null}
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
          className="flex-1 min-h-0"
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

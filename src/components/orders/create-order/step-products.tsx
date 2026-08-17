import * as React from "react"
import type { DemoProduct, ProductCategory } from "@/data/demo-products"
import { DEMO_PRODUCTS, PRODUCT_CATEGORIES } from "@/data/demo-products"
import type { CartLine, OrderDraft } from "@/lib/order-wizard"
import { cartItemsCount } from "@/lib/order-wizard"
import { SharedProductGrid } from "../shared/shared-product-grid"
import type { ProductGridColumns } from "../shared/product-grid-column-control"
import type { ProductFilterOption } from "../shared/product-filters"
import { CartPanel } from "./cart-panel"
import {
  Sheet,
  SheetContent,
} from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { AlertTriangle, Loader2, RefreshCw, ShoppingCart } from "lucide-react"
import { fetchProducts, type BackendProductsResult } from "@/services/api/products"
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

function buildCategoryFilterOptions(
  result: BackendProductsResult | null
): ProductFilterOption[] {
  const allOption: ProductFilterOption = { value: "all", label: "All" }
  if (!result) return [allOption]
  if (result.kind === "demo") {
    return [
      allOption,
      ...PRODUCT_CATEGORIES.map((c) => ({
        value: c.value as "all" | ProductCategory,
        label: c.label,
        description: c.description,
      })),
    ]
  }
  const raw = result.rawCategories ?? []
  if (raw.length === 0) return [allOption]
  return [
    allOption,
    ...raw.map((rc) => ({
      value: rc.key as "all" | ProductCategory,
      label: rc.label,
      description: `${rc.count} item${rc.count === 1 ? "" : "s"}`,
    })),
  ]
}

function normalizeProductCategoryForBackendBuckets(
  p: DemoProduct,
  rawKeys: string[]
): ProductCategory {
  if (!rawKeys.length) return p.category
  if (rawKeys.includes(p.category)) return p.category
  const match = rawKeys.find((k) => k.toLowerCase() === p.category.toLowerCase())
  if (match) return match as ProductCategory
  return p.category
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
  const [backendResult, setBackendResult] = React.useState<BackendProductsResult | null>(null)

  React.useEffect(() => {
    if (!USE_BACKEND_API) {
      const demoResult: BackendProductsResult = {
        kind: "demo",
        products: DEMO_PRODUCTS.slice(),
        error: null,
        rawCategories: [
          { key: "plant", label: "Plants Only", count: DEMO_PRODUCTS.filter((p) => p.category === "plant").length },
          { key: "pot", label: "Pots", count: DEMO_PRODUCTS.filter((p) => p.category === "pot").length },
          {
            key: "plant_with_pot",
            label: "Plants with Pots",
            count: DEMO_PRODUCTS.filter((p) => p.category === "plant_with_pot").length,
          },
        ],
      }
      setBackendResult(demoResult)
      setProductsList(demoResult.products)
      setProductsLoading(false)
      setProductsError(null)
      return
    }
    if (!hasStoredToken()) {
      setBackendResult({
        kind: "backend",
        products: [],
        error: { message: "Login required to load products from the backend." },
        rawCategories: [],
      })
      setProductsList([])
      setProductsError("Login required to load products from the backend.")
      setProductsLoading(false)
      return
    }
    let cancelled = false
    setProductsLoading(true)
    setProductsError(null)
    ;(async () => {
      try {
        const result = await fetchProducts({ page: 1, page_size: PRODUCTS_PAGE_SIZE })
        if (cancelled) return
        setBackendResult(result)
        setProductsList(result.products ?? [])
        setProductsError(null)
      } catch (err) {
        if (cancelled) return
        const msg = err instanceof Error ? err.message : String(err)
        setProductsError(msg)
        setBackendResult({
          kind: "backend",
          products: [],
          error: { message: msg },
          rawCategories: [],
        })
        setProductsList([])
      } finally {
        if (!cancelled) setProductsLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [productsLoadNonce])

  React.useEffect(() => {
    setCategory("all")
  }, [backendResult?.kind])

  const retryLoadProducts = React.useCallback(() => {
    setProductsLoadNonce((n) => n + 1)
  }, [])

  const cartCount = cartItemsCount(draft)

  const filterOptions = React.useMemo(
    () => buildCategoryFilterOptions(backendResult),
    [backendResult]
  )

  const isDemoActive = backendResult?.kind === "demo"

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
    <div className="relative flex h-full w-full flex-1 min-h-0 flex-col bg-background lg:flex-row">
      <div className="flex-1 min-w-0 min-h-0 overflow-hidden flex flex-col">
        {productsError && !productsLoading ? (
          <div className="flex items-center gap-3 border-b px-4 py-3 bg-destructive/10">
            <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />
            <div className="flex-1 text-xs text-destructive min-w-0 truncate">
              <span className="font-semibold">Unable to load products from backend.</span>{" "}
              <span className="opacity-80">{productsError}</span>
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
        {isDemoActive ? (
          <div className="flex items-center gap-2 border-b px-4 py-2 bg-muted/40">
            <Badge variant="secondary" className="h-5 text-[10px] font-medium">
              Demo products
            </Badge>
            <span className="text-[11px] text-muted-foreground">
              VITE_USE_BACKEND_API=false — catalogue hors-ligne.
            </span>
          </div>
        ) : null}
        <SharedProductGrid
          query={query}
          onQueryChange={onQueryChange}
          category={category}
          onCategoryChange={(v) => setCategory(v as ProductCategory)}
          columns={gridColumns}
          onColumnsChange={onGridColumnsChange}
          filterOptions={filterOptions}
          products={productsList}
          loading={productsLoading}
          onAdd={addProduct}
          showSearch={false}
          showColumnControl={false}
          emptyTitle={productsError ? "Backend products unavailable" : "No products"}
          emptyDescription={
            productsError
              ? "Fix the connection and click Retry above."
              : "No product matches your filters."
          }
          className="flex-1 min-h-0"
        />
      </div>

      <div className="hidden lg:flex lg:w-[370px] xl:w-[410px] 2xl:w-[440px] shrink-0 flex-col border-l border-sidebar-border bg-sidebar text-sidebar-foreground">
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
        className="fixed bottom-5 right-5 z-40 lg:hidden inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 shadow-[0_10px_40px_-10px_rgba(0,0,0,0.35)] ring-1 ring-primary/20"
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

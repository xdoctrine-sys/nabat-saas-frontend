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
import { useAuth } from "@/hooks/AuthContext"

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

const PRODUCTS_PAGE_SIZE = 20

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

function mergeRawCategories(
  a: BackendProductsResult["rawCategories"],
  b: BackendProductsResult["rawCategories"]
): BackendProductsResult["rawCategories"] {
  if (!a || a.length === 0) return b ?? []
  if (!b || b.length === 0) return a ?? []
  const acc = new Map<string, { key: string; label: string; count: number }>()
  for (const c of a) acc.set(c.key, { ...c })
  for (const c of b) {
    const prev = acc.get(c.key)
    if (prev) {
      if (!prev.label && c.label) prev.label = c.label
      prev.count = Math.max(prev.count, c.count)
    } else {
      acc.set(c.key, { ...c })
    }
  }
  return Array.from(acc.values()).sort((x, y) => y.count - x.count)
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
  const [loadingInitial, setLoadingInitial] = React.useState<boolean>(USE_BACKEND_API)
  const [loadingMore, setLoadingMore] = React.useState<boolean>(false)
  const [productsError, setProductsError] = React.useState<string | null>(null)
  const [productsLoadNonce, setProductsLoadNonce] = React.useState(0)
  const [backendResult, setBackendResult] = React.useState<BackendProductsResult | null>(null)
  const [hasNext, setHasNext] = React.useState<boolean>(false)
  const [page, setPage] = React.useState<number>(1)
  const pageRef = React.useRef<number>(1)
  const backendResultRef = React.useRef<BackendProductsResult | null>(null)
  const loadingRef = React.useRef<boolean>(false)
  const didLoadInitialRef = React.useRef<boolean>(false)
  const loadMoreErrorRef = React.useRef<string | null>(null)
  const [loadMoreError, setLoadMoreError] = React.useState<string | null>(null)

  React.useEffect(() => {
    backendResultRef.current = backendResult
  }, [backendResult])

  const { backendSessionConnected, isAuthenticated, authLoading: authLoadingGlobal } = useAuth()

  const loadPage = React.useCallback(async (targetPage: number, mode: "replace" | "append") => {
    if (loadingRef.current) return
    loadingRef.current = true
    try {
      console.info("[ProductsStep] fetch products page=" + targetPage + " mode=" + mode + " auth_session_connected=" + String(backendSessionConnected) + " authLoading_global=" + String(authLoadingGlobal))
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
          pagination: { page: 1, pageSize: PRODUCTS_PAGE_SIZE, count: DEMO_PRODUCTS.length, hasNext: false },
        }
        if (mode === "replace") {
          setBackendResult(demoResult)
          backendResultRef.current = demoResult
          setProductsList(demoResult.products)
          setLoadingInitial(false)
          setLoadingMore(false)
          setHasNext(false)
          setPage(1)
          pageRef.current = 1
        } else {
          setHasNext(false)
          setLoadingMore(false)
        }
        setProductsError(null)
        setLoadMoreError(null)
        loadMoreErrorRef.current = null
        console.info("[ProductsStep] products loaded count=" + demoResult.products.length + " page=" + targetPage + " mode=" + mode + " hasNext=false (demo)")
        return
      }
      const authReady =
        !authLoadingGlobal &&
        (backendSessionConnected === true || isAuthenticated === true)
      if (authLoadingGlobal) {
        const pending: BackendProductsResult = {
          kind: "backend",
          products: [],
          error: null,
          rawCategories: [],
          pagination: { page: 1, pageSize: PRODUCTS_PAGE_SIZE, count: 0, hasNext: false },
        }
        if (mode === "replace") {
          setBackendResult(pending)
          backendResultRef.current = pending
          setProductsList([])
          setProductsError(null)
          setLoadingInitial(true)
          setHasNext(false)
          setPage(1)
          pageRef.current = 1
        } else {
          setLoadingMore(true)
        }
        console.warn("[ProductsStep] waiting for backend session verification (auth loading)")
        return
      }
      if (!authReady) {
        const empty: BackendProductsResult = {
          kind: "backend",
          products: [],
          error: { message: "Login required to load products from the backend." },
          rawCategories: [],
          pagination: { page: 1, pageSize: PRODUCTS_PAGE_SIZE, count: 0, hasNext: false },
        }
        if (mode === "replace") {
          setBackendResult(empty)
          backendResultRef.current = empty
          setProductsList([])
          setProductsError("Login required to load products from the backend.")
          setLoadingInitial(false)
          setHasNext(false)
          setPage(1)
          pageRef.current = 1
        } else {
          setLoadingMore(false)
        }
        console.warn("[ProductsStep] skipped — backend session not connected. Please sign in first.", { backendSessionConnected, isAuthenticated, authLoadingGlobal })
        return
      }
      console.info("[ProductsStep] auth session connected=true → calling /api/products/ page=" + targetPage)
      if (mode === "replace") {
        setLoadingInitial(true)
        setProductsError(null)
      } else {
        setLoadingMore(true)
        setLoadMoreError(null)
        loadMoreErrorRef.current = null
      }
      try {
        const result = await fetchProducts({ page: targetPage, page_size: PRODUCTS_PAGE_SIZE })
        const pg = result.pagination
        if (mode === "replace") {
          setBackendResult(result)
          backendResultRef.current = result
          setProductsList(result.products ?? [])
          setProductsError(null)
          setHasNext(!!pg?.hasNext ?? false)
          setPage(targetPage)
          pageRef.current = targetPage
        } else {
          setProductsList((prev) => {
            const seenIds = new Set(prev.map((p) => p.id))
            const merged = prev.slice()
            for (const np of result.products ?? []) {
              if (!seenIds.has(np.id)) merged.push(np)
            }
            const prevBR = backendResultRef.current
            const updated: BackendProductsResult = prevBR
              ? {
                  ...prevBR,
                  products: merged,
                  rawCategories: mergeRawCategories(prevBR.rawCategories, result.rawCategories),
                  pagination: result.pagination,
                }
              : result
            setBackendResult(updated)
            backendResultRef.current = updated
            return merged
          })
          setHasNext(!!pg?.hasNext ?? false)
          setPage(targetPage)
          pageRef.current = targetPage
        }
        console.info("[ProductsStep] products loaded count=" + (result.products ?? []).length + " page=" + targetPage + " mode=" + mode + " hasNext=" + String(!!pg?.hasNext))
      } catch (err) {
        console.error("[ProductsStep] failed", err)
        const msg = err instanceof Error ? err.message : String(err)
        if (mode === "replace") {
          setProductsError(msg)
          const empty: BackendProductsResult = {
            kind: "backend",
            products: [],
            error: { message: msg },
            rawCategories: [],
            pagination: { page: 1, pageSize: PRODUCTS_PAGE_SIZE, count: 0, hasNext: false },
          }
          setBackendResult(empty)
          backendResultRef.current = empty
          setProductsList([])
          setHasNext(false)
        } else {
          setLoadMoreError(msg)
          loadMoreErrorRef.current = msg
        }
      } finally {
        if (mode === "replace") setLoadingInitial(false)
        else setLoadingMore(false)
      }
    } finally {
      loadingRef.current = false
    }
  }, [backendSessionConnected, isAuthenticated, authLoadingGlobal])

  React.useEffect(() => {
    console.info("[ProductsStep] render", {
      productsCount: productsList.length,
      page,
      hasNext,
      loadingInitial,
      loadingMore,
    })
  })

  React.useEffect(() => {
    console.info("[ProductsStep] effect load initial nonce=", productsLoadNonce, "didLoad=", didLoadInitialRef.current)
    if (didLoadInitialRef.current && productsLoadNonce === 0) return
    didLoadInitialRef.current = true
    void loadPage(1, "replace")
  }, [productsLoadNonce, loadPage])

  React.useEffect(() => {
    return () => {
      didLoadInitialRef.current = false
    }
  }, [])

  const onLoadMore = React.useCallback(() => {
    if (loadingInitial || loadingMore || !hasNext || loadingRef.current) return
    const nextPage = Math.max(pageRef.current + 1, 2)
    void loadPage(nextPage, "append")
  }, [loadingInitial, loadingMore, hasNext, loadPage])

  const retryLoadMore = React.useCallback(() => {
    if (loadingRef.current) return
    const nextPage = pageRef.current + 1
    void loadPage(nextPage, "append")
  }, [loadPage])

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
    <div className="relative flex h-full w-full flex-1 min-h-0 flex-col bg-background lg:flex-row overflow-hidden">
      <div className="flex-1 min-w-0 min-h-0 overflow-hidden flex flex-col">
        {productsError && !loadingInitial ? (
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
          loading={loadingInitial}
          loadingMore={loadingMore}
          hasNextPage={hasNext}
          onLoadMore={onLoadMore}
          loadMoreError={loadMoreError}
          onRetryLoadMore={retryLoadMore}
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
          scrollPaddingBottom="40px"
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
        className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] right-5 z-40 lg:hidden inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 shadow-[0_10px_40px_-10px_rgba(0,0,0,0.35)] ring-1 ring-primary/20"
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

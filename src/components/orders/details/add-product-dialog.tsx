import * as React from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { X, Loader2, RefreshCw, AlertTriangle } from "lucide-react"
import {
  SharedProductGrid,
} from "@/components/orders/shared/shared-product-grid"
import {
  type DemoProduct,
  PRODUCT_CATEGORIES,
  type ProductCategory,
} from "@/data/demo-products"
import type { ProductFilterOption } from "@/components/orders/shared/product-filters"
import {
  fetchProducts,
  type BackendProductsResult,
} from "@/services/api/products"
import { USE_BACKEND_API } from "@/services/api/client"
import { useAuth } from "@/hooks/AuthContext"

export interface AddProductDialogProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  onAdd: (product: DemoProduct) => void
  title?: string
}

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
  const safeRawCats = Array.isArray(result.rawCategories) ? result.rawCategories : []
  if (safeRawCats.length === 0) return [allOption]
  return [
    allOption,
    ...safeRawCats.map((rc) => ({
      value: rc.key as "all" | ProductCategory,
      label: rc.label,
      description: `${rc.count} item${rc.count === 1 ? "" : "s"}`,
    })),
  ]
}

export function AddProductDialog({
  open,
  onOpenChange,
  onAdd,
  title = "Add Product",
}: AddProductDialogProps) {
  const [productsList, setProductsList] = React.useState<DemoProduct[]>([])
  const [loadingInitial, setLoadingInitial] = React.useState<boolean>(false)
  const [loadingMore, setLoadingMore] = React.useState<boolean>(false)
  const [productsError, setProductsError] = React.useState<string | null>(null)
  const [productsLoadNonce, setProductsLoadNonce] = React.useState(0)
  const [backendResult, setBackendResult] = React.useState<BackendProductsResult | null>(null)
  const [hasNext, setHasNext] = React.useState<boolean>(false)
  const pageRef = React.useRef<number>(1)
  const backendResultRef = React.useRef<BackendProductsResult | null>(null)
  const loadingRef = React.useRef<boolean>(false)
  const didLoadInitialRef = React.useRef<boolean>(false)
  const loadMoreErrorRef = React.useRef<string | null>(null)
  const [loadMoreError, setLoadMoreError] = React.useState<string | null>(null)
  const [category, setCategory] = React.useState<"all" | ProductCategory>("all")

  React.useEffect(() => {
    backendResultRef.current = backendResult
  }, [backendResult])

  const { backendSessionConnected, isAuthenticated, authLoading: authLoadingGlobal } = useAuth()

  const mergeRawCategories = (
    a: BackendProductsResult["rawCategories"],
    b: BackendProductsResult["rawCategories"]
  ): BackendProductsResult["rawCategories"] => {
    const safeA = Array.isArray(a) ? a : []
    const safeB = Array.isArray(b) ? b : []
    if (safeA.length === 0) return safeB
    if (safeB.length === 0) return safeA
    const acc = new Map<string, { key: string; label: string; count: number }>()
    for (const c of safeA) acc.set(c.key, { ...c })
    for (const c of safeB) {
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

  const loadPage = React.useCallback(async (targetPage: number, mode: "replace" | "append") => {
    if (loadingRef.current) return
    loadingRef.current = true
    try {
      console.log("[EditOrderAddProduct] load_page start", {
        targetPage,
        mode,
        backendSessionConnected,
        authLoadingGlobal,
      })
      if (!USE_BACKEND_API) {
        const { DEMO_PRODUCTS } = await import("@/data/demo-products")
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
          setProductsList(Array.isArray(demoResult.products) ? demoResult.products : [])
          setLoadingInitial(false)
          setLoadingMore(false)
          setHasNext(false)
          pageRef.current = 1
        } else {
          setHasNext(false)
          setLoadingMore(false)
        }
        setProductsError(null)
        setLoadMoreError(null)
        loadMoreErrorRef.current = null
        console.log("[EditOrderAddProduct] products_count", (demoResult.products ?? []).length)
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
          pageRef.current = 1
        } else {
          setLoadingMore(true)
        }
        console.warn("[EditOrderAddProduct] waiting for auth session verification")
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
          pageRef.current = 1
        } else {
          setLoadingMore(false)
        }
        console.warn("[EditOrderAddProduct] skipped — backend session not connected")
        return
      }
      console.log("[EditOrderAddProduct] calling /api/products/ page=" + targetPage)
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
        const safeProducts = Array.isArray(result.products) ? result.products : []
        if (mode === "replace") {
          setBackendResult(result)
          backendResultRef.current = result
          setProductsList(safeProducts)
          setProductsError(null)
          setHasNext(!!pg?.hasNext ?? false)
          pageRef.current = targetPage
        } else {
          setProductsList((prev) => {
            const prevSafe = Array.isArray(prev) ? prev : []
            const seenIds = new Set(prevSafe.map((p) => p.id))
            const merged = prevSafe.slice()
            for (const np of safeProducts) {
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
          pageRef.current = targetPage
        }
        console.log("[EditOrderAddProduct] products_count", safeProducts.length)
        const safeCats = Array.isArray(result.rawCategories) ? result.rawCategories : []
        console.log("[EditOrderAddProduct] categories_count", safeCats.length)
      } catch (err) {
        console.error("[EditOrderAddProduct] failed", err)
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
    if (!open) return
    console.log("[EditOrderAddProduct] dialog opened — triggering load nonce=" + productsLoadNonce)
    if (!didLoadInitialRef.current) {
      didLoadInitialRef.current = true
    }
    void loadPage(1, "replace")
  }, [open, productsLoadNonce, loadPage])

  React.useEffect(() => {
    if (!open) {
      didLoadInitialRef.current = false
      setCategory("all")
    }
  }, [open])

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

  const safeProducts = React.useMemo(
    () => (Array.isArray(productsList) ? productsList : []),
    [productsList]
  )

  const filterOptions = React.useMemo(
    () => buildCategoryFilterOptions(backendResult),
    [backendResult]
  )

  const isDemoActive = backendResult?.kind === "demo"

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-hidden p-0 sm:max-w-3xl">
        <DialogHeader className="border-b border-border px-4 py-3 sm:px-5">
          <div className="flex items-center gap-3">
            <DialogTitle className="text-base font-semibold">{title}</DialogTitle>
            <DialogClose asChild>
              <Button type="button" variant="ghost" size="icon" className="h-8 w-8 ml-auto">
                <X className="h-4 w-4" />
              </Button>
            </DialogClose>
          </div>
        </DialogHeader>
        <div className="max-h-[65vh] overflow-hidden flex flex-col">
          {productsError && !loadingInitial ? (
            <div className="flex items-center gap-3 border-b px-4 py-3 bg-destructive/10 shrink-0">
              <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />
              <div className="flex-1 text-xs text-destructive min-w-0 truncate">
                <span className="font-semibold">Unable to load products.</span>{" "}
                <span className="opacity-80">Retry.</span>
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
          {loadingInitial && safeProducts.length === 0 ? (
            <div className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading products...
            </div>
          ) : (
            <SharedProductGrid
              products={safeProducts}
              category={category}
              onCategoryChange={(v) => setCategory(v as "all" | ProductCategory)}
              showHeader={false}
              showSearch
              showColumnControl={false}
              filterOptions={filterOptions}
              loading={false}
              loadingMore={loadingMore}
              hasNextPage={hasNext}
              onLoadMore={onLoadMore}
              loadMoreError={loadMoreError}
              onRetryLoadMore={retryLoadMore}
              onAdd={(p) => {
                onAdd(p)
                onOpenChange(false)
              }}
              emptyTitle={
                productsError ? "Unable to load products." : "No products found."
              }
              emptyDescription={
                productsError
                  ? "Retry."
                  : "Try a different category or search query."
              }
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

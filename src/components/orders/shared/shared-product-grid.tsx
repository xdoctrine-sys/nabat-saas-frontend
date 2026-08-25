import * as React from "react"
import { Search, Loader2, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { DemoProduct, ProductCategory } from "@/data/demo-products"
import {
  PRODUCT_CATEGORIES,
} from "@/data/demo-products"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import {
  ProductCard,
} from "./product-card"
import {
  ProductFilters,
  type ProductFilterOption,
} from "./product-filters"
import {
  ProductGridColumnControl,
  type ProductGridColumns,
  useProductGridColumns,
} from "./product-grid-column-control"

const DEFAULT_FILTER_OPTIONS: ProductFilterOption[] = [
  { value: "all", label: "All" },
  ...PRODUCT_CATEGORIES,
]

export interface SharedProductGridProps {
  products?: DemoProduct[]
  onAdd?: (product: DemoProduct) => void
  category?: "all" | ProductCategory
  onCategoryChange?: (v: "all" | ProductCategory) => void
  query?: string
  onQueryChange?: (v: string) => void
  showSearch?: boolean
  showHeader?: boolean
  showColumnControl?: boolean
  title?: string
  description?: string
  defaultColumns?: ProductGridColumns
  columns?: ProductGridColumns
  onColumnsChange?: (cols: ProductGridColumns) => void
  className?: string
  emptyTitle?: string
  emptyDescription?: string
  filterOptions?: ProductFilterOption[]
  loading?: boolean
  loadingMore?: boolean
  hasNextPage?: boolean
  onLoadMore?: () => void
  loadMoreError?: string | null
  onRetryLoadMore?: () => void
  footerExtra?: React.ReactNode
  scrollPaddingBottom?: string
}

function buildClassForCols(cols: ProductGridColumns): string {
  switch (cols) {
    case 3:
      return "grid-cols-2 sm:grid-cols-3"
    case 4:
      return "grid-cols-2 sm:grid-cols-3 md:grid-cols-4"
    case 6:
      return "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6"
    case 8:
      return "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8"
  }
}

export function SharedProductGrid({
  products,
  onAdd,
  category: categoryProp,
  onCategoryChange: onCategoryChangeProp,
  query: queryProp,
  onQueryChange: onQueryChangeProp,
  showSearch = true,
  showHeader = true,
  showColumnControl = true,
  title = "Products",
  description = "Browse the catalogue and add items to the order.",
  className,
  emptyTitle = "No products found.",
  emptyDescription = "Try a different category or search query.",
  filterOptions = DEFAULT_FILTER_OPTIONS,
  columns: columnsProp,
  onColumnsChange: onColumnsChangeProp,
  loading = false,
  loadingMore = false,
  hasNextPage = false,
  onLoadMore,
  loadMoreError = null,
  onRetryLoadMore,
  footerExtra = null,
  scrollPaddingBottom,
}: SharedProductGridProps) {
  const [internalCat, setInternalCat] = React.useState<"all" | ProductCategory>("all")
  const [internalQuery, setInternalQuery] = React.useState("")
  const [
    internalCols,
    setInternalCols,
  ] = useProductGridColumns()

  const safeProducts: DemoProduct[] = Array.isArray(products) ? products : []
  const safeFilterOptions: ProductFilterOption[] = Array.isArray(filterOptions)
    ? filterOptions
    : DEFAULT_FILTER_OPTIONS

  const category = categoryProp ?? internalCat
  const query = (queryProp ?? internalQuery) || ""
  const selectedCategory = category ?? "all"
  const setCategory = onCategoryChangeProp ?? setInternalCat
  const setQuery = onQueryChangeProp ?? setInternalQuery
  const effectiveCols = columnsProp ?? internalCols
  const setEffectiveCols = onColumnsChangeProp ?? setInternalCols

  const searchRef = React.useRef<HTMLInputElement | null>(null)

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    return safeProducts.filter((p) => {
      if (selectedCategory !== "all") {
        if (p.category === selectedCategory) {
          // match standard bucket -> include
        } else if (p.backendCategory) {
          const lowCat = String(selectedCategory).toLowerCase()
          const lowBc = String(p.backendCategory).toLowerCase()
          if (lowBc !== lowCat) return false
        } else {
          return false
        }
      }
      if (!q) return true
      return p.name.toLowerCase().includes(q)
    })
  }, [safeProducts, selectedCategory, query])

  const colsClass = buildClassForCols(effectiveCols)

  return (
    <div
      className={cn(
        "flex h-full w-full flex-col overflow-hidden bg-background",
        className
      )}
    >
      {showHeader ? (
        <div className="z-10 shrink-0 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/70">
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 px-4 py-3.5 md:px-5 md:py-4">
            <div className="flex flex-1 min-w-0 flex-col gap-3">
              <div>
                <h3 className="text-sm font-semibold tracking-tight text-foreground md:text-base">
                  {title}
                </h3>
                <p className="text-xs text-muted-foreground md:text-[13px]">
                  {description}
                </p>
              </div>

              {showSearch ? (
                <div className="relative w-full max-w-md">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    ref={searchRef}
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search products..."
                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 pl-8 text-sm shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                  />
                </div>
              ) : null}

              <ProductFilters
                value={category ?? "all"}
                onChange={(v) => setCategory(v as "all" | ProductCategory)}
                options={safeFilterOptions}
              />
            </div>

            {showColumnControl ? (
              <div className="flex shrink-0 items-center">
                <ProductGridColumnControl onChange={setEffectiveCols} />
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        <>
          {showSearch ? (
            <div className="shrink-0 border-b px-4 py-3 md:px-5">
              <div className="relative w-full">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search products..."
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 pl-8 text-sm shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                />
              </div>
              <ProductFilters
                value={category ?? "all"}
                onChange={(v) => setCategory(v as "all" | ProductCategory)}
                options={safeFilterOptions}
                className="mt-3"
              />
            </div>
          ) : null}
        </>
      )}

      <ScrollArea className="flex-1 min-h-0 w-full">
        {loading ? (
          <div className={cn("grid gap-3 p-3 md:p-4 xl:gap-3.5", colsClass)}>
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="flex flex-col gap-2 rounded-xl border border-border bg-card p-2.5">
                <Skeleton className="aspect-square w-full rounded-md" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
                <Skeleton className="h-8 w-full rounded-md" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex h-full min-h-[200px] flex-col items-center justify-center gap-2 px-5 py-10 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-muted/50 text-muted-foreground">
              <Search className="h-5 w-5" />
            </div>
            <div className="text-sm font-medium text-foreground">
              {emptyTitle}
            </div>
            <div className="text-xs text-muted-foreground">
              {emptyDescription}
            </div>
          </div>
        ) : (
          <div className={cn("grid gap-3 p-3 md:p-4 xl:gap-3.5", colsClass)}>
            {filtered.map((p) => (
              <ProductCard key={p.id} product={p} onAdd={onAdd} />
            ))}
          </div>
        )}
        {(!loading || loadingMore) && filtered.length > 0 ? (
          <div
            className={cn(
              "flex shrink-0 flex-col items-center gap-2 px-3 pb-3 md:px-4 md:pb-4 pt-1",
              scrollPaddingBottom ? undefined : "pb-5 md:pb-6"
            )}
            style={scrollPaddingBottom ? { paddingBottom: scrollPaddingBottom } : undefined}
          >
            {loadMoreError ? (
              <div className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                <span className="truncate max-w-xs">{loadMoreError}</span>
                {onRetryLoadMore ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onRetryLoadMore}
                    className="h-7 gap-1 shrink-0 text-[11px]"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Retry
                  </Button>
                ) : null}
              </div>
            ) : loadingMore ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Loading more products…
              </div>
            ) : hasNextPage ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onLoadMore}
                className="h-9 gap-1.5 rounded-lg text-xs"
              >
                Load more
              </Button>
            ) : (
              filtered.length > 0 ? (
                <div className="text-[11px] text-muted-foreground">All products loaded</div>
              ) : null
            )}
            {footerExtra}
          </div>
        ) : null}
      </ScrollArea>
    </div>
  )
}

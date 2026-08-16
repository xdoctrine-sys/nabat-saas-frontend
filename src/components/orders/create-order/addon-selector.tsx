import * as React from "react"
import { Plus, X, Search, Loader2, AlertCircle, RefreshCw, ChevronDown, ChevronUp } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import type { DemoProduct, ProductCategory } from "@/data/demo-products"
import { DEMO_PRODUCTS, formatQAR, imageForProduct } from "@/data/demo-products"
import type { CartLine, CartLineAddon } from "@/lib/order-wizard"
import { addonFromProduct } from "@/lib/order-wizard"
import { fetchProductAddons, textFromLocalized } from "@/services/api/products"
import { USE_BACKEND_API } from "@/services/api/client"

const suggestionsFor = (cat: ProductCategory): ProductCategory[] => {
  switch (cat) {
    case "plant":
      return ["pot"]
    case "pot":
      return ["plant"]
    case "plant_with_pot":
      return []
  }
}

const safeText = (v: unknown, fallback: string = ""): string =>
  textFromLocalized(v, fallback)

export interface AddonSelectorProps {
  line: CartLine
  onAdd: (addon: CartLineAddon) => void
  disabled?: boolean
}

export function AddonSelector({
  line,
  onAdd,
  disabled,
}: AddonSelectorProps) {
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState("")
  const [remoteAddons, setRemoteAddons] = React.useState<DemoProduct[] | null>(null)
  const [remoteLoading, setRemoteLoading] = React.useState<boolean>(false)
  const [remoteError, setRemoteError] = React.useState<string | null>(null)
  const preferred = suggestionsFor(line.product.category)
  const disabledForCategory = line.product.category === "plant_with_pot"
  const disabledFinal = disabled || disabledForCategory

  const productBackendId = React.useMemo(() => {
    const m = /^p-api-(\d+)$/.exec(line.productId)
    return m ? m[1] : String(line.productId)
  }, [line.productId])

  const loadAddons = React.useCallback(() => {
    const lineId = line.id
    const productId = productBackendId
    console.info("[AddonSelector] open", { lineId, productId })
    if (!USE_BACKEND_API) {
      setRemoteAddons(null)
      setRemoteLoading(false)
      setRemoteError(null)
      return
    }
    let cancelled = false
    setRemoteLoading(true)
    setRemoteError(null)
    if (remoteAddons === null) setRemoteAddons([])
    const url = `api/products/${encodeURIComponent(productId)}/addons/?page=1&page_size=50`
    console.info("[AddonSelector] fetch", url)
    fetchProductAddons(productBackendId, { page: 1, page_size: 50 })
      .then((addons) => {
        if (cancelled) return
        console.info("[AddonSelector] success", { count: addons.length })
        const converted: DemoProduct[] = addons.map((a) => {
          const safeName = safeText(a.productName, "Unnamed add-on") || "Unnamed add-on"
          if (safeName === "Unnamed add-on") {
            console.warn("[AddonSelector] invalid addon skipped", a)
          }
          return {
            id: String(a.productId || "").trim() || `addon-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: safeName,
            category: "pot",
            price: Number(a.price) && Number.isFinite(Number(a.price)) ? Number(a.price) : 0,
            imagePrompt: String(a.imagePrompt || ""),
            backendCategory: null,
          }
        })
        setRemoteAddons(converted)
      })
      .catch((e) => {
        if (cancelled) return
        const err = e instanceof Error ? e.message : String(e) || "Unable to load add-ons"
        console.error("[AddonSelector] failed", e)
        setRemoteError(err)
        setRemoteAddons([])
      })
      .finally(() => {
        if (cancelled) return
        setRemoteLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [line.id, productBackendId, USE_BACKEND_API])

  React.useEffect(() => {
    if (!open) return
    const cleanup = loadAddons()
    return () => {
      if (typeof cleanup === "function") cleanup()
    }
  }, [open, loadAddons])

  const demoList: DemoProduct[] = React.useMemo(() => {
    if (preferred.length === 0) return []
    return DEMO_PRODUCTS.filter((p) => preferred.includes(p.category))
  }, [preferred])

  const backendList: DemoProduct[] = remoteAddons ?? []

  const rawList: DemoProduct[] = USE_BACKEND_API ? backendList : demoList

  const list: DemoProduct[] = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return rawList
    return rawList.filter((p) => {
      const nameLower = safeText(p.name, "").toLowerCase()
      return nameLower.includes(q)
    })
  }, [rawList, query])

  const getAddedQuantity = (id: string): number => {
    const a = line.addons.find((x) => x.productId === id || x.productName === id)
    return a ? Math.max(1, a.quantity || 1) : 0
  }

  const handleAdd = React.useCallback(
    (p: DemoProduct) => {
      const existing = line.addons.find(
        (a) => a.productId === p.id || a.productName === p.id
      )
      if (existing) {
        return
      }
      onAdd(addonFromProduct(p, 1))
    },
    [onAdd, line.addons]
  )

  return (
    <div className="flex flex-col w-full">
      <div className="flex items-center justify-end gap-1">
        <Button
          type="button"
          variant={open ? "secondary" : "outline"}
          size="sm"
          disabled={disabledFinal}
          aria-expanded={open}
          className="h-7 gap-1 text-[11px]"
          onClick={() => {
            if (disabledFinal) return
            setOpen((prev) => !prev)
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          Add-on
          {line.addons.length > 0 ? (
            <span className="ml-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[9px] font-semibold text-primary-foreground">
              {line.addons.reduce((s, a) => s + Math.max(1, a.quantity || 1), 0)}
            </span>
          ) : null}
          {open ? (
            <ChevronUp className="ml-0.5 h-3.5 w-3.5" aria-hidden />
          ) : (
            <ChevronDown className="ml-0.5 h-3.5 w-3.5" aria-hidden />
          )}
        </Button>
      </div>
      {open ? (
        <div
          role="region"
          aria-label={`Add-ons for ${safeText(line.product.name, "product")}`}
          className={cn(
            "mt-3 flex flex-col overflow-hidden rounded-xl border border-border bg-background shadow-sm"
          )}
          style={{ maxHeight: 360 }}
        >
          <div className="sticky top-0 z-10 flex flex-col gap-2 border-b border-border bg-background px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 flex-col gap-0.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-foreground">
                  Add add-ons
                </div>
                <div className="truncate text-[11px] text-muted-foreground">
                  {safeText(line.product.name, "Product")}
                </div>
              </div>
            </div>
            <div className="relative w-full">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search add-ons..."
                className="h-8 w-full pl-7 text-xs"
                autoFocus
              />
            </div>
          </div>
          <ScrollArea className="flex-1 min-h-0" style={{ maxHeight: 260 }}>
            <div className="p-2">
              {remoteError ? (
                <div className="flex flex-col items-center justify-center gap-3 px-2 py-6 text-center">
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                    <AlertCircle className="h-5 w-5" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <div className="text-sm font-medium text-foreground">
                      Unable to load add-ons
                    </div>
                    <div className="max-w-xs text-xs text-muted-foreground">
                      {remoteError}
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => loadAddons()}
                    className="gap-1"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry
                  </Button>
                </div>
              ) : USE_BACKEND_API && remoteLoading ? (
                <div className="space-y-2 p-1">
                  <Skeleton className="h-14 w-full rounded-lg" />
                  <Skeleton className="h-14 w-full rounded-lg" />
                  <Skeleton className="h-14 w-full rounded-lg" />
                </div>
              ) : list.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-1 px-2 py-6 text-center">
                  <div className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-muted text-muted-foreground">
                    <Loader2 className="h-4 w-4" />
                  </div>
                  <div className="text-sm font-medium text-foreground">
                    No add-ons available
                  </div>
                  <div className="max-w-xs text-xs text-muted-foreground">
                    {USE_BACKEND_API
                      ? "This product has no compatible add-ons yet."
                      : "No matching add-ons in demo catalogue."}
                  </div>
                </div>
              ) : (
                <ul className="flex flex-col gap-1.5 p-1">
                  {list.map((p) => {
                    const addedQty = getAddedQuantity(p.id)
                    const isAdded = addedQty > 0
                    return (
                      <li
                        key={p.id}
                        className={cn(
                          "flex items-center gap-2 rounded-lg border p-2 transition-colors",
                          isAdded
                            ? "border-primary bg-primary/5"
                            : "border-border hover:border-primary/50 hover:bg-muted/30"
                        )}
                      >
                        <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-md border border-border bg-muted">
                          <img
                            src={imageForProduct(p)}
                            alt={safeText(p.name, "Add-on")}
                            className="h-full w-full object-cover"
                            onError={(e) => {
                              ;(e.currentTarget as HTMLImageElement).style.display =
                                "none"
                            }}
                          />
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <div className="truncate text-xs font-medium text-foreground">
                            {safeText(p.name, "Unnamed add-on")}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {formatQAR(p.price)}
                            {isAdded ? (
                              <span className="ml-2 text-primary">
                                · Added × {addedQty}
                              </span>
                            ) : null}
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant={isAdded ? "secondary" : "outline"}
                          size="sm"
                          onClick={() => !isAdded && handleAdd(p)}
                          disabled={isAdded}
                          className="h-7 shrink-0 text-[11px]"
                        >
                          {isAdded ? (
                            <>
                              <X className="mr-0.5 h-3.5 w-3.5" aria-hidden />
                              Added
                            </>
                          ) : (
                            <>
                              <Plus className="mr-0.5 h-3.5 w-3.5" aria-hidden />
                              Add
                            </>
                          )}
                        </Button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </ScrollArea>
        </div>
      ) : null}
    </div>
  )
}

export function RemoveAddonButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label="Remove add-on"
      onClick={onClick}
      className="h-6 w-6 text-muted-foreground hover:text-destructive"
    >
      <X className="h-3.5 w-3.5" />
    </Button>
  )
}

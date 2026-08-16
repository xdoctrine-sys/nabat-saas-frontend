import * as React from "react"
import { createPortal } from "react-dom"
import { Plus, X, Search, Loader2, AlertCircle, RefreshCw } from "lucide-react"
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
  onRequestOpen: (line: CartLine) => void
  disabled?: boolean
}

export function AddonSelector({
  line,
  onRequestOpen,
  disabled,
}: AddonSelectorProps) {
  const disabledForCategory = line.product.category === "plant_with_pot"
  const disabledFinal = disabled || disabledForCategory
  return (
    <div className="flex items-center justify-end">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabledFinal}
        aria-haspopup="dialog"
        className="h-7 gap-1 text-[11px]"
        onClick={() => !disabledFinal && onRequestOpen(line)}
      >
        <Plus className="h-3.5 w-3.5" />
        Add-on
        {line.addons.length > 0 ? (
          <span className="ml-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[9px] font-semibold text-primary-foreground">
            {line.addons.reduce((s, a) => s + Math.max(1, a.quantity || 1), 0)}
          </span>
        ) : null}
      </Button>
    </div>
  )
}

export interface AddonModalProps {
  line: CartLine | null
  open: boolean
  onClose: () => void
  onAdd: (lineId: string, addon: CartLineAddon) => void
}

export function AddonModal({
  line,
  open,
  onClose,
  onAdd,
}: AddonModalProps) {
  const [query, setQuery] = React.useState("")
  const [remoteAddons, setRemoteAddons] = React.useState<DemoProduct[] | null>(null)
  const [remoteLoading, setRemoteLoading] = React.useState<boolean>(false)
  const [remoteError, setRemoteError] = React.useState<string | null>(null)

  const productBackendId = React.useMemo(() => {
    if (!line) return null
    const m = /^p-api-(\d+)$/.exec(line.productId)
    return m ? m[1] : String(line.productId)
  }, [line])

  const loadAddons = React.useCallback(() => {
    if (!line || !productBackendId) return
    const lineId = line.id
    const productId = productBackendId
    console.info("[AddonModal] open", { lineId, productId })
    if (!USE_BACKEND_API) {
      setRemoteAddons(null)
      setRemoteLoading(false)
      setRemoteError(null)
      return
    }
    let cancelled = false
    setRemoteLoading(true)
    setRemoteError(null)
    setRemoteAddons((prev) => (prev === null ? [] : prev))
    const url = `api/products/${encodeURIComponent(productId)}/addons/?page=1&page_size=50`
    console.info("[AddonModal] fetch", url)
    fetchProductAddons(productBackendId, { page: 1, page_size: 50 })
      .then((addons) => {
        if (cancelled) return
        console.info("[AddonModal] success", { count: addons.length })
        const converted: DemoProduct[] = addons.map((a) => {
          const name = safeText(a.productName, "Unnamed add-on") || "Unnamed add-on"
          if (name === "Unnamed add-on") {
            console.warn("[AddonModal] invalid addon skipped", a)
          }
          return {
            id: String(a.productId || "").trim() || `addon-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name,
            category: "pot",
            price: Number.isFinite(Number(a.price)) ? Number(a.price) : 0,
            imagePrompt: String(a.imagePrompt || ""),
            backendCategory: null,
          }
        })
        setRemoteAddons(converted)
      })
      .catch((e) => {
        if (cancelled) return
        console.error("[AddonModal] failed", e)
        const err = e instanceof Error ? e.message : String(e) || "Unable to load add-ons"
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
  }, [line, productBackendId])

  React.useEffect(() => {
    if (!open || !line || !productBackendId) return
    setQuery("")
    const cleanup = loadAddons()
    return () => {
      if (typeof cleanup === "function") cleanup()
    }
  }, [open, line, productBackendId, loadAddons])

  React.useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation()
        onClose()
      }
    }
    document.addEventListener("keydown", onKey)
    const previousOverflow = document.body.style.overflow
    const previousPaddingRight = document.body.style.paddingRight
    document.body.style.overflow = "hidden"
    try {
      const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth
      if (scrollbarWidth > 0) {
        document.body.style.paddingRight = `${scrollbarWidth}px`
      }
    } catch {}
    return () => {
      document.removeEventListener("keydown", onKey)
      document.body.style.overflow = previousOverflow
      document.body.style.paddingRight = previousPaddingRight
    }
  }, [open, onClose])

  const preferred = line ? suggestionsFor(line.product.category) : []
  const demoList: DemoProduct[] = React.useMemo(() => {
    if (preferred.length === 0) return []
    return DEMO_PRODUCTS.filter((p) => preferred.includes(p.category))
  }, [preferred])
  const backendList: DemoProduct[] = remoteAddons ?? []
  const rawList: DemoProduct[] = USE_BACKEND_API ? backendList : demoList

  const list: DemoProduct[] = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return rawList
    return rawList.filter((p) => safeText(p.name, "").toLowerCase().includes(q))
  }, [rawList, query])

  const getAddedQuantity = (id: string): number => {
    if (!line) return 0
    const a = line.addons.find((x) => x.productId === id || x.productName === id)
    return a ? Math.max(1, a.quantity || 1) : 0
  }

  const handleAdd = React.useCallback(
    (p: DemoProduct) => {
      if (!line) return
      const existing = line.addons.find(
        (a) => a.productId === p.id || a.productName === p.id
      )
      if (existing) return
      onAdd(line.id, addonFromProduct(p, 1))
    },
    [line, onAdd]
  )

  const productName = line ? safeText(line.product.name, "Product") : ""

  const overlayRef = React.useRef<HTMLDivElement | null>(null)

  if (!open || !line) return null

  return createPortal(
    <div className="fixed inset-0" aria-modal="true" role="dialog" aria-label="Add add-ons">
      <div
        ref={overlayRef}
        className="fixed inset-0 z-[9999] bg-black/40 backdrop-blur-sm"
        onClick={(e) => {
          if (e.target === overlayRef.current) onClose()
        }}
      />
      <div className="pointer-events-none fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-6">
        <div
          className={cn(
            "pointer-events-auto flex flex-col overflow-hidden rounded-2xl bg-background shadow-2xl ring-1 ring-foreground/10 animate-in fade-in-0 zoom-in-95 duration-150"
          )}
          style={{
            width: "100%",
            maxWidth: "min(620px, calc(100vw - 24px))",
            maxHeight: "82vh",
          }}
        >
          <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-border bg-background px-4 py-4 sm:px-6 sm:pt-5">
            <div className="flex min-w-0 flex-col gap-1 pr-8">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-foreground">
                Add add-ons
              </div>
              <div className="truncate text-sm text-muted-foreground">
                {productName}
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Close"
              onClick={onClose}
              className="absolute right-3 top-3 h-8 w-8 text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          <div className="border-b border-border bg-background/80 px-4 py-3 sm:px-6">
            <div className="relative w-full">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search add-ons..."
                className="h-9 w-full pl-9 text-sm"
                autoFocus
              />
            </div>
          </div>

          <ScrollArea className="flex-1 min-h-0" style={{ maxHeight: "55vh" }}>
            <div className="px-3 py-3 sm:px-6 sm:py-4">
              {remoteError ? (
                <div className="flex flex-col items-center justify-center gap-3 px-2 py-8 text-center">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                    <AlertCircle className="h-5 w-5" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <div className="text-sm font-medium text-foreground">
                      Unable to load add-ons
                    </div>
                    <div className="max-w-sm text-xs text-muted-foreground">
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
                  <Skeleton className="h-14 w-full rounded-lg" />
                </div>
              ) : list.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-1 px-2 py-8 text-center">
                  <div className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-muted text-muted-foreground">
                    <Loader2 className="h-4 w-4" />
                  </div>
                  <div className="text-sm font-medium text-foreground">
                    No add-ons available for this product.
                  </div>
                  <div className="max-w-sm text-xs text-muted-foreground">
                    {USE_BACKEND_API
                      ? "This product has no compatible add-ons yet."
                      : "No matching add-ons in demo catalogue."}
                  </div>
                </div>
              ) : (
                <ul className="flex flex-col gap-2 p-0.5">
                  {list.map((p) => {
                    const addedQty = getAddedQuantity(p.id)
                    const isAdded = addedQty > 0
                    return (
                      <li
                        key={p.id}
                        className={cn(
                          "flex items-center gap-3 rounded-lg border p-3 transition-colors",
                          isAdded
                            ? "border-primary bg-primary/5"
                            : "border-border hover:border-primary/50 hover:bg-muted/30"
                        )}
                      >
                        <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-md border border-border bg-muted">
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
                          <div className="truncate text-sm font-medium text-foreground">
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
                          className="h-8 shrink-0 text-xs"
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

          <div className="sticky bottom-0 z-10 border-t border-border bg-background px-4 py-3 sm:px-6">
            <div className="flex items-center justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={onClose}>
                Done
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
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

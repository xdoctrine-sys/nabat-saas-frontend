import * as React from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from "@/components/ui/dialog"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import {
  AlertCircle,
  Check as CheckIcon,
  Loader2,
  Package2,
  Plus as PlusIcon,
  RefreshCw,
  X as XIcon,
} from "lucide-react"

import type { CartLine, CartLineAddon } from "@/lib/order-wizard"
import { addonFromProduct } from "@/lib/order-wizard"
import type { DemoProduct, ProductCategory } from "@/data/demo-products"
import { formatQAR } from "@/data/demo-products"
import {
  fetchProducts,
  textFromLocalized as safeText,
} from "@/services/api/products"
import {
  USE_BACKEND_API,
} from "@/services/api/client"
import { cn } from "@/lib/utils"

export interface AddonModalProps {
  open: boolean
  line: CartLine | null
  onClose: () => void
  onAdd: (lineId: string, addon: CartLineAddon) => void
  onRemove?: (lineId: string, addonProductId: string) => void
}

interface LoadedResult {
  items: DemoProduct[]
  count: number | null
  hasNext: boolean
  nextPage: number | null
  rawCategories: Array<{ key: string; label: string; count: number }>
}

const PAGE_SIZE = 50

function extractBackendProductId(productId: string): string | null {
  const m = /(\d+)/.exec(String(productId || ""))
  if (!m) return null
  return m[1]
}

function toCartLineAddon(p: DemoProduct, qty: number = 1): CartLineAddon {
  return addonFromProduct(p, qty)
}

async function fetchAddonPage(params: {
  page: number
  pageSize: number
}): Promise<LoadedResult> {
  const empty: LoadedResult = { items: [], count: 0, hasNext: false, nextPage: null, rawCategories: [] }
  try {
    const result = await fetchProducts({ page: params.page, page_size: params.pageSize })
    const count = result.products.length
    return {
      items: result.products,
      count,
      hasNext: false,
      nextPage: null,
      rawCategories: result.rawCategories ?? [],
    }
  } catch {
    return { ...empty, count: null }
  }
}

export function AddonModal(props: AddonModalProps) {
  const { open, line, onClose, onAdd, onRemove } = props

  const [search, setSearch] = React.useState("")
  const [activeCategory, setActiveCategory] = React.useState<string>("all")
  const [loading, setLoading] = React.useState(false)
  const [loadMoreLoading, setLoadMoreLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [items, setItems] = React.useState<DemoProduct[]>([])
  const [count, setCount] = React.useState<number | null>(null)
  const [hasNext, setHasNext] = React.useState(false)
  const [nextPage, setNextPage] = React.useState<number | null>(null)
  const [loadedPage, setLoadedPage] = React.useState(0)
  const [rawCategories, setRawCategories] = React.useState<LoadedResult["rawCategories"]>([])

  if (typeof console !== "undefined") {
    try {
      console.info("[AddonModal] render", { open, lineId: line?.id ?? null })
    } catch {
      void 0
    }
  }

  const cmdInputRef = React.useRef<HTMLInputElement | null>(null)

  const backendProductId = React.useMemo<string | null>(() => {
    if (!line) return null
    return extractBackendProductId(line.productId)
  }, [line])

  const selectedProductIds = React.useMemo(() => {
    const s = new Set<string>()
    if (line) for (const a of line.addons) s.add(a.productId)
    return s
  }, [line])

  const selectedCount = selectedProductIds.size

  React.useEffect(() => {
    if (typeof console !== "undefined") {
      try {
        console.info("[AddonModal] open watcher", { open, lineId: line?.id ?? null })
      } catch {
        void 0
      }
    }
    if (!open) return
    if (!line) return
    try {
      console.info("[AddonModal] open", { lineId: line.id, productId: line.productId })
    } catch {
      void 0
    }
    setSearch("")
    setActiveCategory("all")
    setError(null)
    setItems([])
    setRawCategories([])
    setCount(null)
    setHasNext(false)
    setNextPage(null)
    setLoadedPage(0)
    let cancelled = false
    setLoading(true)
    ;(async () => {
      try {
        const result = await fetchAddonPage({ page: 1, pageSize: PAGE_SIZE })
        if (cancelled) return
        const filtered = backendProductId
          ? result.items.filter(p => extractBackendProductId(p.id) !== backendProductId)
          : result.items
        setItems(filtered)
        setRawCategories(result.rawCategories)
        setCount(filtered.length)
        setHasNext(result.hasNext)
        setNextPage(result.nextPage)
        setLoadedPage(1)
      } catch (err) {
        if (cancelled) return
        const msg =
          err && err instanceof Error && err.message ? err.message : String(err || "Unable to load products")
        setError(msg)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [open, line?.id, backendProductId, line])

  React.useEffect(() => {
    if (!open) return
    const t = window.setTimeout(() => {
      const el = cmdInputRef.current
      if (el && document.body.contains(el)) {
        try {
          ;(el as HTMLInputElement).focus({ preventScroll: true } as FocusOptions)
        } catch {
          ;(el as HTMLInputElement).focus()
        }
      }
    }, 120)
    return () => window.clearTimeout(t)
  }, [open])

  const categories = React.useMemo<Array<{ key: string; label: string; count: number }>>(() => {
    const acc = new Map<string, { key: string; label: string; count: number }>()
    if (rawCategories.length > 0) {
      for (const rc of rawCategories) {
        const itemsInCat = items.filter(it => {
          const catKey =
            (typeof (it as any).backendCategory === "string" && (it as any).backendCategory) || it.category
          return catKey === rc.key || (typeof rc.key === "string" && typeof catKey === "string" && rc.key.toLowerCase() === catKey.toLowerCase())
        })
        acc.set(rc.key, { key: rc.key, label: rc.label, count: itemsInCat.length })
      }
    } else {
      for (const it of items) {
        const rawKey = ((it as any).backendCategory as string | null) ?? it.category ?? "__none__"
        const label = rawKey
        const hit = acc.get(rawKey)
        if (hit) hit.count += 1
        else acc.set(rawKey, { key: rawKey, label, count: 1 })
      }
    }
    return Array.from(acc.values()).sort((a, b) => b.count - a.count)
  }, [items, rawCategories])

  const hasRealCategories = categories.length > 0 && !(categories.length === 1 && categories[0].key === "__none__")

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    let list = items
    if (activeCategory !== "all") {
      list = list.filter(it => {
        const catKey =
          ((it as any).backendCategory as string | null | undefined) ?? it.category
        if (!catKey) return false
        if (typeof activeCategory === "string" && typeof catKey === "string") {
          return activeCategory.toLowerCase() === catKey.toLowerCase() ||
            it.category === (activeCategory as ProductCategory) ||
            catKey === activeCategory
        }
        return false
      })
    }
    if (q) {
      list = list.filter(a => {
        const name = a.name.toLowerCase()
        const catLabel = String(((a as any).backendCategory) || a.category || "").toLowerCase()
        const priceStr = formatQAR(a.price).toLowerCase()
        return (
          name.includes(q) ||
          catLabel.includes(q) ||
          priceStr.includes(q) ||
          String(a.price).includes(q)
        )
      })
    }
    return list
  }, [items, search, activeCategory])

  const productName = line ? safeText(line.product.name, "Product") : "Product"

  function handleToggle(e: React.MouseEvent, addon: DemoProduct) {
    e.preventDefault()
    e.stopPropagation()
    if (!line) return
    if (selectedProductIds.has(addon.id)) {
      onRemove?.(line.id, addon.id)
    } else {
      onAdd(line.id, toCartLineAddon(addon, 1))
    }
  }

  function handleRetryInitial() {
    let cancelled = false
    setError(null)
    setLoading(true)
    ;(async () => {
      try {
        const result = await fetchAddonPage({ page: 1, pageSize: PAGE_SIZE })
        if (cancelled) return
        const filtered = backendProductId
          ? result.items.filter(p => extractBackendProductId(p.id) !== backendProductId)
          : result.items
        setItems(filtered)
        setRawCategories(result.rawCategories)
        setCount(filtered.length)
        setHasNext(result.hasNext)
        setNextPage(result.nextPage)
        setLoadedPage(1)
      } catch (err) {
        if (cancelled) return
        const msg = err instanceof Error && err.message ? err.message : String(err || "Unable to load products")
        setError(msg)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
  }

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose() }}>
      <DialogContent
        className="sm:max-w-lg !z-[85]"
        showCloseButton={false}
      >
        <DialogHeader>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Package2 className="h-[18px] w-[18px]" />
              </div>
              <div>
                <DialogTitle className="text-sm">Add products as add-ons</DialogTitle>
                <DialogDescription className="text-xs mt-0.5">
                  {productName}
                </DialogDescription>
              </div>
            </div>
            <DialogClose asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Close">
                <XIcon className="h-4 w-4" />
              </Button>
            </DialogClose>
          </div>
        </DialogHeader>

        <Command
          className="rounded-xl border border-border/70 bg-background shadow-none"
          shouldFilter={false}
          loop
        >
          <CommandInput
            ref={cmdInputRef as any}
            value={search}
            onValueChange={setSearch}
            placeholder="Search products..."
            data-addon-search="true"
            className="h-9"
          />

          {hasRealCategories && (
            <div className="px-2 pb-1 pt-0.5">
              <div className="flex flex-wrap gap-1.5">
                <Badge
                  variant={activeCategory === "all" ? "default" : "secondary"}
                  className={cn(
                    "font-normal cursor-pointer select-none",
                    activeCategory !== "all" && "hover:bg-secondary/80"
                  )}
                  onClick={() => setActiveCategory("all")}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === "Enter") setActiveCategory("all") }}
                >
                  All · {items.length}
                </Badge>
                {categories.map((c) => {
                  const active = activeCategory === c.key
                  return (
                    <Badge
                      key={c.key}
                      variant={active ? "default" : "outline"}
                      className={cn(
                        "font-normal cursor-pointer select-none",
                        !active && "hover:bg-secondary/60"
                      )}
                      onClick={() => setActiveCategory(c.key)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => { if (e.key === "Enter") setActiveCategory(c.key) }}
                    >
                      {c.label} · {c.count}
                    </Badge>
                  )
                })}
              </div>
            </div>
          )}

          <Separator className="my-1" />

          <ScrollArea className="max-h-[52vh]">
            <CommandList
              data-addon-list="true"
              className="max-h-[52vh] px-1 py-1"
            >
              <CommandEmpty>No products found.</CommandEmpty>

              {loading && (
                <CommandGroup>
                  <div className="flex flex-col gap-2 p-1">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="flex items-center gap-3 rounded-lg p-2">
                        <Skeleton className="h-10 w-10 shrink-0 rounded-lg" />
                        <div className="flex flex-1 flex-col gap-1.5">
                          <Skeleton className="h-3.5 w-2/3" />
                          <Skeleton className="h-3 w-1/4" />
                        </div>
                        <Skeleton className="h-7 w-16 rounded-md" />
                      </div>
                    ))}
                  </div>
                </CommandGroup>
              )}

              {!loading && error && (
                <CommandGroup>
                  <div className="flex flex-col items-center justify-center gap-2 p-4 text-center">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                      <AlertCircle className="h-[18px] w-[18px]" />
                    </div>
                    <div className="text-sm font-medium text-foreground">
                      Unable to load products
                    </div>
                    <div className="text-xs text-muted-foreground max-w-xs">
                      {error}
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleRetryInitial}
                      className="mt-1"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Retry
                    </Button>
                  </div>
                </CommandGroup>
              )}

              {!loading && !error && filtered.length === 0 && items.length > 0 && (
                <CommandGroup>
                  <div className="flex flex-col items-center justify-center gap-1 p-4 text-center">
                    <div className="text-sm text-muted-foreground">
                      No products match your filter.
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Try a different keyword or category.
                    </div>
                  </div>
                </CommandGroup>
              )}

              {!loading && !error && filtered.length > 0 && (
                <CommandGroup
                  heading={
                    hasRealCategories
                      ? `Products (${filtered.length}${count != null && filtered.length !== count ? ` / ${count}` : ""})`
                      : `Available products`
                  }
                >
                  <ul className="flex flex-col gap-1 py-1">
                    {filtered.map((a) => {
                      const added = selectedProductIds.has(a.id)
                      return (
                        <li key={a.id} data-addon-modal-card="true">
                          <CommandItem
                            value={`${a.name} ${((a as any).backendCategory) || a.category || ""} ${a.price}`.trim()}
                            className="rounded-lg p-0 my-0.5 group data-[selected=true]:bg-transparent"
                            onSelect={() => {
                              if (!line) return
                              if (added) onRemove?.(line.id, a.id)
                              else onAdd(line.id, toCartLineAddon(a, 1))
                            }}
                          >
                            <div className={cn(
                              "flex w-full items-center gap-3 rounded-lg border p-2 transition-colors",
                              added
                                ? "border-emerald-400/40 bg-emerald-50/60 dark:bg-emerald-950/20"
                                : "border-transparent hover:bg-muted/50"
                            )}>
                              <div className="relative shrink-0">
                                {a.imagePrompt ? (
                                  <img
                                    src={a.imagePrompt}
                                    alt=""
                                    loading="lazy"
                                    className="h-10 w-10 rounded-lg border border-border/50 object-cover bg-muted"
                                    onError={(e) => {
                                      const t = e.currentTarget
                                      t.style.display = "none"
                                      const sib = t.nextElementSibling as HTMLElement | null
                                      if (sib) sib.style.display = "flex"
                                    }}
                                  />
                                ) : null}
                                {!a.imagePrompt ? (
                                  <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border/50 bg-muted text-muted-foreground">
                                    <Package2 className="h-4 w-4" />
                                  </div>
                                ) : (
                                  <div className="hidden h-10 w-10 items-center justify-center rounded-lg border border-border/50 bg-muted text-muted-foreground">
                                    <Package2 className="h-4 w-4" />
                                  </div>
                                )}
                              </div>

                              <div className="flex flex-1 flex-col overflow-hidden">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex-1 min-w-0">
                                    <div className="truncate text-sm font-medium text-foreground">
                                      {a.name}
                                    </div>
                                    {((a as any).backendCategory || a.category) ? (
                                      <div className="mt-0.5 flex items-center gap-1">
                                        <Badge
                                          variant="outline"
                                          className="h-4 px-1 text-[10px] font-normal"
                                          data-addon-category="true"
                                        >
                                          {((a as any).backendCategory as string) || a.category}
                                        </Badge>
                                      </div>
                                    ) : null}
                                  </div>
                                  <div className="shrink-0 text-right">
                                    <div className="text-sm font-semibold tabular-nums text-foreground">
                                      {formatQAR(a.price)}
                                    </div>
                                  </div>
                                </div>
                              </div>

                              <div className="shrink-0">
                                {added ? (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={(e) => handleToggle(e, a)}
                                    className={cn(
                                      "h-7 border-destructive/30 bg-destructive/5 text-destructive hover:bg-destructive/10 hover:text-destructive",
                                      "gap-1 px-2"
                                    )}
                                  >
                                    <XIcon className="h-3.5 w-3.5" />
                                    Remove
                                  </Button>
                                ) : (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={(e) => handleToggle(e, a)}
                                    className={cn(
                                      "h-7 border-emerald-500/30 bg-emerald-50/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100/60 dark:hover:bg-emerald-900/30",
                                      "gap-1 px-2"
                                    )}
                                  >
                                    <PlusIcon className="h-3.5 w-3.5" />
                                    Add
                                  </Button>
                                )}
                              </div>

                              {added ? (
                                <div className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 opacity-0 group-data-[checked=true]/command-item:opacity-100" aria-hidden>
                                  <CheckIcon className="h-4 w-4 text-emerald-600" />
                                </div>
                              ) : null}
                            </div>
                          </CommandItem>
                        </li>
                      )
                    })}
                  </ul>
                </CommandGroup>
              )}

              {!loading && !error && items.length > 0 && (
                <div className="px-2 pb-2 pt-1">
                  {count != null ? (
                    <div className="flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] text-muted-foreground">
                      {items.length} product{items.length === 1 ? "" : "s"} available
                    </div>
                  ) : (
                    <div className="flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] text-muted-foreground">
                      {items.length} product{items.length === 1 ? "" : "s"} available
                    </div>
                  )}
                </div>
              )}
            </CommandList>
          </ScrollArea>
        </Command>

        <DialogFooter className="sm:justify-between items-center gap-2">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Badge
              variant={selectedCount > 0 ? "default" : "outline"}
              className={cn(
                "h-5 min-w-5 px-1.5 font-semibold tabular-nums",
                selectedCount === 0 && "bg-transparent text-muted-foreground"
              )}
            >
              {selectedCount}
            </Badge>
            <span>
              {selectedCount === 0
                ? "No add-on selected"
                : selectedCount === 1
                  ? "1 add-on selected"
                  : `${selectedCount} add-ons selected`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <DialogClose asChild>
              <Button type="button" size="sm" variant="default" className="h-8">
                Done
              </Button>
            </DialogClose>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export interface AddonSelectorProps {
  line: CartLine
  onRequestOpen: (line: CartLine) => void
  className?: string
}

export function AddonSelector({
  line,
  onRequestOpen,
  className,
}: AddonSelectorProps) {
  const count = line.addons?.length ?? 0
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className={cn("h-7 gap-1.5 px-2.5", className)}
      onClick={() => onRequestOpen(line)}
      data-addon-selector-trigger="true"
      data-line-id={line.id}
    >
      <Package2 className="h-3.5 w-3.5" />
      <span className="text-xs font-medium">Add-on</span>
      {count > 0 && (
        <Badge
          variant="default"
          className="ml-0.5 h-4.5 min-w-[18px] px-1 text-[10px] leading-none"
        >
          {count}
        </Badge>
      )}
    </Button>
  )
}

void USE_BACKEND_API

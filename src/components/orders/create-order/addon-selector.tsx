import * as React from "react"
import { createPortal } from "react-dom"
import { Plus, X, Search, Loader2, AlertCircle, RefreshCw, Check } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import type { DemoProduct, ProductCategory } from "@/data/demo-products"
import { DEMO_PRODUCTS, formatQAR, imageForProduct } from "@/data/demo-products"
import type { CartLine, CartLineAddon } from "@/lib/order-wizard"
import { addonFromProduct } from "@/lib/order-wizard"
import {
  fetchProductAddonsRich,
  textFromLocalized,
  type RichAddon,
} from "@/services/api/products"
import { USE_BACKEND_API } from "@/services/api/client"

const PAGE_SIZE = 20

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
  onRemove?: (lineId: string, addonProductId: string) => void
}

interface AddonCategoryChip {
  key: string
  label: string
  count: number
}

const ALL_CATEGORY_KEY = "__all__"

const demoListFor = (preferred: ProductCategory[]): RichAddon[] => {
  if (preferred.length === 0) return []
  const list: DemoProduct[] = DEMO_PRODUCTS.filter((p) => preferred.includes(p.category))
  return list.map<RichAddon>((p, i) => ({
    id: `addon-demo-${i}-${p.id}`,
    backendId: String(p.id),
    name: p.name,
    price: p.price,
    imagePrompt: p.imagePrompt,
    category: p.category,
    backendCategory: p.backendCategory ?? (p.category === "plant" ? "plant" : p.category === "plant_with_pot" ? "plant_with_pot" : "pot"),
    backendCategoryLabel: p.backendCategory ?? (p.category === "plant" ? "Plants" : p.category === "plant_with_pot" ? "Plant with Pot" : "Pots"),
  }))
}

export function AddonModal({
  line,
  open,
  onClose,
  onAdd,
  onRemove,
}: AddonModalProps) {
  const [query, setQuery] = React.useState("")
  const [allAddons, setAllAddons] = React.useState<RichAddon[]>([])
  const [totalCount, setTotalCount] = React.useState<number | null>(null)
  const [loadedPages, setLoadedPages] = React.useState<number>(0)
  const [loadingInitial, setLoadingInitial] = React.useState<boolean>(false)
  const [loadingMore, setLoadingMore] = React.useState<boolean>(false)
  const [hasNext, setHasNext] = React.useState<boolean>(false)
  const [remoteError, setRemoteError] = React.useState<string | null>(null)
  const [moreError, setMoreError] = React.useState<string | null>(null)
  const [activeCategoryKey, setActiveCategoryKey] = React.useState<string>(ALL_CATEGORY_KEY)

  const inputRef = React.useRef<HTMLInputElement | null>(null)
  const overlayRef = React.useRef<HTMLDivElement | null>(null)
  const wrapperRef = React.useRef<HTMLDivElement | null>(null)
  const cardRef = React.useRef<HTMLDivElement | null>(null)
  const chipRowRef = React.useRef<HTMLDivElement | null>(null)
  const activeCategoryRef = React.useRef<string>(ALL_CATEGORY_KEY)
  activeCategoryRef.current = activeCategoryKey

  const productBackendId = React.useMemo(() => {
    if (!line) return null
    const m = /^p-api-(\d+)$/.exec(line.productId)
    return m ? m[1] : String(line.productId)
  }, [line])

  const loadInitial = React.useCallback(
    function doLoadInitial() {
      if (!line || !productBackendId) return
      const lineId = line.id
      const productId = productBackendId
      console.info("[AddonModal] open", { lineId, productId })
      if (!USE_BACKEND_API) {
        setAllAddons([])
        setLoadingInitial(false)
        setLoadingMore(false)
        setRemoteError(null)
        setHasNext(false)
        setLoadedPages(1)
        return
      }
      let cancelled = false
      setLoadingInitial(true)
      setLoadingMore(false)
      setRemoteError(null)
      setMoreError(null)
      setAllAddons([])
      setLoadedPages(0)
      setTotalCount(null)
      setHasNext(false)
      fetchProductAddonsRich(productBackendId, { page: 1, page_size: PAGE_SIZE })
        .then((res) => {
          if (cancelled) return
          console.info("[AddonModal] success page 1", {
            count: res.addons.length,
            totalCount: res.count,
            hasNext: res.hasNext,
          })
          setAllAddons(res.addons)
          setTotalCount(res.count)
          setLoadedPages(1)
          setHasNext(res.hasNext)
        })
        .catch((e) => {
          if (cancelled) return
          console.error("[AddonModal] initial failed", e)
          const err = e instanceof Error ? e.message : String(e) || "Unable to load add-ons"
          setRemoteError(err)
          setAllAddons([])
          setLoadedPages(0)
          setHasNext(false)
        })
        .finally(() => {
          if (cancelled) return
          setLoadingInitial(false)
        })
      return () => {
        cancelled = true
      }
    },
    [line, productBackendId]
  )

  const loadMore = React.useCallback(
    function doLoadMore() {
      if (!line || !productBackendId) return
      if (loadingMore || loadingInitial || !hasNext) return
      const nextPage = loadedPages + 1
      setLoadingMore(true)
      setMoreError(null)
      fetchProductAddonsRich(productBackendId, { page: nextPage, page_size: PAGE_SIZE })
        .then((res) => {
          setAllAddons((prev) => {
            const seen = new Set(prev.map((a) => a.id))
            const uniq = res.addons.filter((a) => !seen.has(a.id))
            return prev.concat(uniq)
          })
          setLoadedPages(nextPage)
          setHasNext(res.hasNext)
          if (res.count != null) setTotalCount(res.count)
        })
        .catch((e) => {
          console.error("[AddonModal] loadMore failed page=" + nextPage, e)
          const err = e instanceof Error ? e.message : String(e) || "Unable to load more"
          setMoreError(err)
        })
        .finally(() => {
          setLoadingMore(false)
        })
    },
    [line, productBackendId, loadingMore, loadingInitial, hasNext, loadedPages]
  )

  React.useEffect(() => {
    if (!open || !line || !productBackendId) return
    setQuery("")
    setActiveCategoryKey(ALL_CATEGORY_KEY)
    const cleanup = loadInitial()
    return () => {
      if (typeof cleanup === "function") cleanup()
    }
  }, [open, line, productBackendId, loadInitial])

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

  React.useEffect(() => {
    if (!open) return
    const t = window.setTimeout(() => {
      if (inputRef.current && document.body.contains(inputRef.current)) {
        try {
          inputRef.current.focus({ preventScroll: true })
        } catch {
          inputRef.current.focus()
        }
        console.info("[AddonModal] search focus", document.activeElement)
      }
    }, 100)
    return () => window.clearTimeout(t)
  }, [open])

  const preferred = line ? suggestionsFor(line.product.category) : []
  const demoList: RichAddon[] = React.useMemo(() => demoListFor(preferred), [preferred])
  const rawList: RichAddon[] = USE_BACKEND_API ? allAddons : demoList

  const categories: AddonCategoryChip[] = React.useMemo(() => {
    const acc = new Map<string, AddonCategoryChip>()
    for (const a of rawList) {
      const key = a.backendCategory ?? String(a.category)
      const label = a.backendCategoryLabel || key
      const hit = acc.get(key)
      if (hit) hit.count += 1
      else acc.set(key, { key, label, count: 1 })
    }
    const arr = Array.from(acc.values()).sort((a, b) => b.count - a.count)
    return [{ key: ALL_CATEGORY_KEY, label: "All", count: rawList.length }, ...arr]
  }, [rawList])

  const filteredList: RichAddon[] = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    const catKey = activeCategoryRef.current
    return rawList.filter((a) => {
      if (catKey !== ALL_CATEGORY_KEY) {
        const aKey = a.backendCategory ?? String(a.category)
        if (aKey !== catKey) return false
      }
      if (q) {
        const name = safeText(a.name, "").toLowerCase()
        const label = safeText(a.backendCategoryLabel ?? "", "").toLowerCase()
        if (!name.includes(q) && !label.includes(q)) return false
      }
      return true
    })
  }, [rawList, query])

  const getAddedQuantity = (id: string): number => {
    if (!line) return 0
    const a = line.addons.find(
      (x) => x.productId === id || x.productId === `addon-api-${id.replace(/^addon-api-/, "")}`
    )
    return a ? Math.max(1, a.quantity || 1) : 0
  }

  const selectedCount = React.useMemo(() => {
    if (!line) return 0
    return line.addons.reduce((s, a) => s + Math.max(1, a.quantity || 1), 0)
  }, [line])

  const handleAdd = React.useCallback(
    (a: RichAddon) => {
      if (!line) return
      const existing = line.addons.find((x) => x.productId === a.id)
      if (existing) return
      const asDemo: DemoProduct = {
        id: a.id,
        name: a.name,
        category: a.category,
        price: a.price,
        imagePrompt: a.imagePrompt,
        backendCategory: a.backendCategory ?? undefined,
      }
      onAdd(line.id, addonFromProduct(asDemo, 1))
    },
    [line, onAdd]
  )

  const handleRemove = React.useCallback(
    (a: RichAddon) => {
      if (!line || !onRemove) return
      onRemove(line.id, a.id)
    },
    [line, onRemove]
  )

  const productName = line ? safeText(line.product.name, "Product") : ""

  React.useEffect(() => {
    if (!open) return
    let raf = 0
    let raf2 = 0
    const logRect = () => {
      const card =
        cardRef.current ||
        (document.querySelector('[data-addon-modal-card="true"]') as HTMLElement | null)
      const overlay =
        overlayRef.current ||
        (document.querySelector('[data-addon-overlay="true"]') as HTMLElement | null)
      const cardRect = card?.getBoundingClientRect?.()
      const overlayRect = overlay?.getBoundingClientRect?.()
      const cardZ = card ? getComputedStyle(card).zIndex : "n/a"
      const overlayZ = overlay ? getComputedStyle(overlay).zIndex : "n/a"
      console.info("[AddonModal] mounted visible", {
        rect: cardRect
          ? {
              x: cardRect.x,
              y: cardRect.y,
              width: cardRect.width,
              height: cardRect.height,
              top: cardRect.top,
              left: cardRect.left,
            }
          : null,
        zIndex: cardZ,
        overlayZ,
        overlayRect: overlayRect
          ? {
              width: overlayRect.width,
              height: overlayRect.height,
            }
          : null,
      })
      const selectorCard = document.querySelector(
        '[data-addon-modal-card="true"]'
      ) as HTMLElement | null
      console.info("[AddonModal] card rect", selectorCard?.getBoundingClientRect?.())

      const input = document.querySelector(
        '[data-addon-search="true"]'
      ) as HTMLInputElement | null
      const list = document.querySelector(
        '[data-addon-list="true"]'
      ) as HTMLElement | null
      console.info("[AddonModal] search input", {
        exists: !!input,
        disabled: input?.disabled,
        readOnly: input?.readOnly,
        pointerEvents: input ? getComputedStyle(input).pointerEvents : "n/a",
        rect: input?.getBoundingClientRect?.(),
        activeElement: document.activeElement ? (document.activeElement as HTMLElement).tagName : "n/a",
        matchesInput: document.activeElement === input,
      })
      console.info("[AddonModal] list scroll", {
        exists: !!list,
        scrollHeight: list?.scrollHeight,
        clientHeight: list?.clientHeight,
        overflowY: list ? getComputedStyle(list).overflowY : "n/a",
        pointerEvents: list ? getComputedStyle(list).pointerEvents : "n/a",
      })
      console.info("[AddonModal] categories", categories)
      console.info("[AddonModal] pagination", {
        page: loadedPages,
        count: totalCount,
        loaded: allAddons.length,
        hasNext,
        pageSize: PAGE_SIZE,
      })
    }
    raf = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(logRect)
    })
    return () => {
      if (raf) window.cancelAnimationFrame(raf)
      if (raf2) window.cancelAnimationFrame(raf2)
    }
  }, [open, categories, loadedPages, totalCount, allAddons.length, hasNext])

  if (!open || !line) return null

  return createPortal(
    <div
      aria-modal="true"
      role="dialog"
      aria-label="Add add-ons"
      style={{
        position: "fixed",
        inset: 0,
        display: "block",
        zIndex: 2147483645,
      }}
    >
      <div
        ref={overlayRef}
        data-addon-overlay="true"
        onClick={(e) => {
          if (e.target === overlayRef.current) onClose()
        }}
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 2147483646,
          background: "rgba(0,0,0,0.45)",
          backdropFilter: "blur(3px)",
          WebkitBackdropFilter: "blur(3px)",
          pointerEvents: "auto",
        }}
      />
      <div
        ref={wrapperRef}
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 2147483647,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
          pointerEvents: "none",
          boxSizing: "border-box",
        }}
      >
        <div
          ref={cardRef}
          data-addon-modal="true"
          data-addon-modal-card="true"
          style={{
            width: "min(640px, calc(100vw - 32px))",
            maxWidth: "min(640px, calc(100vw - 32px))",
            maxHeight: "86vh",
            background: "#ffffff",
            color: "#0b1220",
            borderRadius: "18px",
            boxShadow: "0 24px 80px rgba(0,0,0,0.35)",
            overflow: "hidden",
            pointerEvents: "auto",
            position: "relative",
            display: "flex",
            flexDirection: "column",
            boxSizing: "border-box",
          }}
          className="animate-in fade-in-0 zoom-in-95 duration-150"
          onClick={(e) => {
            e.stopPropagation()
          }}
          onMouseDown={(e) => {
            e.stopPropagation()
          }}
          onPointerDown={(e) => {
            e.stopPropagation()
          }}
        >
          <div
            style={{
              flexShrink: 0,
              display: "flex",
              alignItems: "flex-start",
              justifyContent: "space-between",
              gap: 12,
              padding: "18px 22px 14px 22px",
              borderBottom: "1px solid rgb(230 232 240 / 1)",
              background: "#ffffff",
              pointerEvents: "auto",
            }}
          >
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 4,
                minWidth: 0,
                paddingRight: 36,
              }}
            >
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: "#0b1220",
                  lineHeight: 1.2,
                }}
              >
                ADD ADD-ONS
              </div>
              <div
                style={{
                  fontSize: 13,
                  color: "#5b6472",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
                title={productName}
              >
                {productName}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              style={{
                position: "absolute",
                top: 12,
                right: 12,
                width: 32,
                height: 32,
                border: "none",
                background: "transparent",
                borderRadius: 8,
                color: "#5b6472",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                pointerEvents: "auto",
              }}
              onMouseEnter={(e) =>
                ((e.currentTarget as HTMLElement).style.background =
                  "rgb(243 244 246 / 1)")
              }
              onMouseLeave={(e) =>
                ((e.currentTarget as HTMLElement).style.background = "transparent")
              }
            >
              <X style={{ width: 16, height: 16 }} />
            </button>
          </div>

          <div
            style={{
              flexShrink: 0,
              padding: "12px 22px 12px",
              borderBottom: "1px solid rgb(230 232 240 / 1)",
              background: "#fbfbfc",
              pointerEvents: "auto",
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div
              style={{
                position: "relative",
                width: "100%",
                pointerEvents: "auto",
              }}
            >
              <Search
                style={{
                  position: "absolute",
                  left: 10,
                  top: "50%",
                  transform: "translateY(-50%)",
                  width: 15,
                  height: 15,
                  color: "#7a8494",
                  pointerEvents: "none",
                }}
              />
              <input
                ref={inputRef}
                data-addon-search="true"
                type="search"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search add-ons…"
                disabled={false}
                readOnly={false}
                style={{
                  width: "100%",
                  height: 38,
                  padding: "0 12px 0 34px",
                  fontSize: 13,
                  color: "#0b1220",
                  background: "#ffffff",
                  border: "1px solid rgb(222 225 235 / 1)",
                  borderRadius: 10,
                  outline: "none",
                  boxSizing: "border-box",
                  pointerEvents: "auto",
                }}
                onClick={(e) => {
                  e.stopPropagation()
                  e.currentTarget.focus()
                }}
                onMouseDown={(e) => {
                  e.stopPropagation()
                }}
                onPointerDown={(e) => {
                  e.stopPropagation()
                }}
                onFocus={(e) => {
                  e.stopPropagation()
                }}
              />
            </div>

            {categories.length > 1 ? (
              <div
                ref={chipRowRef}
                style={{
                  width: "100%",
                  overflowX: "auto",
                  overflowY: "hidden",
                  paddingBottom: 2,
                  marginBottom: -2,
                  pointerEvents: "auto",
                  scrollbarWidth: "thin" as any,
                  WebkitOverflowScrolling: "touch",
                }}
              >
                <div
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    minWidth: "100%",
                    paddingTop: 2,
                  }}
                >
                  {categories.map((c) => {
                    const active = activeCategoryKey === c.key
                    return (
                      <button
                        key={c.key}
                        type="button"
                        data-addon-category="true"
                        data-active={active ? "true" : "false"}
                        onClick={(e) => {
                          e.stopPropagation()
                          setActiveCategoryKey(c.key)
                        }}
                        onMouseDown={(e) => e.stopPropagation()}
                        onPointerDown={(e) => e.stopPropagation()}
                        style={{
                          flex: "none",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          height: 28,
                          padding: "0 12px",
                          fontSize: 11.5,
                          fontWeight: active ? 600 : 500,
                          borderRadius: 9999,
                          border: active
                            ? "1px solid rgb(22 163 74 / 0.45)"
                            : "1px solid rgb(226 229 238 / 1)",
                          background: active
                            ? "rgb(22 163 74 / 0.08)"
                            : "#ffffff",
                          color: active ? "rgb(21 128 61 / 1)" : "#475569",
                          cursor: "pointer",
                          pointerEvents: "auto",
                          whiteSpace: "nowrap",
                          transition: "background 120ms ease, color 120ms ease, border-color 120ms ease",
                        }}
                      >
                        <span>{c.label}</span>
                        <span
                          style={{
                            display: "inline-flex",
                            minWidth: 18,
                            height: 18,
                            padding: "0 5px",
                            alignItems: "center",
                            justifyContent: "center",
                            borderRadius: 9999,
                            fontSize: 10,
                            fontWeight: 600,
                            background: active
                              ? "rgb(22 163 74 / 0.18)"
                              : "rgb(148 163 184 / 0.16)",
                            color: active ? "rgb(21 128 61 / 1)" : "#64748b",
                          }}
                        >
                          {c.count}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : null}
          </div>

          <div
            data-addon-list="true"
            style={{
              flex: "1 1 auto",
              minHeight: 0,
              overflowY: "auto",
              overflowX: "hidden",
              padding: 14,
              pointerEvents: "auto",
              WebkitOverflowScrolling: "touch",
              background: "#ffffff",
            }}
          >
            {remoteError ? (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 12,
                  padding: "32px 12px",
                  textAlign: "center",
                }}
              >
                <div
                  style={{
                    display: "inline-flex",
                    width: 44,
                    height: 44,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: "9999px",
                    background: "rgb(239 68 68 / 0.10)",
                    color: "rgb(220 38 38 / 1)",
                  }}
                >
                  <AlertCircle style={{ width: 20, height: 20 }} />
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: "#0b1220" }}>
                    Unable to load add-ons
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: "#5b6472",
                      maxWidth: 400,
                    }}
                  >
                    {remoteError}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => loadInitial()}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    height: 32,
                    padding: "0 12px",
                    fontSize: 12,
                    fontWeight: 500,
                    color: "#0b1220",
                    background: "#ffffff",
                    border: "1px solid rgb(222 225 235 / 1)",
                    borderRadius: 8,
                    cursor: "pointer",
                    pointerEvents: "auto",
                  }}
                >
                  <RefreshCw style={{ width: 14, height: 14 }} />
                  Retry
                </button>
              </div>
            ) : USE_BACKEND_API && loadingInitial ? (
              <div style={{ padding: 4 }}>
                <Skeleton className="mb-2 h-14 w-full rounded-lg" />
                <Skeleton className="mb-2 h-14 w-full rounded-lg" />
                <Skeleton className="mb-2 h-14 w-full rounded-lg" />
                <Skeleton className="mb-2 h-14 w-full rounded-lg" />
                <Skeleton className="h-14 w-full rounded-lg" />
              </div>
            ) : filteredList.length === 0 ? (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  padding: "32px 12px",
                  textAlign: "center",
                }}
              >
                <div
                  style={{
                    display: "inline-flex",
                    width: 36,
                    height: 36,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: "9999px",
                    background: "rgb(243 244 246 / 1)",
                    color: "#7a8494",
                  }}
                >
                  <Loader2 style={{ width: 16, height: 16 }} />
                </div>
                <div style={{ fontSize: 14, fontWeight: 600, color: "#0b1220" }}>
                  No matching add-ons.
                </div>
                <div
                  style={{
                    fontSize: 12,
                    color: "#5b6472",
                    maxWidth: 400,
                  }}
                >
                  {USE_BACKEND_API
                    ? query || activeCategoryKey !== ALL_CATEGORY_KEY
                      ? "Try a different search or category filter."
                      : "This product has no compatible add-ons yet."
                    : "No matching add-ons in demo catalogue."}
                </div>
              </div>
            ) : (
              <React.Fragment>
                <ul
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    padding: 2,
                  }}
                >
                  {filteredList.map((a) => {
                    const addedQty = getAddedQuantity(a.id)
                    const isAdded = addedQty > 0
                    return (
                      <li
                        key={a.id}
                        data-addon-item={a.backendId}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 12,
                          padding: 12,
                          borderRadius: 10,
                          border: isAdded
                            ? "1px solid rgb(22 163 74 / 0.35)"
                            : "1px solid rgb(226 229 238 / 1)",
                          background: isAdded
                            ? "rgb(22 163 74 / 0.05)"
                            : "#ffffff",
                          transition:
                            "background 120ms ease, border-color 120ms ease",
                        }}
                      >
                        <div
                          style={{
                            width: 44,
                            height: 44,
                            flexShrink: 0,
                            overflow: "hidden",
                            borderRadius: 8,
                            border: "1px solid rgb(226 229 238 / 1)",
                            background: "#f4f5f7",
                          }}
                        >
                          <img
                            src={imageForProduct(a as unknown as DemoProduct)}
                            alt={safeText(a.name, "Add-on")}
                            style={{
                              width: "100%",
                              height: "100%",
                              objectFit: "cover",
                              display: "block",
                            }}
                            onError={(e) =>
                              ((e.currentTarget as HTMLImageElement).style.display =
                                "none")
                            }
                          />
                        </div>
                        <div
                          style={{
                            display: "flex",
                            minWidth: 0,
                            flex: "1 1 auto",
                            flexDirection: "column",
                            gap: 3,
                          }}
                        >
                          <div
                            style={{
                              fontSize: 13,
                              fontWeight: 500,
                              color: "#0b1220",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {safeText(a.name, "Unnamed add-on")}
                          </div>
                          <div
                            style={{
                              display: "flex",
                              flexWrap: "wrap",
                              alignItems: "center",
                              gap: 8,
                              fontSize: 11,
                              color: "#5b6472",
                            }}
                          >
                            <span style={{ fontWeight: 600, color: "#0f172a" }}>
                              {formatQAR(a.price)}
                            </span>
                            {a.backendCategoryLabel ? (
                              <span
                                style={{
                                  display: "inline-flex",
                                  padding: "1px 7px",
                                  borderRadius: 9999,
                                  background: "rgb(148 163 184 / 0.12)",
                                  color: "#475569",
                                  fontSize: 10,
                                }}
                              >
                                {a.backendCategoryLabel}
                              </span>
                            ) : null}
                            {isAdded ? (
                              <span
                                style={{
                                  color: "rgb(21 128 61 / 1)",
                                  fontWeight: 600,
                                }}
                              >
                                · Added × {addedQty}
                              </span>
                            ) : null}
                          </div>
                        </div>
                        {isAdded ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleRemove(a)
                            }}
                            onMouseDown={(e) => e.stopPropagation()}
                            onPointerDown={(e) => e.stopPropagation()}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              gap: 4,
                              flexShrink: 0,
                              height: 32,
                              padding: "0 10px",
                              fontSize: 12,
                              fontWeight: 600,
                              borderRadius: 8,
                              cursor: "pointer",
                              border: "1px solid rgb(220 38 38 / 0.35)",
                              background: "rgb(254 226 226 / 0.5)",
                              color: "rgb(185 28 28 / 1)",
                              pointerEvents: "auto",
                            }}
                          >
                            <X style={{ width: 13, height: 13 }} />
                            Remove
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleAdd(a)
                            }}
                            onMouseDown={(e) => e.stopPropagation()}
                            onPointerDown={(e) => e.stopPropagation()}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              gap: 4,
                              flexShrink: 0,
                              height: 32,
                              padding: "0 12px",
                              fontSize: 12,
                              fontWeight: 600,
                              borderRadius: 8,
                              cursor: "pointer",
                              border: "1px solid rgb(22 163 74 / 0.5)",
                              background: "rgb(22 163 74 / 0.08)",
                              color: "rgb(21 128 61 / 1)",
                              pointerEvents: "auto",
                            }}
                          >
                            <Plus style={{ width: 14, height: 14 }} />
                            Add
                          </button>
                        )}
                      </li>
                    )
                  })}
                </ul>

                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    padding: "18px 4px 8px",
                  }}
                >
                  {USE_BACKEND_API && loadingMore ? (
                    <div
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 8,
                        fontSize: 12,
                        color: "#5b6472",
                      }}
                    >
                      <Loader2
                        style={{ width: 14, height: 14, animation: "spin 0.9s linear infinite" }}
                        className="animate-spin"
                      />
                      Loading more…
                    </div>
                  ) : moreError ? (
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      <div
                        style={{
                          fontSize: 12,
                          color: "rgb(220 38 38 / 1)",
                        }}
                      >
                        Unable to load more
                      </div>
                      <button
                        type="button"
                        onClick={loadMore}
                        data-addon-load-more="true"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          height: 30,
                          padding: "0 10px",
                          fontSize: 11.5,
                          fontWeight: 500,
                          borderRadius: 8,
                          border: "1px solid rgb(222 225 235 / 1)",
                          background: "#ffffff",
                          color: "#0b1220",
                          cursor: "pointer",
                          pointerEvents: "auto",
                        }}
                      >
                        <RefreshCw style={{ width: 13, height: 13 }} />
                        Retry
                      </button>
                    </div>
                  ) : USE_BACKEND_API && hasNext ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        loadMore()
                      }}
                      onMouseDown={(e) => e.stopPropagation()}
                      onPointerDown={(e) => e.stopPropagation()}
                      data-addon-load-more="true"
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        height: 34,
                        padding: "0 14px",
                        fontSize: 12,
                        fontWeight: 500,
                        borderRadius: 9999,
                        border: "1px solid rgb(222 225 235 / 1)",
                        background: "#ffffff",
                        color: "#0b1220",
                        cursor: "pointer",
                        pointerEvents: "auto",
                      }}
                    >
                      <Plus style={{ width: 14, height: 14 }} />
                      Load more
                    </button>
                  ) : USE_BACKEND_API &&
                    allAddons.length > 0 &&
                    !loadingInitial &&
                    !remoteError ? (
                    <div
                      style={{
                        fontSize: 11,
                        color: "#94a3b8",
                      }}
                    >
                      End of list
                      {totalCount != null ? (
                        <span> · {allAddons.length}/{totalCount}</span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </React.Fragment>
            )}
          </div>

          <div
            style={{
              flexShrink: 0,
              padding: "12px 22px 16px",
              borderTop: "1px solid rgb(230 232 240 / 1)",
              background: "#ffffff",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              pointerEvents: "auto",
            }}
          >
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 12,
                color: "#475569",
                minHeight: 28,
              }}
            >
              <span
                style={{
                  display: "inline-flex",
                  minWidth: 22,
                  height: 22,
                  padding: "0 7px",
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 9999,
                  fontSize: 10.5,
                  fontWeight: 700,
                  background:
                    selectedCount > 0
                      ? "rgb(22 163 74 / 1)"
                      : "rgb(226 229 238 / 1)",
                  color: selectedCount > 0 ? "#ffffff" : "#64748b",
                }}
              >
                {selectedCount}
              </span>
              <span>
                add-on{selectedCount === 1 ? "" : "s"} selected
              </span>
            </div>
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              <button
                type="button"
                onClick={onClose}
                onMouseDown={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  height: 36,
                  padding: "0 18px",
                  fontSize: 13,
                  fontWeight: 600,
                  color: "#ffffff",
                  background: "#0b1220",
                  border: "1px solid #0b1220",
                  borderRadius: 10,
                  cursor: "pointer",
                  pointerEvents: "auto",
                }}
              >
                Done
              </button>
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

void Input
void cn
void Check

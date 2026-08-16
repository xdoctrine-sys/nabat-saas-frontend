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
  const wrapperRef = React.useRef<HTMLDivElement | null>(null)
  const cardRef = React.useRef<HTMLDivElement | null>(null)

  React.useEffect(() => {
    if (!open) return
    let raf = 0
    let raf2 = 0
    const logRect = () => {
      const card =
        cardRef.current ||
        (document.querySelector('[data-addon-modal="true"]') as HTMLElement | null)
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
      const selectorCard = document.querySelector('[data-addon-modal="true"]') as HTMLElement | null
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
      })
      console.info("[AddonModal] list scroll", {
        exists: !!list,
        scrollHeight: list?.scrollHeight,
        clientHeight: list?.clientHeight,
        overflowY: list ? getComputedStyle(list).overflowY : "n/a",
        pointerEvents: list ? getComputedStyle(list).pointerEvents : "n/a",
      })
    }
    raf = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(logRect)
    })
    return () => {
      if (raf) window.cancelAnimationFrame(raf)
      if (raf2) window.cancelAnimationFrame(raf2)
    }
  }, [open])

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
            width: "min(620px, calc(100vw - 32px))",
            maxWidth: "min(620px, calc(100vw - 32px))",
            maxHeight: "82vh",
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
              onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.background = "rgb(243 244 246 / 1)")}
              onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.background = "transparent")}
            >
              <X style={{ width: 16, height: 16 }} />
            </button>
          </div>

          <div
            style={{
              flexShrink: 0,
              padding: "10px 22px 14px",
              borderBottom: "1px solid rgb(230 232 240 / 1)",
              background: "#fbfbfc",
              pointerEvents: "auto",
            }}
          >
            <div style={{ position: "relative", width: "100%", pointerEvents: "auto" }}>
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
                data-addon-search="true"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search add-ons…"
                autoFocus
                style={{
                  width: "100%",
                  height: 36,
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
              />
            </div>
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
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, padding: "32px 12px", textAlign: "center" }}>
                <div style={{ display: "inline-flex", width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: "9999px", background: "rgb(239 68 68 / 0.10)", color: "rgb(220 38 38 / 1)" }}>
                  <AlertCircle style={{ width: 20, height: 20 }} />
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: "#0b1220" }}>Unable to load add-ons</div>
                  <div style={{ fontSize: 12, color: "#5b6472", maxWidth: 400 }}>{remoteError}</div>
                </div>
                <button
                  type="button"
                  onClick={() => loadAddons()}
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
            ) : USE_BACKEND_API && remoteLoading ? (
              <div style={{ padding: 4 }}>
                <Skeleton className="mb-2 h-14 w-full rounded-lg" />
                <Skeleton className="mb-2 h-14 w-full rounded-lg" />
                <Skeleton className="mb-2 h-14 w-full rounded-lg" />
                <Skeleton className="h-14 w-full rounded-lg" />
              </div>
            ) : list.length === 0 ? (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, padding: "32px 12px", textAlign: "center" }}>
                <div style={{ display: "inline-flex", width: 36, height: 36, alignItems: "center", justifyContent: "center", borderRadius: "9999px", background: "rgb(243 244 246 / 1)", color: "#7a8494" }}>
                  <Loader2 style={{ width: 16, height: 16 }} />
                </div>
                <div style={{ fontSize: 14, fontWeight: 600, color: "#0b1220" }}>No add-ons available for this product.</div>
                <div style={{ fontSize: 12, color: "#5b6472", maxWidth: 400 }}>
                  {USE_BACKEND_API ? "This product has no compatible add-ons yet." : "No matching add-ons in demo catalogue."}
                </div>
              </div>
            ) : (
              <ul style={{ display: "flex", flexDirection: "column", gap: 8, padding: 2 }}>
                {list.map((p) => {
                  const addedQty = getAddedQuantity(p.id)
                  const isAdded = addedQty > 0
                  return (
                    <li
                      key={p.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        padding: 12,
                        borderRadius: 10,
                        border: isAdded
                          ? "1px solid rgb(22 163 74 / 0.35)"
                          : "1px solid rgb(226 229 238 / 1)",
                        background: isAdded ? "rgb(22 163 74 / 0.06)" : "#ffffff",
                      }}
                    >
                      <div style={{ width: 44, height: 44, flexShrink: 0, overflow: "hidden", borderRadius: 8, border: "1px solid rgb(226 229 238 / 1)", background: "#f4f5f7" }}>
                        <img
                          src={imageForProduct(p)}
                          alt={safeText(p.name, "Add-on")}
                          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                          onError={(e) => ((e.currentTarget as HTMLImageElement).style.display = "none")}
                        />
                      </div>
                      <div style={{ display: "flex", minWidth: 0, flex: "1 1 auto", flexDirection: "column", gap: 2 }}>
                        <div style={{ fontSize: 13, fontWeight: 500, color: "#0b1220", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {safeText(p.name, "Unnamed add-on")}
                        </div>
                        <div style={{ fontSize: 11, color: "#5b6472" }}>
                          {formatQAR(p.price)}
                          {isAdded ? (
                            <span style={{ marginLeft: 8, color: "rgb(21 128 61 / 1)", fontWeight: 600 }}>
                              · Added × {addedQty}
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isAdded}
                        onClick={() => !isAdded && handleAdd(p)}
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
                          cursor: isAdded ? "default" : "pointer",
                          border: isAdded
                            ? "1px solid rgb(226 229 238 / 1)"
                            : "1px solid rgb(226 229 238 / 1)",
                          background: isAdded ? "#f4f5f7" : "#ffffff",
                          color: isAdded ? "#5b6472" : "#0b1220",
                          opacity: isAdded ? 0.95 : 1,
                          pointerEvents: "auto",
                        }}
                      >
                        {isAdded ? (
                          <>
                            <X style={{ width: 14, height: 14, marginRight: 2 }} />
                            Added
                          </>
                        ) : (
                          <>
                            <Plus style={{ width: 14, height: 14, marginRight: 2 }} />
                            Add
                          </>
                        )}
                      </button>
                    </li>
                  )
                })}
              </ul>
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
              justifyContent: "flex-end",
              gap: 8,
              pointerEvents: "auto",
            }}
          >
            <button
              type="button"
              onClick={onClose}
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                height: 36,
                padding: "0 16px",
                fontSize: 13,
                fontWeight: 500,
                color: "#0b1220",
                background: "#ffffff",
                border: "1px solid rgb(222 225 235 / 1)",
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

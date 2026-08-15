import * as React from "react"
import { Plus, X, Search, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import type { DemoProduct, ProductCategory } from "@/data/demo-products"
import { DEMO_PRODUCTS, formatQAR, imageForProduct } from "@/data/demo-products"
import type { CartLine, CartLineAddon } from "@/lib/order-wizard"
import { addonFromProduct } from "@/lib/order-wizard"
import { fetchProductAddons } from "@/services/api/products"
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
  const [query, setQuery] = React.useState("")
  const [open, setOpen] = React.useState(false)
  const [remoteAddons, setRemoteAddons] = React.useState<DemoProduct[] | null>(null)
  const [remoteLoading, setRemoteLoading] = React.useState<boolean>(false)
  const preferred = suggestionsFor(line.product.category)
  const disabledFinal =
    disabled || line.product.category === "plant_with_pot"

  React.useEffect(() => {
    if (!open) return
    if (!USE_BACKEND_API) {
      setRemoteAddons(null)
      return
    }
    if (remoteAddons !== null) return
    let cancelled = false
    setRemoteLoading(true)
    ;(async () => {
      try {
        const addons = await fetchProductAddons(line.product.id)
        if (cancelled) return
        if (!addons.length) {
          setRemoteAddons([])
          return
        }
        const converted: DemoProduct[] = addons.map((a, idx) => ({
          id: (a as any).demoProductId ?? `remote-addon-${line.product.id}-${idx}-${a.productId ?? idx}`,
          name: a.productName,
          category: "pot",
          price: a.price,
          imagePrompt: (a as any).imagePrompt ?? (a as any).image ?? "",
        }))
        setRemoteAddons(converted)
      } catch (_err) {
        if (!cancelled) setRemoteAddons([])
        void _err
      } finally {
        if (!cancelled) setRemoteLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [open, line.product.id, remoteAddons])

  const list = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    const source: DemoProduct[] =
      USE_BACKEND_API && remoteAddons && remoteAddons.length > 0
        ? remoteAddons
        : DEMO_PRODUCTS.filter((p) => {
            if (p.id === line.product.id) return false
            if (preferred.length > 0 && !preferred.includes(p.category)) return false
            return true
          })
    if (!q) return source
    return source.filter((p) => p.name.toLowerCase().includes(q))
  }, [query, line.product.id, preferred, remoteAddons])

  const pick = React.useCallback(
    (p: DemoProduct) => {
      onAdd(addonFromProduct(p))
      setQuery("")
    },
    [onAdd]
  )

  const isProductAlreadyAdded = (id: string): boolean =>
    line.addons.some((a) => a.productId === id || a.productName === id)

  const showLoading = USE_BACKEND_API && remoteLoading

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabledFinal}
          aria-haspopup="dialog"
          aria-expanded={open}
          className="h-7 gap-1 text-[11px]"
        >
          <Plus className="h-3.5 w-3.5" />
          Add-on
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={6}
        side="top"
        className="z-[80] w-[360px] p-0 focus:outline-none"
      >
        <div className="flex flex-col border-b px-3 py-2.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Suggested add-on
          </div>
          <div className="mt-1 text-sm leading-snug">
            Pair this {line.product.category.replace("_", " ")} with{" "}
            {preferred.length === 0
              ? "nothing"
              : preferred.map((c) => c.replace("_", " ")).join(" / ")}
            .
          </div>
        </div>
        <div className="flex items-center gap-2 border-b px-3 py-2">
          <Search className="h-3.5 w-3.5 text-muted-foreground" />
          <Input
            autoFocus
            placeholder="Search add-on..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search add-on"
            className="h-8 text-xs"
          />
          {showLoading && (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-muted-foreground" />
          )}
        </div>
        <ScrollArea className="max-h-[320px]">
          {showLoading ? (
            <div className="flex flex-col gap-2 px-3 py-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 py-2">
                  <Skeleton className="h-10 w-10 rounded-md" />
                  <div className="flex-1 space-y-1">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-1/4" />
                  </div>
                  <Skeleton className="h-7 w-14 rounded-md" />
                </div>
              ))}
            </div>
          ) : list.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-muted-foreground">
              No add-on available for this product.
            </div>
          ) : (
            <ul className="flex flex-col">
              {list.map((p) => {
                const already = isProductAlreadyAdded(p.id)
                return (
                <li key={p.id} className="border-b last:border-b-0">
                  <div className="flex items-center gap-3 px-3 py-2">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted/40">
                      <img
                        src={imageForProduct(p)}
                        alt=""
                        className="h-full w-full object-cover"
                        onError={(e) => {
                          ;(e.currentTarget as HTMLImageElement).style.display =
                            "none"
                        }}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="truncate text-sm">{p.name}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {formatQAR(p.price)}
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant={already ? "default" : "secondary"}
                      onClick={() => !already && pick(p)}
                      disabled={already}
                      className={cn(
                        "h-7 gap-1 text-xs",
                        already && "!bg-primary/90 text-primary-foreground"
                      )}
                    >
                      {already ? (
                        <>Added</>
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5" />
                          Add
                        </>
                      )}
                    </Button>
                  </div>
                </li>
              )})}
            </ul>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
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
      className="h-6 w-6 text-muted-foreground hover:text-foreground"
    >
      <X className="h-3.5 w-3.5" />
    </Button>
  )
}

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
  const addonsDisabledInProd = USE_BACKEND_API
  const disabledFinal =
    disabled || line.product.category === "plant_with_pot" || addonsDisabledInProd

  React.useEffect(() => {
    if (!open) return
    if (!USE_BACKEND_API) {
      setRemoteAddons(null)
      return
    }
    setRemoteAddons([])
    void 0
  }, [open, line.product.id, remoteAddons])

  const list: DemoProduct[] = []

  const pick = React.useCallback(
    (p: DemoProduct) => {
      onAdd(addonFromProduct(p))
      setQuery("")
    },
    [onAdd]
  )

  const isProductAlreadyAdded = (id: string): boolean =>
    line.addons.some((a) => a.productId === id || a.productName === id)

  const showLoading = false

  return (
    <Popover open={open && !addonsDisabledInProd} onOpenChange={(v) => !addonsDisabledInProd && setOpen(v)}>
      <PopoverTrigger asChild>
        <div className="inline-flex items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabledFinal}
            aria-haspopup="dialog"
            aria-expanded={open}
            title={
              addonsDisabledInProd
                ? "Add-ons will be enabled in the next backend phase."
                : undefined
            }
            className="h-7 gap-1 text-[11px]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add-on
          </Button>
          {addonsDisabledInProd ? (
            <span className="text-[10px] text-muted-foreground italic hidden sm:inline">
              (coming soon)
            </span>
          ) : null}
        </div>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={6}
        side="top"
        className="z-[80] w-[360px] p-0 focus:outline-none"
      >
        <div className="flex flex-col border-b px-3 py-2.5 bg-amber-500/10">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
            Add-ons temporarily disabled
          </div>
          <div className="mt-1 text-sm leading-snug text-amber-900 dark:text-amber-200">
            Add-ons will be enabled in the next backend phase.
          </div>
        </div>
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

import * as React from "react"
import {
  Minus,
  Plus,
  Trash2,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { formatQAR, imageForProduct } from "@/data/demo-products"
import { textFromLocalized as safeText } from "@/services/api/products"
import type { CartLineAddon } from "@/lib/order-wizard"
import type { CartLine } from "@/lib/order-wizard"
import { lineTotalPrice, lineUnitPrice } from "@/lib/order-wizard"
import { Button } from "@/components/ui/button"
import { AddonSelector } from "./addon-selector"

export interface CartItemProps {
  line: CartLine
  onIncrement: (lineId: string) => void
  onDecrement: (lineId: string) => void
  onRemove: (lineId: string) => void
  onAddAddon: (lineId: string, addon: CartLineAddon) => void
  onRemoveAddon: (lineId: string, addonProductId: string) => void
  onRequestOpenAddons: (line: CartLine) => void
  className?: string
}

export function CartItem({
  line,
  onIncrement,
  onDecrement,
  onRemove,
  onAddAddon: _onAddAddon,
  onRemoveAddon,
  onRequestOpenAddons,
  className,
}: CartItemProps) {
  const unitPrice = lineUnitPrice(line)
  const total = lineTotalPrice(line)
  const imgRef = React.useRef<HTMLImageElement | null>(null)

  const handleOpenAddons = React.useCallback(() => {
    if (typeof console !== "undefined") {
      try {
        console.info("[CartItem] Add-on click", {
          lineId: line.id,
          productId: line.productId,
        })
      } catch {
        void 0
      }
    }
    onRequestOpenAddons(line)
  }, [onRequestOpenAddons, line])

  return (
    <li
      className={cn(
        "relative flex flex-col gap-3 rounded-xl border border-border bg-card p-3 text-card-foreground",
        className
      )}
    >
      <div className="flex items-start gap-3">
        <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-border bg-muted/40">
          <img
            ref={imgRef}
            src={imageForProduct(line.product)}
            alt={safeText(line.product.name, "Product")}
            className="h-full w-full object-cover"
            onError={() => {
              if (imgRef.current) imgRef.current.style.display = "none"
            }}
          />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1 pr-7">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-col gap-0.5">
              <h4 className="truncate text-sm font-medium text-foreground">
                {safeText(line.product.name, "Unnamed product")}
              </h4>
              <div className="text-xs text-muted-foreground">
                {formatQAR(line.product.price)}
              </div>
            </div>
          </div>
          {line.addons.length > 0 ? (
            <div className="mt-1 flex flex-col gap-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Add-ons
              </div>
              {line.addons.map((addon) => {
                const qty = Math.max(1, addon.quantity || 1)
                const linePrice = Number(addon.price) * qty
                const name = safeText(addon.productName, "Unnamed add-on")
                return (
                  <div
                    key={addon.productId}
                    className="flex items-center gap-2 rounded-lg border border-border bg-muted/30 p-2"
                  >
                    <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded-md border border-border bg-muted">
                      <img
                        src={imageForProduct(addon)}
                        alt={name}
                        className="h-full w-full object-cover"
                        onError={(e) => {
                          ;(e.currentTarget as HTMLImageElement).style.display =
                            "none"
                        }}
                      />
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <div className="flex items-center gap-1 text-xs">
                        <span className="text-primary">+</span>
                        <span className="truncate text-foreground">
                          {name}
                        </span>
                        {qty > 1 ? (
                          <span className="text-[11px] text-muted-foreground">
                            × {qty}
                          </span>
                        ) : null}
                        <span className="ml-auto text-muted-foreground">
                          {formatQAR(linePrice)}
                        </span>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => onRemoveAddon(line.id, addon.productId)}
                      className="h-6 w-6 text-muted-foreground hover:text-destructive"
                      aria-label="Remove add-on"
                    >
                      <span aria-hidden className="text-xs leading-none">
                        ×
                      </span>
                    </Button>
                  </div>
                )
              })}
            </div>
          ) : null}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onRemove(line.id)}
          className="absolute right-2 top-2 h-7 w-7 text-muted-foreground hover:text-destructive"
          aria-label="Remove line"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      <div className="mt-1 flex items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-lg border border-border bg-background p-0.5">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onDecrement(line.id)}
            disabled={line.quantity <= 1}
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
            aria-label="Decrease quantity"
          >
            <Minus className="h-3.5 w-3.5" />
          </Button>
          <span className="min-w-[28px] select-none text-center text-sm font-medium tabular-nums text-foreground">
            {line.quantity}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onIncrement(line.id)}
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
            aria-label="Increase quantity"
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </div>
        <AddonSelector
          line={line}
          onRequestOpen={handleOpenAddons}
        />
      </div>

      <div className="flex items-center justify-between border-t border-border pt-2 text-xs text-muted-foreground">
        <span>
          Unit {formatQAR(unitPrice)} × {line.quantity}
        </span>
        <span className="text-sm font-semibold text-foreground">
          {formatQAR(total)}
        </span>
      </div>
    </li>
  )
}

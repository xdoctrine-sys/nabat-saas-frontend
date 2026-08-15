import { Package, Minus, Plus, Trash2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn, formatQarNumber } from "@/lib/utils"
import type { DemoOrderLineItem } from "@/data/demo-order-details"
import { DEMO_PRODUCTS } from "@/data/demo-products"
import { imageForProduct } from "@/data/demo-products"

export interface OrderItemsSectionProps {
  lines: DemoOrderLineItem[]
  editing?: boolean
  onQuantityChange?: (lineId: string, qty: number) => void
  onRemoveLine?: (lineId: string) => void
  onToggleAddon?: (lineId: string) => void
  onChangeAddon?: (lineId: string) => void
  onAddProduct?: () => void
  onRemoveAddon?: (lineId: string, addonProductId: string) => void
  onAddAddon?: (lineId: string) => void
  className?: string
}

const img = (p: string): string => {
  const found = DEMO_PRODUCTS.find((x) => x.name.toLowerCase() === p.toLowerCase())
  return found
    ? imageForProduct(found)
    : `https://coresg-normal.trae.ai/api/ide/v1/text_to_image?prompt=${encodeURIComponent(`${p} plant product photo square`)}&image_size=square_hd`
}

export function OrderItemsSection({
  lines,
  editing,
  onQuantityChange,
  onRemoveLine,
  onToggleAddon: _onToggleAddon,
  onChangeAddon: _onChangeAddon,
  onAddProduct,
  onRemoveAddon,
  onAddAddon,
  className,
}: OrderItemsSectionProps) {
  return (
    <section className={cn("space-y-0 p-0 sm:p-0", className)}>
      <div className="flex items-center gap-2 border-y border-sidebar-border bg-sidebar-accent/70 px-4 py-3 sm:px-6">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-sidebar text-sidebar-foreground">
          <Package className="h-3.5 w-3.5" />
        </div>
        <h3 className="text-sm font-semibold">Order Items</h3>
        <span className="ml-auto rounded-full bg-sidebar px-2 py-0.5 text-[11px] text-sidebar-foreground/80">
          {lines.length} line{lines.length > 1 ? "s" : ""}
        </span>
        {editing && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onAddProduct}
            className="h-7 px-2.5 text-[11px]"
          >
            + Add Product
          </Button>
        )}
      </div>
      <div className="flex flex-col gap-3 p-4 sm:p-6">
        {lines.map((line) => {
          const thumb = img(line.productName)
          return (
            <div
              key={line.lineId}
              className="flex flex-col gap-3 rounded-lg border border-sidebar-border bg-background p-3 text-foreground shadow-sm sm:flex-row sm:items-start"
            >
              <img
                src={thumb}
                alt={line.productName}
                className="h-16 w-16 shrink-0 rounded-md border border-sidebar-border object-cover bg-sidebar-accent sm:h-14 sm:w-14"
                onError={(e) => {
                  ;(e.currentTarget as HTMLImageElement).style.visibility = "hidden"
                }}
              />
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex gap-2 sm:gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{line.productName}</div>
                    {(line.addons.length > 0 || editing) && (
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
                        {line.addons.map((a) => (
                          <span
                            key={a.productId}
                            className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground"
                          >
                            + {a.productName}
                            {editing && (
                              <button
                                type="button"
                                onClick={() => onRemoveAddon?.(line.lineId, a.productId)}
                                className="ml-1 inline-flex h-3.5 w-3.5 items-center justify-center rounded-full text-muted-foreground hover:bg-destructive hover:text-destructive-foreground"
                                title={`Remove ${a.productName}`}
                              >
                                <X className="h-2.5 w-2.5" />
                              </button>
                            )}
                          </span>
                        ))}
                        {editing && (
                          <button
                            type="button"
                            onClick={() => onAddAddon?.(line.lineId)}
                            className="rounded-sm px-1 text-[11px] text-primary hover:underline"
                          >
                            + Add add-on
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-sm font-semibold tabular-nums">
                      {formatQarNumber(line.lineTotal)}
                    </div>
                    <div className="mt-0.5 text-[11px] text-foreground/60 tabular-nums">
                      QAR {line.unitPrice.toFixed(2)}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {editing ? (
                    <>
                      <div className="inline-flex items-center overflow-hidden rounded-md border border-sidebar-border">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 rounded-none border-0 text-foreground hover:text-foreground"
                          onClick={() =>
                            onQuantityChange?.(
                              line.lineId,
                              Math.max(1, line.quantity - 1)
                            )
                          }
                          disabled={line.quantity <= 1}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </Button>
                        <Input
                          type="number"
                          min={1}
                          value={line.quantity}
                          onChange={(e) =>
                            onQuantityChange?.(
                              line.lineId,
                              Math.max(1, Number(e.target.value) || 1)
                            )
                          }
                          className="h-7 w-14 border-0 px-0 text-center text-sm tabular-nums text-foreground shadow-none focus-visible:ring-0"
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 rounded-none border-0 text-foreground hover:text-foreground"
                          onClick={() =>
                            onQuantityChange?.(line.lineId, line.quantity + 1)
                          }
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="ml-auto h-7 w-7 text-foreground/60 hover:text-destructive"
                        onClick={() => onRemoveLine?.(line.lineId)}
                        aria-label="Remove item"
                        title="Remove item"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  ) : (
                    <div className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-[12px] text-muted-foreground tabular-nums">
                      Qty {line.quantity}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

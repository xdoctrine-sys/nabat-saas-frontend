import { Package, Minus, Plus, Trash2, X, Sprout } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn, formatQarNumber } from "@/lib/utils"
import type { DemoOrderLineItem } from "@/data/demo-order-details"
import * as React from "react"

type HasImageUrl = { imageUrl?: string | null; image?: string | null }

function effectiveImageUrl(x: HasImageUrl | null | undefined): string | null {
  if (!x) return null
  if (typeof x.imageUrl === "string" && x.imageUrl.trim()) return x.imageUrl.trim()
  if (typeof x.image === "string" && x.image.trim()) return x.image.trim()
  return null
}

function PlaceholderTile({ alt, size = "md" }: { alt: string; size?: "sm" | "md" }) {
  const dims = size === "sm" ? "h-4 w-4" : "h-8 w-8"
  const wrap = size === "sm" ? "h-6 w-6" : "h-16 w-16 sm:h-14 sm:w-14"
  return (
    <div
      role="img"
      aria-label={alt ? `${alt} — no image` : "No image"}
      title={alt || "No image"}
      className={cn(
        "flex shrink-0 items-center justify-center rounded-md border border-sidebar-border text-muted-foreground",
        wrap,
        "bg-gradient-to-br from-emerald-50 via-emerald-100/60 to-emerald-200/40 dark:from-emerald-950/50 dark:via-emerald-900/40 dark:to-emerald-800/30"
      )}
    >
      <Sprout aria-hidden className={cn(dims, "text-emerald-700/70 dark:text-emerald-400/70")} />
    </div>
  )
}

function OrderItemImage({
  src,
  alt,
  size = "md",
}: {
  src: string | null | undefined
  alt: string
  size?: "sm" | "md"
}) {
  const [errored, setErrored] = React.useState(false)
  React.useEffect(() => {
    setErrored(false)
  }, [src])
  const effective = errored ? null : (typeof src === "string" && src.trim() ? src.trim() : null)
  if (!effective) return <PlaceholderTile alt={alt} size={size} />
  return (
    <img
      src={effective}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setErrored(true)}
      className={cn(
        "shrink-0 rounded-md border border-sidebar-border object-cover bg-sidebar-accent",
        size === "sm" ? "h-6 w-6" : "h-16 w-16 sm:h-14 sm:w-14"
      )}
    />
  )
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
          return (
            <div
              key={line.lineId}
              className="flex flex-col gap-3 rounded-lg border border-sidebar-border bg-background p-3 text-foreground shadow-sm sm:flex-row sm:items-start"
            >
              <OrderItemImage
                src={effectiveImageUrl(line as unknown as HasImageUrl)}
                alt={line.productName}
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
                            className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground"
                          >
                            <OrderItemImage
                              src={effectiveImageUrl(a as unknown as HasImageUrl)}
                              alt={a.productName}
                              size="sm"
                            />
                            <span className="truncate max-w-[180px]">+ {a.productName}</span>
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

import * as React from "react"
import { Plus } from "lucide-react"
import { cn } from "@/lib/utils"
import type { DemoProduct } from "@/data/demo-products"
import { formatQAR, imageForProduct } from "@/data/demo-products"
import { Button } from "@/components/ui/button"

export interface ProductCardProps {
  product: DemoProduct
  onAdd?: (product: DemoProduct) => void
  className?: string
  compact?: boolean
}

const CATEGORY_LABEL: Record<DemoProduct["category"], string> = {
  plant: "Plant",
  pot: "Pot",
  plant_with_pot: "Plant + Pot",
}

export function ProductCard({
  product,
  onAdd,
  className,
  compact = false,
}: ProductCardProps) {
  const imgRef = React.useRef<HTMLImageElement | null>(null)

  return (
    <div
      className={cn(
        "flex flex-col gap-2 rounded-lg border border-border bg-card p-2 shadow-sm",
        className
      )}
    >
      <img
        ref={imgRef}
        src={imageForProduct(product)}
        alt={product.name}
        className="aspect-square w-full rounded-md border border-border object-cover bg-muted"
        loading="lazy"
        decoding="async"
        onError={() => {
          if (imgRef.current) imgRef.current.style.visibility = "hidden"
        }}
      />
      <div className="flex flex-col gap-1 px-1">
        <div className="line-clamp-1 text-xs font-semibold text-card-foreground">
          {product.name}
        </div>
        <div className="flex items-center justify-between">
          <div className={cn(
            "uppercase tracking-wide text-muted-foreground",
            compact ? "text-[10px]" : "text-[11px]"
          )}>
            {CATEGORY_LABEL[product.category]}
          </div>
          <div className="text-xs font-semibold tabular-nums text-primary">
            QAR {product.price.toFixed(2)}
          </div>
        </div>
        <Button
          type="button"
          size="sm"
          onClick={() => onAdd?.(product)}
          className="mt-1 h-7 px-2 text-[11px]"
        >
          <Plus className="mr-1 h-3.5 w-3.5" /> Add
        </Button>
      </div>
      {void formatQAR}
    </div>
  )
}

export function ProductCardWrapper() {
  return null
}

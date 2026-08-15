import { Flower2, Leaf, Package2 } from "lucide-react"
import { cn } from "@/lib/utils"
import type { ProductCategory } from "@/data/demo-products"
import { PRODUCT_CATEGORIES } from "@/data/demo-products"

export interface CategorySidebarProps {
  value: "all" | ProductCategory
  onChange: (v: "all" | ProductCategory) => void
}

const iconFor = (cat: ProductCategory) => {
  switch (cat) {
    case "plant":
      return <Leaf className="h-4 w-4" />
    case "pot":
      return <Package2 className="h-4 w-4" />
    case "plant_with_pot":
      return <Flower2 className="h-4 w-4" />
  }
}

export function CategorySidebar({ value, onChange }: CategorySidebarProps) {
  return (
    <div className="flex h-full w-full flex-col border-r bg-background">
      <div className="border-b px-3 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Categories
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto p-2">
        <ul className="flex flex-col gap-1">
          {PRODUCT_CATEGORIES.map((cat) => {
            const selected = value === cat.value
            return (
              <li key={cat.value}>
                <button
                  type="button"
                  onClick={() => onChange(cat.value)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    selected
                      ? "bg-primary/10 text-primary font-medium ring-1 ring-primary/20"
                      : "text-foreground hover:bg-muted/80"
                  )}
                >
                  <span
                    className={cn(
                      "flex h-7 w-7 shrink-0 items-center justify-center rounded-md",
                      selected
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {iconFor(cat.value as ProductCategory)}
                  </span>
                  <span className="flex flex-col leading-tight">
                    <span>{cat.label}</span>
                    <span
                      className={cn(
                        "text-[11px]",
                        selected ? "text-primary/80" : "text-muted-foreground"
                      )}
                    >
                      {cat.description}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}

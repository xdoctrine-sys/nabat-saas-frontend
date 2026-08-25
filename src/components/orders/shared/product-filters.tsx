import * as React from "react"
import { cn } from "@/lib/utils"
import type { ProductCategory } from "@/data/demo-products"
import { Button } from "@/components/ui/button"

export interface ProductFilterOption {
  value: "all" | ProductCategory
  label: string
  description?: string
}

export interface ProductFiltersProps {
  value: "all" | ProductCategory
  onChange: (v: "all" | ProductCategory) => void
  options: ProductFilterOption[]
  className?: string
}

export function ProductFilters({
  value,
  onChange,
  options,
  className,
}: ProductFiltersProps) {
  const safeOptions = Array.isArray(options) ? options : []
  const safeValue = value ?? "all"
  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {safeOptions.map((o) => (
        <Button
          key={String(o.value)}
          type="button"
          size="sm"
          variant={safeValue === o.value ? "default" : "outline"}
          onClick={() => onChange(o.value)}
          className="h-7 px-2.5 text-[11px]"
          aria-pressed={safeValue === o.value}
        >
          {o.label}
        </Button>
      ))}
    </div>
  )
}

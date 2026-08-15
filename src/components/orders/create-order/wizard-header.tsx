import { Search, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { Input } from "@/components/ui/input"
import * as React from "react"
import {
  ProductGridColumnControl,
} from "../shared/product-grid-column-control"
import type { ProductGridColumns } from "../shared/product-grid-column-control"

export interface CreateOrderHeaderProps {
  onClose?: () => void
  query?: string
  onQueryChange?: (v: string) => void
  gridColumns?: ProductGridColumns
  onGridColumnsChange?: (cols: ProductGridColumns) => void
  className?: string
}

export function CreateOrderHeader({
  onClose,
  query = "",
  onQueryChange,
  gridColumns,
  onGridColumnsChange,
  className,
}: CreateOrderHeaderProps) {
  return (
    <div
      className={cn(
        "grid shrink-0 grid-cols-[auto_1fr_auto] items-center gap-4 border-b bg-background px-5 py-4",
        className
      )}
    >
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-accent-foreground">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4"
          >
            <path d="M12 22c4.97 0 9-4.03 9-9 0-4.32-3.02-7.94-7-8.92V3h-4v1.08C6.02 5.06 3 8.68 3 13c0 4.97 4.03 9 9 9Z" />
            <path d="M8 12h8" />
            <path d="M12 8v8" />
          </svg>
        </div>
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            Create New Order
          </h2>
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-2xl items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => onQueryChange?.(e.target.value)}
            placeholder="Search products…"
            className="h-9 pl-9 pr-3 text-sm"
          />
        </div>
        <ProductGridColumnControl
          value={gridColumns}
          onChange={onGridColumnsChange}
          className="shrink-0"
        />
      </div>

      <button
        type="button"
        onClick={onClose}
        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label="Close create order"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}

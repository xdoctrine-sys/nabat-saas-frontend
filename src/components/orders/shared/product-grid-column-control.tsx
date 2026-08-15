import * as React from "react"
import { LayoutGrid, Grid3x3, Columns4, Rows4, Check } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export type ProductGridColumns = 3 | 4 | 6 | 8
export const DEFAULT_PRODUCT_GRID_COLS: ProductGridColumns = 3
export const PRODUCT_GRID_COL_STORAGE_KEY = "nabat.productGridCols"

const parseCols = (raw: unknown): ProductGridColumns | null => {
  const n = typeof raw === "string" ? Number.parseInt(raw, 10) : Number(raw)
  if (Number.isNaN(n)) return null
  if (n === 3 || n === 4 || n === 6 || n === 8) return n
  return null
}

const readStoredCols = (): ProductGridColumns | null => {
  if (typeof window === "undefined") return null
  try {
    return parseCols(window.localStorage.getItem(PRODUCT_GRID_COL_STORAGE_KEY))
  } catch {
    return null
  }
}

const writeStoredCols = (cols: ProductGridColumns) => {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(PRODUCT_GRID_COL_STORAGE_KEY, String(cols))
  } catch {
    // noop
  }
}

export function useProductGridColumns(): [
  ProductGridColumns,
  (cols: ProductGridColumns) => void,
  ProductGridColumns,
] {
  const [preferred, setPreferred] = React.useState<ProductGridColumns>(() => {
    const stored = readStoredCols()
    return stored ?? DEFAULT_PRODUCT_GRID_COLS
  })

  const setCols = React.useCallback((cols: ProductGridColumns) => {
    setPreferred(cols)
    writeStoredCols(cols)
  }, [])

  return [preferred, setCols, preferred]
}

const ICONS: Record<ProductGridColumns, React.ComponentType<{ className?: string }>> = {
  3: Grid3x3,
  4: Columns4,
  6: LayoutGrid,
  8: Rows4,
}

export interface ProductGridColumnControlProps {
  className?: string
  value?: ProductGridColumns
  onChange?: (cols: ProductGridColumns) => void
  showLabel?: boolean
}

export function ProductGridColumnControl({
  className,
  value: valueProp,
  onChange: onChangeProp,
  showLabel = true,
}: ProductGridColumnControlProps) {
  const [internal, setInternal] = useProductGridColumns()
  const value = valueProp ?? internal
  const onChange = onChangeProp ?? setInternal

  const Icon = ICONS[value]

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className={cn(
            "h-7 gap-1.5 px-2.5 text-[11px]",
            className
          )}
          aria-label="Grid columns"
        >
          <Icon className="h-3.5 w-3.5" />
          {showLabel && <span>Grid</span>}
          <span className="tabular-nums text-muted-foreground">
            {value}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[200px] z-[100]">
        <DropdownMenuLabel className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          Product grid columns
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup value={String(value)} onValueChange={(v) => {
          const n = parseCols(v)
          if (n) onChange(n)
        }}>
          {([3, 4, 6, 8] as ProductGridColumns[]).map((cols) => {
            const ColIcon = ICONS[cols]
            return (
              <DropdownMenuRadioItem
                key={cols}
                value={String(cols)}
                className="text-[12px]"
              >
                <ColIcon className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                <span className="tabular-nums">{cols} columns</span>
                {value === cols ? (
                  <Check className="ml-auto h-3.5 w-3.5 text-primary" />
                ) : null}
              </DropdownMenuRadioItem>
            )
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

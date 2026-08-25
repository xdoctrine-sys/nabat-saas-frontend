import { X, Plus, CheckCircle2 } from "lucide-react"
import * as React from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import {
  DEMO_PRODUCTS,
  imageForProduct,
  type DemoProduct,
} from "@/data/demo-products"

export interface ChangeAddonDialogProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  lineProductCategory: "plant" | "pot" | "plant_with_pot"
  lineProductName: string
  currentAddonProductIds: string[]
  onSelect: (addon: { productId: string; productName: string; price: number } | null) => void
}

function pickPotentialAddons(
  category: "plant" | "pot" | "plant_with_pot"
): DemoProduct[] {
  const safeDemo: DemoProduct[] = Array.isArray(DEMO_PRODUCTS) ? DEMO_PRODUCTS : []
  if (category === "pot") {
    return safeDemo.filter((p) => p.category === "plant")
  }
  if (category === "plant" || category === "plant_with_pot") {
    return safeDemo.filter((p) => p.category === "pot")
  }
  return []
}

export function ChangeAddonDialog({
  open,
  onOpenChange,
  lineProductCategory,
  lineProductName,
  currentAddonProductIds,
  onSelect,
}: ChangeAddonDialogProps) {
  const safeCurrentIds: string[] = Array.isArray(currentAddonProductIds) ? currentAddonProductIds : []
  const addons = React.useMemo(() => pickPotentialAddons(lineProductCategory), [lineProductCategory])
  const safeAddons: DemoProduct[] = Array.isArray(addons) ? addons : []
  const alreadySet = React.useMemo(() => new Set(safeCurrentIds), [safeCurrentIds])
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[80vh] overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="flex flex-row items-center gap-3 border-b border-border px-4 py-3 sm:px-5">
          <DialogTitle className="text-base font-semibold">
            Add add-ons · {lineProductName}
          </DialogTitle>
          <DialogClose asChild className="ml-auto">
            <Button type="button" variant="ghost" size="icon" className="h-8 w-8">
              <X className="h-4 w-4" />
            </Button>
          </DialogClose>
        </DialogHeader>
        <div className="grid max-h-[60vh] grid-cols-2 gap-3 overflow-y-auto p-4 sm:p-5">
          {safeAddons.map((a) => {
            const already = alreadySet.has(a.id)
            return (
              <div
                key={a.id}
                className={cn(
                  "flex gap-3 rounded-lg border p-2 text-left transition",
                  already
                    ? "border-primary bg-primary/5 ring-1 ring-primary/40"
                    : "border-border hover:border-sidebar-border hover:bg-sidebar-accent/30"
                )}
              >
                <img
                  src={imageForProduct(a)}
                  alt={a.name}
                  className="h-14 w-14 shrink-0 rounded-md border border-sidebar-border object-cover bg-sidebar-accent"
                  onError={(e) => {
                    ;(e.currentTarget as HTMLImageElement).style.visibility = "hidden"
                  }}
                />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="line-clamp-1 text-xs font-semibold">{a.name}</div>
                  <div className="text-[11px] uppercase tracking-wide text-sidebar-foreground/60">
                    {a.category.replace(/_/g, " ")}
                  </div>
                  <div className="text-xs font-semibold tabular-nums text-primary">
                    QAR {a.price.toFixed(2)}
                  </div>
                  <div className="mt-auto">
                    <Button
                      type="button"
                      size="sm"
                      variant={already ? "default" : "outline"}
                      className={cn(
                        "h-7 px-2 text-[11px]",
                        already && "bg-primary text-primary-foreground hover:bg-primary/90"
                      )}
                      disabled={already}
                      onClick={() =>
                        !already &&
                        onSelect({ productId: a.id, productName: a.name, price: a.price })
                      }
                    >
                      {already ? (
                        <>
                          <CheckCircle2 className="mr-1 h-3 w-3" />
                          Added
                        </>
                      ) : (
                        <>
                          <Plus className="mr-1 h-3 w-3" />
                          Add
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </div>
            )
          })}
          {safeAddons.length === 0 && (
            <div className="col-span-full flex h-24 items-center justify-center rounded-md border border-dashed border-border text-xs text-sidebar-foreground/60">
              No recommended add-ons available.
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

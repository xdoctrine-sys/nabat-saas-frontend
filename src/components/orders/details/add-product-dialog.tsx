import * as React from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { X } from "lucide-react"
import {
  SharedProductGrid,
} from "@/components/orders/shared/shared-product-grid"
import {
  type DemoProduct,
} from "@/data/demo-products"

export interface AddProductDialogProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  onAdd: (product: DemoProduct) => void
  title?: string
}

export function AddProductDialog({
  open,
  onOpenChange,
  onAdd,
  title = "Add Product",
}: AddProductDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-hidden p-0 sm:max-w-3xl">
        <DialogHeader className="border-b border-border px-4 py-3 sm:px-5">
          <div className="flex items-center gap-3">
            <DialogTitle className="text-base font-semibold">{title}</DialogTitle>
            <DialogClose asChild>
              <Button type="button" variant="ghost" size="icon" className="h-8 w-8 ml-auto">
                <X className="h-4 w-4" />
              </Button>
            </DialogClose>
          </div>
        </DialogHeader>
        <div className="max-h-[65vh] overflow-hidden">
          <SharedProductGrid
            showHeader={false}
            showSearch
            showColumnControl={false}
            onAdd={(p) => {
              onAdd(p)
              onOpenChange(false)
            }}
            emptyTitle="No products found."
            emptyDescription="Try a different category or search query."
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}

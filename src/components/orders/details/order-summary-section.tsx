import { Receipt } from "lucide-react"
import { Separator } from "@/components/ui/separator"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export interface OrderSummarySectionProps {
  subtotal: number
  discountPercentage: number
  discountAmount: number
  total: number
  className?: string
  discountInvalid?: boolean
  onCheckDiscount?: () => void
  discountBusy?: boolean
}

export function OrderSummarySection({
  subtotal,
  discountPercentage,
  discountAmount,
  total,
  className,
  discountInvalid = false,
  onCheckDiscount,
  discountBusy = false,
}: OrderSummarySectionProps) {
  const format = (n: number) => `QAR ${n.toFixed(2)}`
  return (
    <section className={cn("space-y-0 p-0 sm:p-0", className)}>
      <div className="flex items-center gap-2 border-y border-sidebar-border bg-sidebar-accent/70 px-4 py-3 sm:px-6">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-sidebar text-sidebar-foreground">
          <Receipt className="h-3.5 w-3.5" />
        </div>
        <h3 className="text-sm font-semibold">Order Summary</h3>
      </div>
      <div className="space-y-3 p-4 sm:p-6">
        <div className="space-y-3 text-sm">
          <div className="flex items-center justify-between text-sidebar-foreground/70">
            <span>Subtotal</span>
            <span className="tabular-nums font-medium text-sidebar-foreground">{format(subtotal)}</span>
          </div>
          {discountPercentage > 0 && !discountInvalid && (
            <>
              <div className="flex items-center justify-between text-sidebar-foreground/70">
                <span>Discount</span>
                <span className="tabular-nums font-medium text-sidebar-foreground">{discountPercentage}%</span>
              </div>
              <div className="flex items-center justify-between text-sidebar-foreground/70">
                <span>Discount Amount</span>
                <span className="tabular-nums font-medium text-destructive">
                  — {format(discountAmount)}
                </span>
              </div>
            </>
          )}
          {discountInvalid && (
            <div className="flex flex-col gap-2 rounded-md border border-dashed border-sidebar-border p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium">Discount requires recheck</span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={onCheckDiscount}
                  disabled={discountBusy}
                  className="h-7 px-2.5 text-[11px]"
                >
                  {discountBusy ? "Checking…" : "Check Discount"}
                </Button>
              </div>
              <div className="text-sidebar-foreground/60">
                Composition changed. Validate discount before saving.
              </div>
            </div>
          )}
          <Separator className="bg-sidebar-border" />
          <div className="flex items-center justify-between text-base font-semibold">
            <span className="text-sidebar-foreground">Total</span>
            <span className="tabular-nums text-primary">{format(total)}</span>
          </div>
        </div>
      </div>
    </section>
  )
}

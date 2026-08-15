import * as React from "react"
import { Tag, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  NO_DISCOUNT_OPTION,
  getAvailableDiscounts,
  type AvailableDiscount,
  type DiscountCheckInput,
} from "@/services/demo-discount"
import { formatQAR } from "@/data/demo-products"

export type DiscountStatus = "idle" | "loading" | "checked"

export interface DiscountSelectorValue {
  status: DiscountStatus
  availableDiscounts: AvailableDiscount[]
  selectedDiscountId: string | null
  discountAmount: number
}

interface DiscountSelectorProps {
  value: DiscountSelectorValue
  onChange: (next: DiscountSelectorValue) => void
  input: DiscountCheckInput
  subtotal: number
}

export function DiscountSelector({
  value,
  onChange,
  input,
  subtotal,
}: DiscountSelectorProps) {
  const [busy, setBusy] = React.useState(false)
  const mounted = React.useRef(true)
  React.useEffect(() => {
    return () => {
      mounted.current = false
    }
  }, [])

  const selectedDiscount =
    value.status === "checked"
      ? value.selectedDiscountId === NO_DISCOUNT_OPTION.id
        ? NO_DISCOUNT_OPTION
        : value.availableDiscounts.find(
            (d) => d.id === value.selectedDiscountId
          ) ?? null
      : null

  const percentage = selectedDiscount?.percentage ?? 0
  const discountAmount =
    value.status === "checked" && selectedDiscount
      ? Math.round((subtotal * percentage) / 100 * 100) / 100
      : 0

  const hasAny = value.status === "checked" && value.availableDiscounts.length > 0

  const onCheck = async () => {
    if (busy || value.status === "loading") return
    setBusy(true)
    onChange({ ...value, status: "loading" })
    try {
      const res = await getAvailableDiscounts(input)
      onChange({
        status: "checked",
        availableDiscounts: res.availableDiscounts,
        selectedDiscountId:
          res.availableDiscounts.length > 0 ? NO_DISCOUNT_OPTION.id : NO_DISCOUNT_OPTION.id,
        discountAmount: 0,
      })
    } catch (e) {
      console.error("discount-check-error", e)
      onChange({
        status: "checked",
        availableDiscounts: [],
        selectedDiscountId: null,
        discountAmount: 0,
      })
    } finally {
      setBusy(false)
    }
  }

  const onSelect = (id: string) => {
    if (value.status !== "checked") return
    const d =
      id === NO_DISCOUNT_OPTION.id
        ? NO_DISCOUNT_OPTION
        : value.availableDiscounts.find((x) => x.id === id) ?? NO_DISCOUNT_OPTION
    const amt = Math.round((subtotal * d.percentage) / 100 * 100) / 100
    onChange({
      ...value,
      selectedDiscountId: id,
      discountAmount: amt,
    })
  }

  return (
    <div className="space-y-2.5 rounded-xl border border-border bg-card/60 p-3 text-sm">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-foreground">Discount</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onCheck}
          disabled={value.status === "loading"}
          className="h-7 gap-1 text-[11px]"
        >
          {value.status === "loading" ? (
            <>
              <Loader2 className="size-3 animate-spin" />
              Checking...
            </>
          ) : (
            <>
              <Tag className="size-3.5" />
              Check Discount
            </>
          )}
        </Button>
      </div>

      {value.status === "checked" ? (
        hasAny ? (
          <>
            <div className="space-y-1.5">
              <Select
                value={value.selectedDiscountId ?? NO_DISCOUNT_OPTION.id}
                onValueChange={onSelect}
              >
                <SelectTrigger size="sm" className="w-full h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="item-aligned">
                  <SelectItem value={NO_DISCOUNT_OPTION.id}>
                    {NO_DISCOUNT_OPTION.label}
                  </SelectItem>
                  {value.availableDiscounts.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between text-muted-foreground">
              <span>Discount</span>
              <span className="text-foreground tabular-nums">
                {selectedDiscount && selectedDiscount.id !== NO_DISCOUNT_OPTION.id
                  ? selectedDiscount.label
                  : "—"}
              </span>
            </div>
            <div className="flex items-center justify-between text-muted-foreground">
              <span>Discount Amount</span>
              <span
                className={
                  "tabular-nums " +
                  (discountAmount > 0 ? "text-success" : "text-foreground")
                }
              >
                {discountAmount > 0
                  ? `- ${formatQAR(discountAmount)}`
                  : formatQAR(0)}
              </span>
            </div>
          </>
        ) : (
          <div className="rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
            <p className="font-medium text-foreground">
              No discount available for this order.
            </p>
            <div className="mt-1 flex items-center justify-between">
              <span>Discount</span>
              <span className="tabular-nums text-foreground">
                {formatQAR(0)}
              </span>
            </div>
          </div>
        )
      ) : null}
    </div>
  )
}

export const emptyDiscountValue = (): DiscountSelectorValue => ({
  status: "idle",
  availableDiscounts: [],
  selectedDiscountId: null,
  discountAmount: 0,
})

export const computeDiscountFromValue = (
  value: DiscountSelectorValue,
  subtotal: number
): {
  selectedDiscount: AvailableDiscount | null
  percentage: number
  amount: number
  total: number
} => {
  if (value.status !== "checked") {
    return {
      selectedDiscount: null,
      percentage: 0,
      amount: 0,
      total: subtotal,
    }
  }
  const selected =
    value.selectedDiscountId === NO_DISCOUNT_OPTION.id
      ? NO_DISCOUNT_OPTION
      : value.availableDiscounts.find((d) => d.id === value.selectedDiscountId) ??
        null
  const percentage = selected?.percentage ?? 0
  const amount =
    value.discountAmount > 0
      ? value.discountAmount
      : Math.round((subtotal * percentage) / 100 * 100) / 100
  return {
    selectedDiscount: selected && selected.id !== NO_DISCOUNT_OPTION.id ? selected : null,
    percentage,
    amount,
    total: Math.max(0, Math.round((subtotal - amount) * 100) / 100),
  }
}

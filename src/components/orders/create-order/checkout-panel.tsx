import * as React from "react"
import { ArrowLeft, MapPin } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  cartItemsCount,
  cartSubtotal,
  type OrderDraft,
} from "@/lib/order-wizard"
import { formatQAR } from "@/data/demo-products"
import { DEMO_QATAR_ZONES } from "@/data/demo-qatar-zones"
import type {
  DeliveryAddress,
  DeliveryLocation,
} from "@/services/demo-orders-create"
import {
  createDemoOrder,
  type CreatedOrder,
} from "@/services/demo-orders-create"
import {
  createOrderBackend,
  ApiCreateOrderError,
  type CreateOrderBackendResult,
} from "@/services/api/orders"
import { USE_BACKEND_API } from "@/services/api/client"
import {
  computeDiscountFromValue,
  type DiscountSelectorValue,
} from "./discount-selector"

export interface CheckoutPanelProps {
  draft: OrderDraft
  discountValue: DiscountSelectorValue
  onBack: () => void
  onOrderCreated?: (order: CreatedOrder, backend?: CreateOrderBackendResult) => void
}

interface CheckoutFormValues {
  customerName: string
  mobileNumber: string
  zone: string
  street: string
  buildingNumber: string
}

interface CheckoutFormErrors {
  customerName?: string
  mobileNumber?: string
  address?: string
  nonField?: string[]
  fields?: Record<string, string[]>
}

const emptyValues = (): CheckoutFormValues => ({
  customerName: "",
  mobileNumber: "",
  zone: "",
  street: "",
  buildingNumber: "",
})

export function CheckoutPanel({
  draft,
  discountValue,
  onBack,
  onOrderCreated,
}: CheckoutPanelProps) {
  const [values, setValues] = React.useState<CheckoutFormValues>(emptyValues())
  const [errors, setErrors] = React.useState<CheckoutFormErrors>({})
  const [submitError, setSubmitError] = React.useState<string | null>(null)
  const [submitting, setSubmitting] = React.useState(false)
  const [selectedLocation, setSelectedLocation] =
    React.useState<DeliveryLocation | null>(null)

  const count = cartItemsCount(draft)
  const subtotal = cartSubtotal(draft)
  const discountCalc = computeDiscountFromValue(discountValue, subtotal)
  const total = discountCalc.total
  const hasItems = draft.cart.length > 0

  const _zoneLabel = React.useMemo(() => {
    if (!values.zone) return null
    return DEMO_QATAR_ZONES.find((z) => z.value === values.zone)?.label || null
  }, [values.zone])
  void _zoneLabel

  const setField = React.useCallback(
    (key: keyof CheckoutFormValues, v: string) => {
      setValues((prev) => ({ ...prev, [key]: v }))
    },
    []
  )

  const flattenBackendErrorsToForm = (
    fieldErrors: Record<string, string[]>
  ): Partial<CheckoutFormErrors> => {
    const next: Partial<CheckoutFormErrors> = { fields: fieldErrors }
    for (const [key, msgs] of Object.entries(fieldErrors)) {
      const first = msgs[0] ?? ""
      const low = key.toLowerCase()
      if (low === "customer.name" || /customer\.name/.test(low)) {
        next.customerName = next.customerName ?? first
      } else if (/customer/.test(low) && /email/.test(low)) {
        next.nonField = next.nonField ? [...next.nonField, `${key}: ${first}`] : [`${key}: ${first}`]
      } else if (low === "customer.phone" || /customer\.phone/.test(low) || /customer/.test(low) && /phone|mobile/.test(low)) {
        next.mobileNumber = next.mobileNumber ?? first
      } else if (/customer/.test(low) && /notes/.test(low)) {
        next.nonField = next.nonField ? [...next.nonField, `${key}: ${first}`] : [`${key}: ${first}`]
      } else if (/customer|name/.test(low) && !next.customerName) {
        next.customerName = next.customerName ?? first
      } else if (/phone|mobile/.test(low)) {
        next.mobileNumber = next.mobileNumber ?? first
      } else if (low.startsWith("address.zone") || /address\.zone/.test(low)) {
        next.address = next.address ?? first
      } else if (low.startsWith("address.street") || low.startsWith("address.building") || /address\.(street|building|raw|location_url)/.test(low) || /address|zone|street|building/.test(low)) {
        next.address = next.address ?? first
      } else if (/latitude|longitude/.test(low)) {
        next.address = next.address ?? first
      } else if (/items|addons|product_id|quantity/.test(low)) {
        next.nonField = next.nonField ? [...next.nonField, `${key}: ${first}`] : [`${key}: ${first}`]
      } else if (/payment_method|payment_status|delivery_fee|discount|source/.test(low)) {
        next.nonField = next.nonField ? [...next.nonField, `${key}: ${first}`] : [`${key}: ${first}`]
      } else if (/non_field|nonField|detail|items/.test(low) || key === "nonFieldErrors") {
        next.nonField = next.nonField ? [...next.nonField, ...msgs] : [...msgs]
      } else {
        next.nonField = next.nonField ? [...next.nonField, `${key}: ${first}`] : [`${key}: ${first}`]
      }
    }
    return next
  }

  const validate = React.useCallback((): boolean => {
    const next: CheckoutFormErrors = {}
    if (!values.customerName.trim()) {
      next.customerName = "Customer name is required"
    }
    const digits = (values.mobileNumber.match(/\d/g) || []).join("")
    if (!values.mobileNumber.trim() || digits.length < 5) {
      next.mobileNumber = "A valid mobile number is required"
    }
    const hasZone = !!values.zone.trim()
    const hasLocation = !!selectedLocation
    if (!hasZone && !hasLocation) {
      next.address = "Select a Zone or a delivery location"
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }, [values, selectedLocation])

  const handleSelectLocation = React.useCallback(() => {
    // TODO PRODUCTION: integrate a map provider (Mapbox / Google Maps / Leaflet)
    // to let the user pick a point on a map and return lat/lng/label.
    //
    // Frontend demo placeholder: pick a demo location so the flow is testable.
    const demo: DeliveryLocation = {
      latitude: 25.2854,
      longitude: 51.531,
      locationLabel: "West Bay / QP Tower area (demo)",
    }
    setSelectedLocation(demo)
    setErrors((prev) => ({ ...prev, address: undefined }))
  }, [])

  const onSendOrder = async () => {
    if (!hasItems) return
    if (!validate()) return
    setSubmitting(true)
    setSubmitError(null)
    try {
      const address: DeliveryAddress = {
        zone: values.zone.trim() || null,
        street: values.street.trim() || null,
        buildingNumber: values.buildingNumber.trim() || null,
        location: selectedLocation,
      }
      const submitPayload = {
        cart: draft.cart,
        customerName: values.customerName,
        mobileNumber: values.mobileNumber,
        address,
        deliveryFee: 0,
        discountPercentage: discountCalc.percentage,
        discountAmount: discountCalc.amount,
        notes: null,
        paymentMethod: "cash_on_delivery",
        paymentStatus: "unpaid",
        source: "saas_staff_web",
      } as const
      let createdOrder: CreatedOrder
      let backendResult: CreateOrderBackendResult | undefined
      if (USE_BACKEND_API) {
        try {
          backendResult = await createOrderBackend(submitPayload)
          const summaryOrder = backendResult.summary ?? null
          const detailLines = draft.cart.map((l) => {
            const addonsSum = l.addons.reduce(
              (s, a) => s + a.price * Math.max(1, a.quantity || 1),
              0
            )
            const unit = l.product.price + addonsSum
            return {
              productId: l.productId,
              productName: l.product.name,
              quantity: l.quantity,
              unitPrice: unit,
              addons: l.addons.slice(),
              lineTotal: l.quantity * unit,
            }
          })
          createdOrder = {
            id: backendResult.orderId,
            orderNumber:
              backendResult.orderNumber ||
              summaryOrder?.orderNumber ||
              `NB-${backendResult.orderId || Date.now()}`,
            customerName: summaryOrder?.customerName || values.customerName,
            mobileNumber: summaryOrder?.customerPhone || values.mobileNumber,
            address,
            lines: detailLines,
            subtotal,
            selectedDiscount: discountCalc.selectedDiscount,
            discountPercentage: discountCalc.percentage,
            discountAmount: discountCalc.amount,
            total: total,
            createdAt:
              summaryOrder?.createdAt instanceof Date
                ? summaryOrder.createdAt
                : new Date(),
          }
        } catch (err) {
          if (err instanceof ApiCreateOrderError) {
            if (err.status === 400 || err.status === 422) {
              const mapped = flattenBackendErrorsToForm(err.fieldErrors)
              setErrors((prev) => ({ ...prev, ...mapped }))
              const combinedMsg = [
                err.message,
                ...(mapped.nonField ?? []),
              ]
                .filter(Boolean)
                .join(" · ")
              setSubmitError(
                combinedMsg || "Invalid order submission. Please check the highlighted fields."
              )
            } else if (err.status === 401) {
              setSubmitError(
                "Session expired. Please refresh the page and login again."
              )
            } else {
              setSubmitError(
                `${err.message || "Unable to create order."}${
                  err.status ? ` (HTTP ${err.status})` : ""
                }`
              )
            }
          } else {
            const msg = err instanceof Error ? err.message : String(err)
            setSubmitError(msg || "Unable to create order. Please try again.")
          }
          return
        }
      } else {
        createdOrder = await createDemoOrder({
          cart: draft.cart,
          customerName: values.customerName,
          mobileNumber: values.mobileNumber,
          address,
          subtotal,
          selectedDiscount: discountCalc.selectedDiscount,
          discountPercentage: discountCalc.percentage,
          discountAmount: discountCalc.amount,
          total,
        })
      }
      onOrderCreated?.(createdOrder, backendResult)
    } catch (_err) {
      void _err
      setSubmitError("Unable to create order. Please try again.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="absolute inset-0 z-10 flex h-full w-full flex-col overflow-hidden border-l bg-sidebar text-sidebar-foreground">
      <div className="flex items-center justify-between border-b px-5 py-4">
        <div className="flex flex-col">
          <div className="text-sm font-semibold text-foreground">
            Finish Order
          </div>
          <div className="text-xs text-muted-foreground">
            {count} {count === 1 ? "item" : "items"} · {formatQAR(total)}
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onBack}
          className="h-8 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Back
        </Button>
      </div>

      <ScrollArea className="flex-1 min-h-0">
        <div className="flex flex-col gap-5 p-5">
          <section className="flex flex-col gap-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Customer Information
            </div>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="co-name" className="text-xs font-medium">
                  Customer Name
                </Label>
                <Input
                  id="co-name"
                  value={values.customerName}
                  onChange={(e) => setField("customerName", e.target.value)}
                  placeholder="e.g. Khalid Ahmed"
                  className="h-9 text-sm"
                  autoComplete="name"
                />
                {errors.customerName ? (
                  <div className="text-[11px] text-destructive">
                    {errors.customerName}
                  </div>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="co-mobile" className="text-xs font-medium">
                  Mobile Number
                </Label>
                <Input
                  id="co-mobile"
                  value={values.mobileNumber}
                  onChange={(e) => setField("mobileNumber", e.target.value)}
                  placeholder="e.g. 55123456"
                  className="h-9 text-sm tabular-nums"
                  inputMode="tel"
                  autoComplete="tel"
                />
                {errors.mobileNumber ? (
                  <div className="text-[11px] text-destructive">
                    {errors.mobileNumber}
                  </div>
                ) : null}
              </div>
            </div>
          </section>

          <Separator className="my-0" />

          <section className="flex flex-col gap-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Delivery Address
            </div>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="co-zone" className="text-xs font-medium">
                  Zone / Area
                </Label>
                <Select
                  value={values.zone || ""}
                  onValueChange={(v) => setField("zone", v)}
                >
                  <SelectTrigger
                    id="co-zone"
                    className="h-9 text-left text-xs"
                  >
                    <SelectValue placeholder="Search or select zone…" />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    className="z-[100] max-h-72 bg-white text-neutral-900 dark:bg-neutral-900 dark:text-neutral-100"
                  >
                    {DEMO_QATAR_ZONES.map((z) => (
                      <SelectItem
                        key={z.value}
                        value={z.value}
                        className="text-xs"
                      >
                        {z.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="co-street" className="text-xs font-medium">
                    Street
                  </Label>
                  <Input
                    id="co-street"
                    value={values.street}
                    onChange={(e) => setField("street", e.target.value)}
                    placeholder="Street / Road"
                    className="h-9 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label
                    htmlFor="co-building"
                    className="text-xs font-medium"
                  >
                    Building Number
                  </Label>
                  <Input
                    id="co-building"
                    value={values.buildingNumber}
                    onChange={(e) =>
                      setField("buildingNumber", e.target.value)
                    }
                    placeholder="Building No."
                    className="h-9 text-sm"
                  />
                </div>
              </div>
              <div className="text-[11px] leading-relaxed text-muted-foreground">
                If available, enter the Zone, Street and Building Number from
                the address plate.
              </div>

              {errors.address ? (
                <div className="text-[11px] text-destructive">
                  {errors.address}
                </div>
              ) : null}

              <div className="flex items-center gap-2">
                <div className="h-px flex-1 bg-border" />
                <span className="px-2 text-[10px] uppercase tracking-wider text-muted-foreground">
                  or
                </span>
                <div className="h-px flex-1 bg-border" />
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSelectLocation}
                className="h-9 justify-start gap-2 text-left text-xs"
              >
                <MapPin className="size-4 text-primary" />
                {selectedLocation
                  ? `Location: ${selectedLocation.locationLabel}`
                  : "Select Location"}
              </Button>
            </div>
          </section>

          <Separator className="my-0" />

          <section className="space-y-2 rounded-xl border border-border bg-card/60 p-3.5 text-sm">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Order Summary
            </div>
            <div className="text-xs text-muted-foreground">
              {count} {count === 1 ? "item" : "items"}
            </div>
            <Separator className="my-2" />
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Subtotal</span>
                <span className="tabular-nums text-foreground">
                  {formatQAR(subtotal)}
                </span>
              </div>
              {discountCalc.percentage > 0 ? (
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>Discount {discountCalc.percentage}%</span>
                  <span className="tabular-nums text-primary">
                    — {formatQAR(discountCalc.amount)}
                  </span>
                </div>
              ) : null}
            </div>
            <Separator className="my-2" />
            <div className="flex items-center justify-between text-sm font-semibold">
              <span className="text-foreground">Total</span>
              <span className="tabular-nums text-primary">
                {formatQAR(total)}
              </span>
            </div>
          </section>
        </div>
      </ScrollArea>

      <div className="shrink-0 border-t bg-sidebar px-5 py-4">
        {submitError ? (
          <div className="mb-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {submitError}
          </div>
        ) : null}
        <Button
          type="button"
          variant="default"
          onClick={onSendOrder}
          disabled={!hasItems || submitting || discountValue.status === "loading"}
          className="h-10 w-full font-medium shadow-none"
        >
          {submitting ? "Sending…" : "Send Order"}
        </Button>
      </div>
    </div>
  )
}

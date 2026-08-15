import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Loader2 } from "lucide-react"

export interface CheckoutFormValues {
  customerName: string
  mobileNumber: string
}

export interface CheckoutFormErrors {
  customerName?: string
  mobileNumber?: string
  global?: string
}

interface CheckoutFormProps {
  values: CheckoutFormValues
  onChange: (next: CheckoutFormValues) => void
  errors: CheckoutFormErrors
  onBack: () => void
  submitting: boolean
  onSubmit: () => void
  sendDisabled?: boolean
  errorInline?: string | null
}

export function CheckoutForm({
  values,
  onChange,
  errors,
  onBack,
  submitting,
  onSubmit,
  sendDisabled,
  errorInline,
}: CheckoutFormProps) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit()
      }}
      className="space-y-3 rounded-xl border border-border bg-card/60 p-3.5 text-sm"
    >
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold text-foreground">Checkout</h4>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onBack}
          className="h-7 text-xs text-muted-foreground"
          disabled={submitting}
        >
          Back
        </Button>
      </div>

      <div className="space-y-1.5">
        <Label
          htmlFor="customer-name"
          className="text-xs font-medium text-foreground"
        >
          Customer Name
        </Label>
        <Input
          id="customer-name"
          autoFocus
          autoComplete="off"
          placeholder="Enter customer name"
          value={values.customerName}
          disabled={submitting}
          onChange={(e) =>
            onChange({ ...values, customerName: e.target.value })
          }
          aria-invalid={Boolean(errors.customerName)}
        />
        {errors.customerName ? (
          <p className="text-xs text-destructive">{errors.customerName}</p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label
          htmlFor="mobile-number"
          className="text-xs font-medium text-foreground"
        >
          Mobile Number
        </Label>
        <Input
          id="mobile-number"
          type="tel"
          inputMode="numeric"
          autoComplete="off"
          placeholder="Enter mobile number"
          value={values.mobileNumber}
          disabled={submitting}
          onChange={(e) =>
            onChange({ ...values, mobileNumber: e.target.value })
          }
          aria-invalid={Boolean(errors.mobileNumber)}
        />
        {errors.mobileNumber ? (
          <p className="text-xs text-destructive">{errors.mobileNumber}</p>
        ) : null}
      </div>

      {errorInline ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {errorInline}
        </div>
      ) : null}

      <Button
        type="submit"
        variant="default"
        className="h-10 w-full font-medium shadow-none"
        disabled={sendDisabled || submitting}
      >
        {submitting ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            Sending...
          </>
        ) : (
          "Send Order"
        )}
      </Button>
    </form>
  )
}

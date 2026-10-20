import * as React from "react"
import {
  Send,
  Loader2,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  MessageCircle,
} from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import type { PaymentStatus } from "@/data/demo-orders"
import { paymentStatusMeta } from "@/components/orders/details/order-payment-section"
import { USE_BACKEND_API } from "@/services/api/client"
import {
  sendOrderInvoice,
  SendInvoiceError,
  type SendInvoiceDestination,
  type SendInvoiceResult,
} from "@/services/api/orders"

export interface SendInvoiceDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  orderId: string
  orderNumber: string
  /** Canonical order.paymentStatus — never derived from payment verification. */
  paymentStatus?: PaymentStatus | null
  /** Customer WhatsApp number for this order (read-only; server is authoritative). */
  orderPhone: string
  onSent?: (result: SendInvoiceResult) => void
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void
}

type Status = "idle" | "sending" | "success"

/** Light UX normalization only — the backend remains the authority. */
function normalizePhoneInput(raw: string): string {
  return raw.replace(/[\s\-().]/g, "")
}

function validatePhone(raw: string): { ok: boolean; value: string; error?: string } {
  const value = normalizePhoneInput(raw).trim()
  if (!value) {
    return { ok: false, value, error: "Enter a WhatsApp number." }
  }
  if (!/^\+?\d{8,15}$/.test(value)) {
    return {
      ok: false,
      value,
      error: "Enter a valid number with country code, e.g. +974 5555 1234.",
    }
  }
  return { ok: true, value }
}

/** Local-only mask used for the demo path; the backend masks real sends. */
function maskPhone(raw: string): string {
  const value = normalizePhoneInput(raw)
  const digits = value.replace(/\D/g, "")
  if (digits.length < 5) return value || "—"
  const prefix = value.startsWith("+") ? `+${digits.slice(0, 3)}` : digits.slice(0, 3)
  return `${prefix} **** ${digits.slice(-4)}`
}

export function SendInvoiceDialog({
  open,
  onOpenChange,
  orderId,
  orderNumber,
  paymentStatus,
  orderPhone,
  onSent,
  notify,
}: SendInvoiceDialogProps) {
  const [destination, setDestination] = React.useState<SendInvoiceDestination>("order")
  const [customPhone, setCustomPhone] = React.useState<string>("")
  const [phoneError, setPhoneError] = React.useState<string | null>(null)
  const [topError, setTopError] = React.useState<string | null>(null)
  const [uncertain, setUncertain] = React.useState(false)
  const [status, setStatus] = React.useState<Status>("idle")
  const [result, setResult] = React.useState<SendInvoiceResult | null>(null)
  const inFlightRef = React.useRef<Promise<SendInvoiceResult> | null>(null)

  const isSending = status === "sending"
  const statusMeta = paymentStatus ? paymentStatusMeta(paymentStatus) : null

  const reset = React.useCallback(() => {
    setDestination("order")
    setCustomPhone("")
    setPhoneError(null)
    setTopError(null)
    setUncertain(false)
    setStatus("idle")
    setResult(null)
    inFlightRef.current = null
  }, [])

  React.useEffect(() => {
    if (open) reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, orderId])

  const handleOpenChange = (nextOpen: boolean) => {
    if (isSending) return
    if (!nextOpen) reset()
    onOpenChange(nextOpen)
  }

  const handleSend = async () => {
    if (isSending) return
    if (inFlightRef.current) return
    setTopError(null)
    setPhoneError(null)

    let customValue: string | null = null
    if (destination === "custom") {
      const check = validatePhone(customPhone)
      if (!check.ok) {
        setPhoneError(check.error ?? "Enter a valid WhatsApp number.")
        return
      }
      customValue = check.value
    }

    setStatus("sending")
    try {
      let res: SendInvoiceResult
      if (USE_BACKEND_API) {
        const call = sendOrderInvoice({
          orderId,
          destination,
          phone: customValue,
        })
        inFlightRef.current = call
        res = await call
        inFlightRef.current = null
      } else {
        // Demo path — no real WhatsApp is sent.
        await new Promise((r) => setTimeout(r, 650))
        res = {
          ok: true,
          orderId,
          orderNumber,
          destination,
          maskedPhone:
            destination === "order" ? maskPhone(orderPhone) : maskPhone(customPhone),
          paymentStatus: paymentStatus ?? null,
          sentAt: new Date(),
          sentBy: null,
        }
      }
      setResult(res)
      setStatus("success")
      try {
        onSent?.(res)
      } catch {
        /* ignore */
      }
      try {
        notify?.(
          "Invoice sent",
          res.maskedPhone ? `Sent to ${res.maskedPhone}` : "Invoice sent successfully.",
          "default"
        )
      } catch {
        /* ignore */
      }
    } catch (err) {
      inFlightRef.current = null
      setStatus("idle")
      const e = err instanceof SendInvoiceError ? err : null
      const msg =
        e?.message ?? (err instanceof Error ? err.message : String(err))
      setUncertain(e?.uncertain === true || !e)
      setTopError(msg || "Unable to send invoice. Please try again.")
    }
  }

  const orderPhoneDisplay = orderPhone?.trim() ? orderPhone.trim() : "No number on file"

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={!isSending}
        className={cn(
          "max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md",
          isSending && "pointer-events-none"
        )}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Send className="h-4 w-4 text-primary" />
            Send Invoice
          </DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-2">
            <span>
              Invoice <span className="font-mono text-foreground/80">{orderNumber}</span>
            </span>
            {statusMeta ? (
              <Badge variant={statusMeta.variant}>
                <span className="inline-flex items-center gap-1">
                  {statusMeta.icon}
                  {statusMeta.label}
                </span>
              </Badge>
            ) : null}
          </DialogDescription>
        </DialogHeader>

        {topError ? (
          <div
            className={cn(
              "flex items-start gap-2 rounded-md border px-3 py-2 text-xs",
              uncertain
                ? "border-amber-300/40 bg-amber-500/10 text-amber-700 dark:text-amber-200"
                : "border-destructive/30 bg-destructive/5 text-destructive"
            )}
          >
            {uncertain ? (
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            )}
            <span className="leading-relaxed">{topError}</span>
          </div>
        ) : null}

        {status === "success" ? (
          <div className="flex flex-col gap-3 -mt-1">
            <div className="flex flex-col items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-4 text-center">
              <CheckCircle2 className="h-8 w-8 text-primary" />
              <div className="text-sm font-semibold">Invoice sent successfully</div>
              {result?.maskedPhone ? (
                <div className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2.5 py-1 text-xs tabular-nums text-foreground/80">
                  <MessageCircle className="h-3.5 w-3.5" />
                  Sent to: {result.maskedPhone}
                </div>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 -mt-1">
            <div role="radiogroup" aria-label="Destination" className="flex flex-col gap-2">
              <label
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
                  destination === "order"
                    ? "border-primary bg-primary/5"
                    : "border-border hover:bg-muted/40"
                )}
              >
                <input
                  type="radio"
                  name="send-invoice-destination"
                  value="order"
                  checked={destination === "order"}
                  onChange={() => {
                    setDestination("order")
                    setPhoneError(null)
                  }}
                  disabled={isSending}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">Order WhatsApp number</span>
                  <span className="mt-0.5 block break-words text-xs tabular-nums text-muted-foreground">
                    {orderPhoneDisplay}
                  </span>
                </span>
              </label>

              <label
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
                  destination === "custom"
                    ? "border-primary bg-primary/5"
                    : "border-border hover:bg-muted/40"
                )}
              >
                <input
                  type="radio"
                  name="send-invoice-destination"
                  value="custom"
                  checked={destination === "custom"}
                  onChange={() => {
                    setDestination("custom")
                    setPhoneError(null)
                  }}
                  disabled={isSending}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">Another WhatsApp number</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    Send to a different recipient.
                  </span>
                </span>
              </label>
            </div>

            {destination === "custom" ? (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="send-invoice-phone">WhatsApp number</Label>
                <Input
                  id="send-invoice-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={customPhone}
                  onChange={(e) => {
                    setCustomPhone(e.target.value)
                    setPhoneError(null)
                    setTopError(null)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !isSending) {
                      e.preventDefault()
                      void handleSend()
                    }
                  }}
                  aria-invalid={!!phoneError}
                  disabled={isSending}
                  placeholder="+974 5555 1234"
                  className="tabular-nums"
                />
                {phoneError ? (
                  <p className="flex items-center gap-1 text-[11px] text-destructive">
                    <AlertCircle className="h-3 w-3" />
                    {phoneError}
                  </p>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    Include the country code. The backend normalizes and validates the number.
                  </p>
                )}
              </div>
            ) : null}
          </div>
        )}

        <DialogFooter className="mt-1 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {status === "success" ? (
            <DialogClose asChild>
              <Button type="button">Done</Button>
            </DialogClose>
          ) : (
            <>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={isSending}>
                  Cancel
                </Button>
              </DialogClose>
              <Button type="button" onClick={() => void handleSend()} disabled={isSending}>
                {isSending ? (
                  <>
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    Sending…
                  </>
                ) : (
                  <>
                    <Send className="mr-1.5 h-3.5 w-3.5" />
                    Send Invoice
                  </>
                )}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default SendInvoiceDialog

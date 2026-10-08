import * as React from "react"
import {
  Upload,
  X as XIcon,
  FileText,
  Image as ImageIcon,
  FileIcon,
  ShieldCheck,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Eye,
  AlertCircle,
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
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { cn } from "@/lib/utils"
import type { PaymentMethod, DemoOrderDetail } from "@/data/demo-orders"
import {
  PAYMENT_METHOD_LABELS,
  MANUAL_PAYMENT_METHODS,
} from "@/data/demo-orders"
import { useAuth } from "@/hooks/AuthContext"
import {
  verifyOrderPayment,
  PaymentVerificationError,
  type VerifyPaymentResult,
  buildPaymentProofUrl,
} from "@/services/api/orders"
import { USE_BACKEND_API } from "@/services/api/client"
import type { OrderPaymentVerification } from "@/data/demo-orders"

export interface PaymentVerificationDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  order: DemoOrderDetail
  orderTotal: number
  onSuccess: (result: VerifyPaymentResult) => void
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void
}

const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"]
const ACCEPTED_ATTR = "image/jpeg,image/png,image/webp,application/pdf,.pdf,.jpg,.jpeg,.png,.webp"
const MAX_SIZE_BYTES = 10 * 1024 * 1024

type Stage = "form" | "password"

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function isImageType(t: string): boolean {
  return t.startsWith("image/")
}

function validateFile(f: File): { ok: boolean; error?: string } {
  if (f.size > MAX_SIZE_BYTES) {
    return { ok: false, error: `File too large. Maximum 10 MB (file is ${formatSize(f.size)}).` }
  }
  const t = f.type || ""
  const lower = t.toLowerCase()
  const name = f.name || ""
  const lowerName = name.toLowerCase()
  const hasValidType = ACCEPTED_TYPES.some((ok) => lower === ok || lower.startsWith(ok.split("/")[0] + "/"))
  const hasValidExt = lowerName.endsWith(".pdf") || lowerName.endsWith(".jpg") || lowerName.endsWith(".jpeg") ||
    lowerName.endsWith(".png") || lowerName.endsWith(".webp")
  if (!hasValidType && !hasValidExt) {
    return { ok: false, error: `Invalid file type "${t || "unknown"}". Accepted: JPEG, PNG, WEBP, PDF.` }
  }
  return { ok: true }
}

export function PaymentVerificationDialog({
  open,
  onOpenChange,
  order,
  orderTotal,
  onSuccess,
  notify,
}: PaymentVerificationDialogProps) {
  const auth = useAuth()
  const staffName = auth.user?.name ?? auth.backendUser?.fullName ?? "Staff"

  const [stage, setStage] = React.useState<Stage>("form")
  const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethod>("cash")
  const [amountReceived, setAmountReceived] = React.useState<string>(String(orderTotal))
  const [reference, setReference] = React.useState<string>("")
  const [note, setNote] = React.useState<string>("")
  const [file, setFile] = React.useState<File | null>(null)
  const [filePreview, setFilePreview] = React.useState<string | null>(null)
  const [fileError, setFileError] = React.useState<string | null>(null)
  const [dragActive, setDragActive] = React.useState(false)
  const [password, setPassword] = React.useState<string>("")
  const [passwordError, setPasswordError] = React.useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [topError, setTopError] = React.useState<string | null>(null)
  const [uncertain, setUncertain] = React.useState(false)
  const inFlightRef = React.useRef<Promise<VerifyPaymentResult> | null>(null)

  const reset = React.useCallback(() => {
    setStage("form")
    setPaymentMethod("cash")
    setAmountReceived(String(orderTotal))
    setReference("")
    setNote("")
    setFile(null)
    setFilePreview(null)
    setFileError(null)
    setDragActive(false)
    setPassword("")
    setPasswordError(null)
    setIsSubmitting(false)
    setTopError(null)
    setUncertain(false)
    inFlightRef.current = null
  }, [orderTotal])

  React.useEffect(() => {
    if (!open) {
      setPassword("")
      setPasswordError(null)
    }
  }, [open])

  React.useEffect(() => {
    if (open) {
      const existingMethod = order.paymentVerification?.paymentMethod || order.paymentMethod
      if (existingMethod) {
        setPaymentMethod(existingMethod)
      } else {
        setPaymentMethod("cash")
      }
      setAmountReceived(String(order.paymentVerification?.amountReceived ?? orderTotal))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, order.id])

  React.useEffect(() => {
    return () => {
      if (filePreview) URL.revokeObjectURL(filePreview)
    }
  }, [filePreview])

  const proofRequired = MANUAL_PAYMENT_METHODS.includes(paymentMethod)

  const handleFileSelected = React.useCallback((list: FileList | File[] | null) => {
    setFileError(null)
    if (!list || list.length === 0) return
    const f = list[0] as File
    if (!f) return
    const check = validateFile(f)
    if (!check.ok) {
      setFileError(check.error || "Invalid file.")
      return
    }
    if (filePreview) URL.revokeObjectURL(filePreview)
    setFile(f)
    if (isImageType(f.type || "")) {
      try {
        setFilePreview(URL.createObjectURL(f))
      } catch {
        setFilePreview(null)
      }
    } else {
      setFilePreview(null)
    }
  }, [filePreview])

  const inputRef = React.useRef<HTMLInputElement | null>(null)

  const handleBrowse = () => {
    inputRef.current?.click()
  }

  const onDropzoneDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    setDragActive(true)
  }
  const onDropzoneDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    setDragActive(false)
  }
  const onDropzoneDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragActive(false)
    handleFileSelected(e.dataTransfer.files)
  }

  const handleRemoveFile = () => {
    if (filePreview) URL.revokeObjectURL(filePreview)
    setFile(null)
    setFilePreview(null)
    setFileError(null)
  }

  const advanceToPassword = () => {
    setPasswordError(null)
    setTopError(null)
    // Frontend validation only for UX; backend is authoritative.
    const amt = Number(amountReceived)
    if (!Number.isFinite(amt) || amt < 0) {
      setTopError("Enter a valid amount received.")
      return
    }
    if (proofRequired && !file) {
      setFileError("Proof file is required for manual payment methods.")
      return
    }
    setStage("password")
    setPassword("")
  }

  const goBackToForm = () => {
    setStage("form")
    setPassword("")
    setPasswordError(null)
  }

  const handleFinalSubmit = async () => {
    setPasswordError(null)
    setTopError(null)
    if (!password || password.length === 0) {
      setPasswordError("Enter your password to confirm.")
      return
    }
    if (isSubmitting) return
    if (inFlightRef.current) return
    setIsSubmitting(true)

    const localPw = password
    const localFile = file

    try {
      const proofPayload: File | null = localFile ?? null

      let result: VerifyPaymentResult
      if (USE_BACKEND_API) {
        const call = verifyOrderPayment({
          orderId: order.id,
          paymentMethod,
          amountReceived: Number(amountReceived),
          reference: reference.trim() || null,
          note: note.trim() || null,
          proofFile: proofPayload,
          password: localPw,
        })
        inFlightRef.current = call
        result = await call
        inFlightRef.current = null
      } else {
        // Demo path — simulate backend response without password storage.
        await new Promise((r) => setTimeout(r, 650))
        const demoVerif: OrderPaymentVerification = {
          id: `pay-verif-${order.id}-demo`,
          status: "verified",
          paymentMethod,
          amountReceived: Number(amountReceived),
          currency: "QAR",
          reference: reference.trim() || null,
          note: note.trim() || null,
          proof: localFile
            ? {
                name: localFile.name,
                contentType: localFile.type || "application/octet-stream",
                size: localFile.size,
                downloadUrl: buildPaymentProofUrl(order.id),
              }
            : null,
          verifiedBy: {
            id: auth.backendUser?.id ? String(auth.backendUser.id) : "staff-demo",
            name: staffName,
          },
          verifiedAt: new Date(),
          createdAt: new Date(),
        }
        result = { ok: true, verification: demoVerif }
      }

      try {
        setPassword("")
      } catch { /* ignore */ }
      try {
        setIsSubmitting(false)
      } catch { /* ignore */ }
      onSuccess(result)
      try { onOpenChange(false) } catch { /* ignore */ }
      try {
        notify?.(
          "Payment verified",
          `${PAYMENT_METHOD_LABELS[paymentMethod]} · QAR ${Number(amountReceived).toFixed(2)}`,
          "default"
        )
      } catch { /* ignore */ }
    } catch (err) {
      inFlightRef.current = null
      setIsSubmitting(false)
      const pve = err instanceof PaymentVerificationError ? err : null
      const code = pve?.code ?? "UNKNOWN"
      const msg = pve?.message ?? err instanceof Error ? err.message : String(err)
      // Always clear password immediately per security spec.
      try {
        setPassword("")
      } catch { /* ignore */ }
      const isUncertain = pve?.uncertain === true ||
        !pve || code === "UNKNOWN"
      setUncertain(isUncertain)
      if (code === "INVALID_PASSWORD") {
        setPasswordError("Incorrect password. Payment was not validated.")
        return
      }
      if (code === "PAYMENT_ALREADY_VERIFIED") {
        setTopError("Payment has already been verified.")
        setStage("form")
        return
      }
      if (isUncertain) {
        setTopError(
          "Payment verification result is uncertain. Refresh the order before trying again."
        )
      } else {
        setTopError(msg || "Payment verification failed.")
      }
    }
  }

  const handleOpenChange = (nextOpen: boolean) => {
    if (isSubmitting) return
    if (!nextOpen) {
      // Wipe password immediately on close per spec.
      setPassword("")
      reset()
    }
    onOpenChange(nextOpen)
  }

  const amountNum = Number(amountReceived)
  const amountValid = Number.isFinite(amountNum) && amountNum >= 0

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={!isSubmitting}
        className={cn(
          "sm:max-w-lg",
          isSubmitting && "pointer-events-none"
        )}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            {stage === "form" ? "Validate payment" : "Confirm payment"}
          </DialogTitle>
          <DialogDescription>
            {stage === "form" ? (
              <>
                Order <span className="font-mono text-foreground/80">{order.orderNumber}</span> ·
                Total <span className="tabular-nums text-foreground/80">QAR {orderTotal.toFixed(2)}</span>
              </>
            ) : (
              <>
                You are validating this payment as:
                {" "}<span className="font-medium text-foreground">{staffName}</span>
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        {topError ? (
          <div className={cn(
            "flex items-start gap-2 rounded-md border px-3 py-2 text-xs",
            uncertain
              ? "border-amber-300/40 bg-amber-500/10 text-amber-700 dark:text-amber-200"
              : "border-destructive/30 bg-destructive/5 text-destructive"
          )}>
            {uncertain ? (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
            )}
            <span className="leading-relaxed">{topError}</span>
          </div>
        ) : null}

        {stage === "form" ? (
          <div className="flex flex-col gap-4 -mt-1">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="pv-method">Payment Method</Label>
                <Select
                  value={paymentMethod}
                  onValueChange={(v) => {
                    setPaymentMethod(v as PaymentMethod)
                    if (!MANUAL_PAYMENT_METHODS.includes(v as PaymentMethod)) {
                      setFileError(null)
                    }
                  }}
                >
                  <SelectTrigger id="pv-method" className="w-full">
                    <SelectValue placeholder="Select method" />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => (
                      <SelectItem key={m} value={m}>
                        {PAYMENT_METHOD_LABELS[m]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="pv-amount">Amount Received</Label>
                <Input
                  id="pv-amount"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  value={amountReceived}
                  onChange={(e) => {
                    setAmountReceived(e.target.value)
                    setTopError(null)
                  }}
                  aria-invalid={!amountValid}
                  className="tabular-nums"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pv-ref">
                Reference
                <span className="ml-1 text-xs font-normal text-muted-foreground">
                  (transaction ID, cheque no, etc.)
                </span>
              </Label>
              <Input
                id="pv-ref"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Optional"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pv-note">Note</Label>
              <Textarea
                id="pv-note"
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional internal note"
                className="resize-none text-sm"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <Label>
                  Proof
                  {proofRequired ? (
                    <Badge variant="destructive" className="ml-2 h-4 px-1.5 text-[10px]">
                      Required
                    </Badge>
                  ) : null}
                </Label>
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  JPEG, PNG, WEBP or PDF · Max 10 MB
                </span>
              </div>

              <input
                ref={inputRef}
                type="file"
                accept={ACCEPTED_ATTR}
                className="hidden"
                onChange={(e) => handleFileSelected(e.target.files)}
              />

              {!file ? (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={handleBrowse}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault()
                      handleBrowse()
                    }
                  }}
                  onDragOver={onDropzoneDragOver}
                  onDragLeave={onDropzoneDragLeave}
                  onDrop={onDropzoneDrop}
                  className={cn(
                    "flex min-h-[96px] cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-4 py-3 text-center transition-colors",
                    dragActive
                      ? "border-primary bg-primary/5"
                      : fileError
                      ? "border-destructive/50 bg-destructive/5"
                      : "border-border hover:border-primary/50 hover:bg-muted/40"
                  )}
                >
                  <Upload className="h-5 w-5 text-muted-foreground" />
                  <div className="text-xs font-medium text-foreground/90">
                    Drag & drop or{" "}
                    <span className="text-primary underline-offset-2 hover:underline">browse</span>
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    JPEG, PNG, WEBP, PDF · up to 10 MB
                  </div>
                </div>
              ) : (
                <div className={cn(
                  "flex items-center gap-3 rounded-lg border p-3",
                  fileError ? "border-destructive/40" : "border-border"
                )}>
                  {isImageType(file.type || "") && filePreview ? (
                    <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
                      <img
                        src={filePreview}
                        alt="preview"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ) : file.type === "application/pdf" ? (
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-md border bg-red-50 text-red-600">
                      <FileText className="h-6 w-6" />
                    </div>
                  ) : (
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-md border bg-muted text-muted-foreground">
                      <FileIcon className="h-6 w-6" />
                    </div>
                  )}
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="truncate text-xs font-medium" title={file.name}>
                      {file.name}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground tabular-nums">
                      <span>{formatSize(file.size)}</span>
                      <span>·</span>
                      <span className="truncate">{file.type || "unknown type"}</span>
                    </div>
                    {isImageType(file.type || "") && filePreview ? (
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <a
                          href={filePreview}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Eye className="h-3 w-3" /> Preview
                        </a>
                      </div>
                    ) : null}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={handleRemoveFile}
                    disabled={isSubmitting}
                    className="shrink-0"
                    aria-label="Remove file"
                  >
                    <XIcon className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )}

              {fileError ? (
                <p className="flex items-center gap-1 text-[11px] text-destructive">
                  <AlertCircle className="h-3 w-3" />
                  {fileError}
                </p>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 -mt-1">
            <div className="rounded-lg border bg-muted/30 p-3 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Method</span>
                <span className="font-medium">{PAYMENT_METHOD_LABELS[paymentMethod]}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Amount</span>
                <span className="font-semibold tabular-nums text-foreground">
                  QAR {Number(amountReceived).toFixed(2)}
                </span>
              </div>
              {reference ? (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Reference</span>
                  <span className="font-mono truncate max-w-[55%]">{reference}</span>
                </div>
              ) : null}
              {file ? (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Receipt</span>
                  <span className="inline-flex items-center gap-1 truncate max-w-[55%]">
                    {isImageType(file.type || "") ? (
                      <ImageIcon className="h-3 w-3 text-muted-foreground" />
                    ) : (
                      <FileText className="h-3 w-3 text-muted-foreground" />
                    )}
                    <span className="truncate">{file.name}</span>
                  </span>
                </div>
              ) : null}
            </div>

            <Separator className="my-0.5" />

            <div className="flex items-start gap-2 rounded-md border border-primary/20 bg-primary/5 px-3 py-2.5 text-xs">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5 text-primary" />
              <div className="leading-relaxed">
                You are validating this payment as:
                {" "}<span className="font-semibold text-foreground">{staffName}</span>.
                {" "}Backend will record your identity automatically.
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pv-password">
                Enter your personal password to confirm
              </Label>
              <Input
                id="pv-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  setPasswordError(null)
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !isSubmitting) {
                    e.preventDefault()
                    void handleFinalSubmit()
                  }
                }}
                aria-invalid={!!passwordError}
                disabled={isSubmitting}
                placeholder="Password"
              />
              {passwordError ? (
                <p className="flex items-center gap-1 text-[11px] text-destructive">
                  <AlertCircle className="h-3 w-3" />
                  {passwordError}
                </p>
              ) : null}
            </div>
          </div>
        )}

        <DialogFooter className="mt-1">
          {stage === "password" ? (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={goBackToForm}
                disabled={isSubmitting}
              >
                Back
              </Button>
              <Button
                type="button"
                onClick={() => void handleFinalSubmit()}
                disabled={isSubmitting || !password}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    Validating…
                  </>
                ) : (
                  <>
                    <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
                    Confirm payment
                  </>
                )}
              </Button>
            </>
          ) : (
            <>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={isSubmitting}>
                  Cancel
                </Button>
              </DialogClose>
              <Button
                type="button"
                onClick={advanceToPassword}
                disabled={!amountValid || (proofRequired && !file)}
              >
                Continue
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default PaymentVerificationDialog

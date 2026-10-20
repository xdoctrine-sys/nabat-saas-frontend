import * as React from "react"
import {
  CreditCard,
  CheckCircle2,
  Clock,
  User,
  FileText,
  ShieldCheck,
  Download,
  ExternalLink,
  AlertCircle,
  Banknote,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { cn } from "@/lib/utils"
import type {
  DemoOrderDetail,
  OrderPaymentVerification,
  PaymentMethod,
  PaymentStatus,
} from "@/data/demo-orders"
import {
  PAYMENT_METHOD_LABELS,
} from "@/data/demo-orders"
import { useAuth } from "@/hooks/AuthContext"
import { buildPaymentProofUrl, isPaymentVerificationApproved } from "@/services/api/orders"
import { USE_BACKEND_API } from "@/services/api/client"

export interface OrderPaymentSectionProps {
  order: DemoOrderDetail
  orderTotal: number
  onValidate: () => void
  className?: string
}

function formatAmount(n: number, currency = "QAR"): string {
  return `${currency} ${n.toFixed(2)}`
}

function formatDateLong(d: Date | null | undefined): string {
  if (!d) return "—"
  try {
    const months = [
      "Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ]
    const hh = d.getHours() % 12 === 0 ? 12 : d.getHours() % 12
    const mm = d.getMinutes().toString().padStart(2, "0")
    const ap = d.getHours() >= 12 ? "PM" : "AM"
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}, ${hh}:${mm} ${ap}`
  } catch {
    return "—"
  }
}

function methodLabel(m: PaymentMethod | string | null | undefined): string {
  if (!m) return "—"
  return (PAYMENT_METHOD_LABELS as Record<string, string>)[m] ?? String(m)
}

export function paymentStatusMeta(
  s: PaymentStatus | null | undefined
): { label: string; variant: "default" | "secondary" | "outline" | "destructive"; icon: React.ReactNode } {
  if (s === "verified") {
    return { label: "Paid", variant: "default", icon: <CheckCircle2 className="h-3.5 w-3.5" /> }
  }
  if (s === "paid") {
    return { label: "Paid", variant: "default", icon: <CheckCircle2 className="h-3.5 w-3.5" /> }
  }
  if (s === "partially_paid") {
    return { label: "Partially paid", variant: "secondary", icon: <Clock className="h-3.5 w-3.5" /> }
  }
  if (s === "pending") {
    return { label: "Pending", variant: "secondary", icon: <Clock className="h-3.5 w-3.5" /> }
  }
  return { label: "Unpaid", variant: "outline", icon: <AlertCircle className="h-3.5 w-3.5" /> }
}

function verificationMeta(
  verification: OrderPaymentVerification | null
): { label: "Verified" | "Not verified" | "Pending"; variant: "default" | "secondary" | "outline"; icon: React.ReactNode } {
  if (isPaymentVerificationApproved(verification)) {
    return { label: "Verified", variant: "default", icon: <ShieldCheck className="h-3.5 w-3.5" /> }
  }
  if (verification) {
    const s = String(verification.status ?? "").toLowerCase()
    if (s === "pending" || s === "submitted" || s === "review") {
      return { label: "Pending", variant: "secondary", icon: <Clock className="h-3.5 w-3.5" /> }
    }
  }
  return { label: "Not verified", variant: "outline", icon: <AlertCircle className="h-3.5 w-3.5" /> }
}

function Row({ label, value, icon, accent }: { label: string; value: React.ReactNode; icon?: React.ReactNode; accent?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2">
      <div className="flex items-center gap-2 min-w-0">
        {icon ? (
          <span className="flex h-4 w-4 shrink-0 items-center justify-center text-sidebar-foreground/50">
            {icon}
          </span>
        ) : null}
        <span className="text-xs font-medium text-sidebar-foreground/60 whitespace-nowrap">{label}</span>
      </div>
      <div
        className={cn(
          "text-right text-sm tabular-nums min-w-0 truncate max-w-[60%]",
          accent && "font-semibold text-primary"
        )}
      >
        {value}
      </div>
    </div>
  )
}

export function OrderPaymentSection({
  order,
  orderTotal,
  onValidate,
  className,
}: OrderPaymentSectionProps) {
  const auth = useAuth()
  const currentStaffName = auth.user?.name ?? auth.backendUser?.fullName ?? "Staff"
  const verification = order.paymentVerification ?? null
  const verificationApproved = isPaymentVerificationApproved(verification)
  const payStatus = paymentStatusMeta(order.paymentStatus)
  const verStatus = verificationMeta(verification)
  const methodFromVerif = verification?.paymentMethod
  const method = methodFromVerif ?? order.paymentMethod ?? null
  const creator = order.createdBy
  const verifier = verification?.verifiedBy ?? order.paymentVerifiedBy ?? null
  const verifiedAt = verification?.verifiedAt ?? order.paymentVerifiedAt ?? null
  const amountReceived = verification?.amountReceived ?? null
  const reference = verification?.reference ?? null
  const proof = verification?.proof ?? null
  const note = verification?.note ?? null
  const canValidate = !verificationApproved
  const methodForCopy = method || "cash"

  const proofDownloadUrl = React.useMemo((): string | null => {
    if (!proof) return null
    if (proof.downloadUrl && /^https?:\/\//.test(proof.downloadUrl)) {
      return proof.downloadUrl
    }
    if (USE_BACKEND_API) {
      return buildPaymentProofUrl(order.id)
    }
    return proof.downloadUrl || null
  }, [proof, order.id])

  const handleViewProof = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!proofDownloadUrl) return
    window.open(proofDownloadUrl, "_blank", "noopener,noreferrer")
  }

  return (
    <section className={cn("space-y-0 p-0 sm:p-0", className)}>
      <div className="flex items-center gap-2 border-y border-sidebar-border bg-sidebar-accent/70 px-4 py-3 sm:px-6">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-sidebar text-sidebar-foreground">
          <CreditCard className="h-3.5 w-3.5" />
        </div>
        <h3 className="text-sm font-semibold">Payment</h3>
        <Badge variant={payStatus.variant} className="ml-auto shrink-0">
          <span className="inline-flex items-center gap-1">
            {payStatus.icon}
            {payStatus.label}
          </span>
        </Badge>
      </div>
      <div className="space-y-0 p-4 sm:p-6">
        <div className="space-y-0 divide-y divide-sidebar-border/60">
          <Row
            label="Payment status"
            value={
              <Badge variant={payStatus.variant}>
                <span className="inline-flex items-center gap-1">
                  {payStatus.icon}
                  {payStatus.label}
                </span>
              </Badge>
            }
          />
          <Row
            label="Verification"
            value={
              <Badge variant={verStatus.variant} className="!text-[11px]">
                <span className="inline-flex items-center gap-1">
                  {verStatus.icon}
                  {verStatus.label}
                </span>
              </Badge>
            }
          />
          <Row
            label="Order total"
            value={formatAmount(orderTotal)}
          />
          <Row
            label="Payment method"
            value={
              <span className="inline-flex items-center gap-1.5">
                {method ? <Banknote className="h-3 w-3 text-sidebar-foreground/50" /> : null}
                {methodLabel(method)}
              </span>
            }
          />
          {amountReceived != null ? (
            <Row
              label="Paid amount"
              value={formatAmount(amountReceived, verification?.currency ?? "QAR")}
              accent={verificationApproved}
            />
          ) : null}
          {reference ? (
            <Row
              label="Reference"
              value={
                <span className="font-mono text-xs text-sidebar-foreground/80">
                  {reference}
                </span>
              }
            />
          ) : null}
          {note ? (
            <Row
              label="Note"
              value={<span className="text-xs text-sidebar-foreground/80 text-right">{note}</span>}
            />
          ) : null}
          <Separator className="bg-sidebar-border/50 my-1" />
          <Row
            label="Created by"
            value={
              <span className="inline-flex items-center gap-1.5">
                <User className="h-3 w-3 text-sidebar-foreground/50" />
                {creator?.name ?? "—"}
              </span>
            }
          />
          <Row
            label="Verified by"
            value={
              verificationApproved && verifier ? (
                <span className="inline-flex items-center gap-1.5 text-primary">
                  <ShieldCheck className="h-3 w-3" />
                  {verifier.name}
                </span>
              ) : (
                <span className="text-sidebar-foreground/40">—</span>
              )
            }
          />
          <Row
            label="Verified at"
            value={
              <span className={cn("text-xs", verificationApproved ? "text-sidebar-foreground/80" : "text-sidebar-foreground/40")}>
                {verifiedAt ? formatDateLong(verifiedAt) : "—"}
              </span>
            }
          />
          {proof ? (
            <div className="flex items-start justify-between gap-3 py-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="flex h-4 w-4 shrink-0 items-center justify-center text-sidebar-foreground/50">
                  <FileText className="h-3.5 w-3.5" />
                </span>
                <span className="text-xs font-medium text-sidebar-foreground/60 whitespace-nowrap">
                  Receipt
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleViewProof}
                className="h-7 shrink-0 px-2 text-[11px]"
              >
                {proof.contentType?.startsWith("image/") ? (
                  <ExternalLink className="mr-1 h-3 w-3" />
                ) : (
                  <Download className="mr-1 h-3 w-3" />
                )}
                View receipt
              </Button>
            </div>
          ) : null}
        </div>

        {verificationApproved && verifier ? (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2.5 text-xs">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <span className="font-medium text-primary">Payment verified</span>
              <span className="text-sidebar-foreground/60"> · {verifier.name}</span>
            </div>
          </div>
        ) : canValidate ? (
          <div className="mt-4">
            <Button
              type="button"
              onClick={onValidate}
              className="w-full h-9 text-xs"
            >
              <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
              Validate payment
            </Button>
            <p className="mt-2 text-[11px] text-sidebar-foreground/50 leading-relaxed">
              Manual payment ({methodLabel(method || methodForCopy)}). Staff confirmation and
              personal password are required before this payment is marked verified.
              Validated as:{" "}
              <span className="font-medium text-sidebar-foreground/80">
                {currentStaffName}
              </span>
              .
            </p>
          </div>
        ) : null}
      </div>
    </section>
  )
}

export default OrderPaymentSection

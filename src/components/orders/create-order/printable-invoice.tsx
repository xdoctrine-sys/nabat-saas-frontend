import * as React from "react"
import { formatQAR } from "@/data/demo-products"
import type { CreatedOrder } from "@/services/demo-orders-create"
import { formatOrderDate } from "@/services/demo-orders-create"

interface PrintableInvoiceProps {
  order: CreatedOrder
  open: boolean
  onAfterRender?: () => void
}

export function PrintableInvoice({
  order,
  open,
  onAfterRender,
}: PrintableInvoiceProps) {
  React.useEffect(() => {
    if (!open) return
    const t = window.setTimeout(() => {
      onAfterRender?.()
    }, 120)
    return () => window.clearTimeout(t)
  }, [open, onAfterRender])

  if (!open) return null

  return (
    <div
      data-printable-invoice="true"
      aria-hidden={false}
      className="printable-invoice fixed -left-[99999px] top-0 block w-[210mm] min-h-[297mm] bg-white p-[14mm] text-black font-sans text-[12px] leading-snug text-left text-foreground"
      style={{ color: "#111" }}
    >
      <header className="mb-6">
        <div className="flex items-start justify-between">
          <div>
            <div
              className="text-[22px] font-bold tracking-widest"
              style={{ color: "oklch(0.527 0.154 150.069)" }}
            >
              NABAT
            </div>
            <div className="mt-1 text-[12px] font-semibold uppercase tracking-wide text-gray-600">
              Order Invoice
            </div>
          </div>
          <div className="text-right text-[11px] text-gray-600">
            <div className="mb-0.5">
              <span className="font-semibold text-gray-800">Order:</span>{" "}
              {order.orderNumber}
            </div>
            <div>
              <span className="font-semibold text-gray-800">Date:</span>{" "}
              {formatOrderDate(order.createdAt)}
            </div>
          </div>
        </div>
      </header>

      <section className="mb-6 border border-gray-300 rounded-md p-4">
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-gray-600">
          Customer
        </div>
        <div className="text-[12px] text-gray-900">
          <div className="font-medium">{order.customerName}</div>
          <div className="mt-0.5">{order.mobileNumber}</div>
        </div>
      </section>

      <table className="mb-6 w-full border-collapse text-[12px]">
        <thead>
          <tr className="bg-gray-50">
            <th className="border border-gray-300 px-2 py-1.5 text-left text-[11px] font-semibold text-gray-700 w-[36%]">
              Product
            </th>
            <th className="border border-gray-300 px-2 py-1.5 text-right text-[11px] font-semibold text-gray-700 w-[10%]">
              Qty
            </th>
            <th className="border border-gray-300 px-2 py-1.5 text-right text-[11px] font-semibold text-gray-700 w-[20%]">
              Unit Price
            </th>
            <th className="border border-gray-300 px-2 py-1.5 text-right text-[11px] font-semibold text-gray-700 w-[14%]">
              Add-on
            </th>
            <th className="border border-gray-300 px-2 py-1.5 text-right text-[11px] font-semibold text-gray-700 w-[20%]">
              Line Total
            </th>
          </tr>
        </thead>
        <tbody>
          {order.lines.map((l) => (
            <tr key={l.productId + "-" + l.quantity}>
              <td className="border border-gray-300 px-2 py-1.5 align-top">
                <div className="font-medium text-gray-900">{l.productName}</div>
                {l.addons.map((a) => (
                  <div key={a.productId} className="mt-0.5 text-[11px] text-gray-600">
                    + {a.productName}
                  </div>
                ))}
              </td>
              <td className="border border-gray-300 px-2 py-1.5 text-right tabular-nums text-gray-900">
                {l.quantity}
              </td>
              <td className="border border-gray-300 px-2 py-1.5 text-right tabular-nums text-gray-900">
                {formatQAR(l.unitPrice)}
              </td>
              <td className="border border-gray-300 px-2 py-1.5 text-right tabular-nums text-gray-900 align-top">
                {l.addons.length > 0 ? (
                  <div className="flex flex-col gap-0.5">
                    {l.addons.map((a) => (
                      <div key={a.productId}>{formatQAR(a.price * l.quantity)}</div>
                    ))}
                  </div>
                ) : "—"}
              </td>
              <td className="border border-gray-300 px-2 py-1.5 text-right tabular-nums font-semibold text-gray-900">
                {formatQAR(l.lineTotal)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <section className="w-[42%] ml-auto border border-gray-300 rounded-md p-3 text-[12px]">
        <div className="flex items-center justify-between py-1 border-b border-gray-200">
          <span className="text-gray-700">Subtotal</span>
          <span className="tabular-nums text-gray-900 font-medium">
            {formatQAR(order.subtotal)}
          </span>
        </div>
        {order.discountPercentage > 0 ? (
          <>
            <div className="flex items-center justify-between py-1 border-b border-gray-200">
              <span className="text-gray-700">Discount</span>
              <span className="tabular-nums text-gray-900 font-medium">
                {order.discountPercentage}%
              </span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-gray-200">
              <span className="text-gray-700">Discount Amount</span>
              <span className="tabular-nums font-semibold" style={{ color: "oklch(0.527 0.154 150.069)" }}>
                - {formatQAR(order.discountAmount)}
              </span>
            </div>
          </>
        ) : null}
        <div className="mt-2 flex items-center justify-between pt-2 border-t-2 border-gray-900">
          <span className="text-[13px] font-bold uppercase tracking-wide text-gray-900">
            Total
          </span>
          <span
            className="text-[15px] font-bold tabular-nums"
            style={{ color: "oklch(0.527 0.154 150.069)" }}
          >
            {formatQAR(order.total)}
          </span>
        </div>
      </section>

      <footer className="mt-10 pt-4 border-t border-dashed border-gray-400 text-[10px] text-gray-500 text-center">
        Thank you for choosing NABAT.
      </footer>
    </div>
  )
}

import * as React from "react"
import { AlertTriangle, Plus, RefreshCcw } from "lucide-react"
import { useNavigate, useParams } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
} from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import {
  DATE_RANGES,
  demoOrders as defaultDemoOrders,
  ORDER_STATUSES,
} from "@/data/demo-orders"
import type { DateRange, DemoOrder, OrderStatus } from "@/data/demo-orders"
import { OrderListItem } from "@/components/orders/order-list-item"
import { CreateOrderWizard } from "@/components/orders/create-order/create-order-wizard"
import { OrderSuccessDialog } from "@/components/orders/create-order/order-success-dialog"
import type { CreatedOrder } from "@/services/demo-orders-create"
import type { CreateOrderBackendResult } from "@/services/api/orders"
// Exigence #4: jsPDF / generateInvoicePdf local frontend generator remplacé par backend PDF officiel.
// Conserver import legacy seulement si USE_BACKEND_API=false (fallback demo build local).
import {
  generateInvoicePdf as _legacyGenerateInvoicePdf,
  printInvoicePdf as _legacyPrintInvoicePdf,
  downloadInvoicePdf as _legacyDownloadInvoicePdf,
  type InvoicePdfResult,
} from "@/services/invoice-pdf"
import {
  shareInvoice,
  buildShareMessage,
  openWhatsAppWithMessage,
} from "@/services/share-invoice"
import { OrdersWorkspaceContext } from "@/contexts/orders-workspace"
import { fetchOrdersList } from "@/services/api/orders"
import { USE_BACKEND_API } from "@/services/api/client"
import {
  buildBackendOrderInvoiceUrl,
  openBackendInvoiceInNewTab,
} from "@/services/api/invoice-settings"

interface MinimalToast {
  toast: (opts: {
    variant?: "default" | "destructive"
    title?: string
    description?: string
    duration?: number
  }) => void
}

function useFallbackToast(): MinimalToast {
  const toast = React.useCallback<MinimalToast["toast"]>((opts) => {
    const line = [opts.title, opts.description].filter(Boolean).join(" — ")
    if (opts.variant === "destructive") {
      console.error("[toast:error]", line)
    } else {
      console.info("[toast]", line)
    }
  }, [])
  return React.useMemo(() => ({ toast }), [toast])
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

function matchesDateRange(order: DemoOrder, range: DateRange, today: Date): boolean {
  switch (range) {
    case "all":
      return true
    case "today":
      return isSameDay(order.createdAt, today)
    case "yesterday": {
      const yesterday = new Date(today)
      yesterday.setDate(yesterday.getDate() - 1)
      return isSameDay(order.createdAt, yesterday)
    }
    case "7d": {
      const sevenAgo = new Date(today)
      sevenAgo.setDate(sevenAgo.getDate() - 7)
      return order.createdAt >= sevenAgo
    }
  }
}

function matchesSearch(order: DemoOrder, q: string): boolean {
  const needle = q.trim().toLowerCase()
  if (!needle) return true
  return (
    order.orderNumber.toLowerCase().includes(needle) ||
    order.customerName.toLowerCase().includes(needle) ||
    order.customerPhone.includes(needle.replace(/\s+/g, ""))
  )
}

export function RecentOrders({
  selectedId: selectedIdIn,
  onSelectOrder,
}: {
  selectedId?: string | null
  onSelectOrder?: (order: DemoOrder) => void
}) {
  const workspace = React.useContext(OrdersWorkspaceContext)
  const toast = useFallbackToast()
  const navigate = useNavigate()
  const { orderId: orderIdFromUrl } = useParams<{ orderId?: string }>()
  const today = React.useMemo(() => new Date(), [])
  const [query, setQuery] = React.useState("")
  const [dateRange, setDateRange] = React.useState<DateRange>("all")
  const [status, setStatus] = React.useState<"all" | OrderStatus>("all")
  const [selectedIdInner, setSelectedId] = React.useState<string | null>(orderIdFromUrl ?? null)
  const selectedId = selectedIdIn ?? workspace?.selectedOrderId ?? selectedIdInner
  const [openCreate, setOpenCreate] = React.useState(false)
  const [successOpen, setSuccessOpen] = React.useState(false)
  const [createdOrder, setCreatedOrder] = React.useState<CreatedOrder | null>(null)
  const invoiceFileRef = React.useRef<InvoicePdfResult | null>(null)
  const [_uiBusy, setUiBusy] = React.useState(false)
  void _uiBusy

  const [orders, setOrders] = React.useState<DemoOrder[]>(defaultDemoOrders)
  const [ordersLoading, setOrdersLoading] = React.useState<boolean>(USE_BACKEND_API)
  const [ordersError, setOrdersError] = React.useState<string | null>(null)
  const [reloadNonce, setReloadNonce] = React.useState<number>(0)
  const createOrderPendingRef = React.useRef(false)

  const loadOrders = React.useCallback(async (opts?: { signal?: AbortSignal; notifyErr?: boolean }) => {
    if (!USE_BACKEND_API) {
      setOrders(defaultDemoOrders)
      setOrdersLoading(false)
      setOrdersError(null)
      return
    }
    setOrdersLoading(true)
    setOrdersError(null)
    try {
      const list = await fetchOrdersList({ page: 1, page_size: 50 }, (title, message, variant) => {
        if (variant === "destructive" && opts?.notifyErr !== false) {
          try {
            toast.toast({
              variant: "destructive",
              title,
              description: message,
            })
          } catch {
            void 0
          }
        }
      })
      if (opts?.signal?.aborted) return
      setOrders(Array.isArray(list) ? list : [])
      setOrdersError(null)
    } catch (err) {
      const aborted = (err as any)?.name === "AbortError" || opts?.signal?.aborted
      if (aborted) return
      const msg = err instanceof Error ? err.message : String(err)
      setOrdersError(msg)
      setOrders([])
      if (opts?.notifyErr) {
        try {
          toast.toast({
            variant: "destructive",
            title: "Unable to load orders",
            description: msg,
          })
        } catch {
          void 0
        }
      }
    } finally {
      if (!opts?.signal?.aborted) setOrdersLoading(false)
    }
  }, [toast])

  React.useEffect(() => {
    let controller: AbortController | null = new AbortController()
    void loadOrders({ signal: controller.signal })
    return () => {
      controller?.abort()
      controller = null
    }
  }, [reloadNonce, loadOrders])

  const orderIdFromUrlRef = React.useRef<string | null | undefined>(null)
  React.useEffect(() => {
    orderIdFromUrlRef.current = orderIdFromUrl
    if (!orderIdFromUrl || !workspace) return
    try {
      console.info("[RecentOrdersRouteEffect]", { orderIdFromUrl })
    } catch {
      void 0
    }
    const exists = orders.some((o) => String(o.id) === String(orderIdFromUrl))
    if (!exists) {
      workspace.ensurePlaceholder(orderIdFromUrl)
    }
    setSelectedId(orderIdFromUrl)
  }, [orderIdFromUrl, workspace])

  const retryLoadOrders = React.useCallback(() => {
    setReloadNonce((n) => (n + 1) & 0xffff)
  }, [])

  const getOrGenerateInvoice = React.useCallback(
    async (order: CreatedOrder): Promise<InvoicePdfResult> => {
      // Exigence #4: En USE_BACKEND_API=true → pas de génération PDF côté frontend;
      //   on n'a plus besoin de blob invoice local pour Print/Download.
      // Si USE_BACKEND_API=false → fallback legacy jsPDF (mode demo/local).
      if (USE_BACKEND_API) {
        // Retourner un stub minimal — Print/Download utiliseront le backend URL directement.
        return {
          file: new File([""], `${order.orderNumber}-invoice.pdf`, { type: "application/pdf" }),
          url: buildBackendOrderInvoiceUrl(order.id ?? order.orderNumber, {
            useOrderNumber: typeof order.id === "undefined" || String(order.id).length === 0,
          }),
        }
      }
      const cached = invoiceFileRef.current
      if (cached && cached.file.name.includes(order.orderNumber)) {
        return cached
      }
      const result = await _legacyGenerateInvoicePdf(order)
      invoiceFileRef.current = result
      return result
    },
    []
  )

  const handlePrintInvoice = React.useCallback(async () => {
    if (!createdOrder) return
    try {
      setUiBusy(true)
      if (USE_BACKEND_API) {
        // Exigence #6: Pas de génération locale, ouvre backend PDF officiel.
        const url = buildBackendOrderInvoiceUrl(createdOrder.id ?? createdOrder.orderNumber, {
          useOrderNumber:
            typeof createdOrder.id === "undefined" || String(createdOrder.id).length === 0,
        })
        // Impossible de "print" via JS cross-origin depuis iframe (browser CORS).
        // → Ouvrir backend PDF dans nouvel onglet (utilisateur clique print de son côté)
        openBackendInvoiceInNewTab(url)
      } else {
        const invoice = await getOrGenerateInvoice(createdOrder)
        _legacyPrintInvoicePdf(invoice.file)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      console.error("[print-invoice] failed", msg)
    } finally {
      setUiBusy(false)
    }
  }, [createdOrder, getOrGenerateInvoice])

  const handleShareInvoice = React.useCallback(async () => {
    if (!createdOrder) return
    try {
      setUiBusy(true)
      // shareInvoice() a besoin d'un File PDF — impossible à récupérer cross-origin
      // depuis backend Django (/erp/orders/<id>/invoice.pdf credentials:include blob).
      // Si USE_BACKEND_API=true → fallback: partager l'URL backend du PDF + message.
      if (USE_BACKEND_API) {
        const pdfUrl = buildBackendOrderInvoiceUrl(
          createdOrder.id ?? createdOrder.orderNumber,
          {
            useOrderNumber:
              typeof createdOrder.id === "undefined" || String(createdOrder.id).length === 0,
          }
        )
        const msg = buildShareMessage(createdOrder)
        openWhatsAppWithMessage(msg + "\n\nPDF: " + pdfUrl)
      } else {
        const invoice = await getOrGenerateInvoice(createdOrder)
        await shareInvoice({ order: createdOrder, pdfFile: invoice.file })
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      console.error("[share-invoice] failed", msg)
    } finally {
      setUiBusy(false)
    }
  }, [createdOrder, getOrGenerateInvoice])

  const handleWhatsApp = React.useCallback(() => {
    if (!createdOrder) return
    try {
      openWhatsAppWithMessage(buildShareMessage(createdOrder))
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      console.error("[whatsapp] failed", msg)
    }
  }, [createdOrder])

  const handleDownloadPdf = React.useCallback(async () => {
    if (!createdOrder) return
    try {
      setUiBusy(true)
      if (USE_BACKEND_API) {
        // Exigence #6: Ouvrir URL backend officielle (download se fait nativement
        // dans l'onglet si le serveur renvoie Content-Disposition: attachment / inline).
        const url = buildBackendOrderInvoiceUrl(createdOrder.id ?? createdOrder.orderNumber, {
          useOrderNumber:
            typeof createdOrder.id === "undefined" || String(createdOrder.id).length === 0,
        })
        openBackendInvoiceInNewTab(url)
      } else {
        const invoice = await getOrGenerateInvoice(createdOrder)
        _legacyDownloadInvoicePdf(invoice.file)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      console.error("[download-pdf] failed", msg)
    } finally {
      setUiBusy(false)
    }
  }, [createdOrder, getOrGenerateInvoice])

  const handleCloseSuccess = React.useCallback(() => {
    setSuccessOpen(false)
    setCreatedOrder(null)
    invoiceFileRef.current = null
    setOpenCreate(false)
  }, [])

  const filtered = React.useMemo(() => {
    return orders
      .filter((o) => matchesSearch(o, query))
      .filter((o) => matchesDateRange(o, dateRange, today))
      .filter((o) => (status === "all" ? true : o.status === status))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
  }, [orders, query, dateRange, status, today])

  const handleSelect = (order: DemoOrder) => {
    setSelectedId(order.id)
    onSelectOrder?.(order)
    try {
      console.info("[RecentOrdersNavigate]", order.id)
    } catch {
      void 0
    }
    try {
      navigate(`/orders/${encodeURIComponent(String(order.id))}`, { replace: false })
    } catch {
      void 0
    }
  }

  const statusOptions = React.useMemo(
    () => [
      { value: "all" as const, label: "All Status" },
      ...ORDER_STATUSES.map((s) => ({ value: s, label: s })),
    ],
    []
  )

  return (
    <div className="flex h-full w-full flex-col">
      <div className="flex flex-col gap-3.5 border-b p-4">
        <div className="flex w-full items-center justify-between">
          <div className="text-base font-medium text-foreground">Recent Orders</div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => setOpenCreate(true)}
            aria-label="Create new order"
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>
        <Input
          placeholder="Search orders..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search orders"
        />
        <div className="grid grid-cols-2 gap-2">
          <Select value={dateRange} onValueChange={(v) => setDateRange(v as DateRange)}>
            <SelectTrigger className="h-9 px-3 text-xs">
              <SelectValue placeholder="All Orders" />
            </SelectTrigger>
            <SelectContent
              position="popper"
              className="z-[100] bg-white text-neutral-900 dark:bg-neutral-900 dark:text-neutral-100"
            >
              {DATE_RANGES.map((r) => (
                <SelectItem key={r.value} value={r.value} className="text-xs">
                  {r.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={status}
            onValueChange={(v) => setStatus(v as "all" | OrderStatus)}
          >
            <SelectTrigger className="h-9 px-3 text-xs">
              <SelectValue placeholder="All Status" />
            </SelectTrigger>
            <SelectContent
              position="popper"
              className="z-[100] bg-white text-neutral-900 dark:bg-neutral-900 dark:text-neutral-100"
            >
              {statusOptions.map((s) => (
                <SelectItem key={s.value} value={s.value} className="text-xs">
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <ScrollArea className="flex-1 min-h-0">
        {ordersError && (
          <div className="flex items-start gap-2 border-b bg-amber-500/10 px-4 py-2 text-[11px] text-amber-700 dark:text-amber-300">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span>Unable to load orders: {ordersError} — Showing demo fallback.</span>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-6 w-6 shrink-0"
              onClick={retryLoadOrders}
              aria-label="Retry load orders"
            >
              <RefreshCcw className="h-3 w-3" />
            </Button>
          </div>
        )}
        {ordersLoading ? (
          <div className="flex flex-col gap-3 px-4 py-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex flex-col gap-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-4 py-10 text-center text-xs text-muted-foreground">
            <span>No orders match the current filters.</span>
            <span>Try adjusting the search or filters.</span>
          </div>
        ) : (
          <div className="flex flex-col">
            {filtered.map((order) => (
              <OrderListItem
                key={order.id}
                order={order}
                selected={selectedId === order.id}
                onSelect={handleSelect}
              />
            ))}
          </div>
        )}
      </ScrollArea>

      <Dialog open={openCreate} onOpenChange={setOpenCreate}>
        <DialogContent
          showCloseButton={false}
          className={cn(
            "fixed inset-0 z-[60] m-0 !flex h-screen w-screen !max-w-none max-h-none flex-col !translate-x-0 !translate-y-0 !rounded-none !border-0 !bg-background !text-foreground !p-0 shadow-none",
            "sm:!left-0 sm:!top-0 sm:!right-0 sm:!bottom-0 sm:!m-0 sm:!max-w-none sm:!max-h-none sm:!translate-x-0 sm:!translate-y-0 sm:!rounded-none sm:!p-0 sm:!border-0 sm:!h-screen sm:!w-screen sm:!bg-background sm:!text-foreground",
            "!bg-background !text-foreground"
          )}
          onInteractOutside={(e) => {
            e.preventDefault()
          }}
          onOpenAutoFocus={(e) => {
            e.preventDefault()
          }}
          style={{ backgroundColor: "var(--background)", color: "var(--foreground)" }}
        >
          <CreateOrderWizard
            onClose={() => setOpenCreate(false)}
            onOrderCreated={async (o, backendRes) => {
              setCreatedOrder(o)
              setSuccessOpen(true)
              if (USE_BACKEND_API) {
                const targetId = backendRes?.orderId
                  ? String(backendRes.orderId)
                  : null
                try {
                  toast.toast({
                    title: "Order created",
                    description: `Order ${o.orderNumber} has been created successfully.`,
                  })
                } catch {
                  void 0
                }
                try {
                  setOpenCreate(false)
                } catch {
                  void 0
                }
                // Force refresh list, then go to the new order detail
                try {
                  await loadOrders({ notifyErr: false })
                } catch (err) {
                  console.warn("[create-order] refresh list failed", err)
                }
                if (targetId) {
                  try {
                    setSelectedId(targetId)
                  } catch {
                    void 0
                  }
                  try {
                    console.info("[WorkspaceLoadDetail] after create force", targetId)
                  } catch {
                    void 0
                  }
                  try {
                    workspace?.selectOrderById(targetId, true)
                  } catch {
                    void 0
                  }
                  try {
                    navigate(`/orders/${encodeURIComponent(targetId)}`, { replace: false })
                  } catch {
                    void 0
                  }
                }
              }
            }}
          />
        </DialogContent>
      </Dialog>

      <OrderSuccessDialog
        open={successOpen}
        order={createdOrder}
        onPrint={() => {
          void handlePrintInvoice()
        }}
        onShare={() => {
          void handleShareInvoice()
        }}
        onWhatsApp={handleWhatsApp}
        onDownloadPdf={() => {
          void handleDownloadPdf()
        }}
        onClose={handleCloseSuccess}
      />
    </div>
  )
}

export { RecentOrders as RecentOrdersSidebar }

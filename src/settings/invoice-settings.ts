export type InvoicePaperSize = "A4" | "80mm"

export interface InvoiceSettings {
  companyName: string
  companyNameArabic: string
  logoDataUrl?: string | null | undefined
  address: string
  phone: string
  email: string
  website: string

  invoiceTitle: string
  invoicePrefix: string

  showLogo: boolean
  showCustomerMobile: boolean
  showDeliveryAddress: boolean
  showDiscount: boolean
  showOrderDate: boolean
  showOrderNumber: boolean

  footerText: string
  footerTextArabic: string

  primaryColor: string

  paperSize: InvoicePaperSize
}

const STORAGE_KEY = "nabat.settings.invoice.v1"

export const DEFAULT_INVOICE_SETTINGS: InvoiceSettings = {
  companyName: "NABAT",
  companyNameArabic: "نبات",
  logoDataUrl: null,
  address: "",
  phone: "",
  email: "",
  // Exigence #8/#10: production-safe fallback réel — PAS nabat.example en fallback.
  // Si endpoint backend GET /saas/settings/invoice/ est 404, ce site réel est affiché.
  website: "https://nabat.online",
  invoiceTitle: "Invoice",
  invoicePrefix: "NB-",
  showLogo: true,
  showCustomerMobile: true,
  showDeliveryAddress: true,
  showDiscount: true,
  showOrderDate: true,
  showOrderNumber: true,
  footerText: "Thank you for your order.",
  footerTextArabic: "شكراً لطلبك.",
  primaryColor: "#1E784B",
  paperSize: "A4",
}

function safeParse(raw: string | null): InvoiceSettings | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<InvoiceSettings>
    if (!parsed || typeof parsed !== "object") return null
    return { ...DEFAULT_INVOICE_SETTINGS, ...parsed }
  } catch {
    return null
  }
}

export function getInvoiceSettings(): InvoiceSettings {
  if (typeof window === "undefined") return { ...DEFAULT_INVOICE_SETTINGS }
  const fromStorage = safeParse(window.localStorage.getItem(STORAGE_KEY))
  return fromStorage ?? { ...DEFAULT_INVOICE_SETTINGS }
}

export function updateInvoiceSettings(
  patch: Partial<InvoiceSettings>
): InvoiceSettings {
  const current = getInvoiceSettings()
  const next: InvoiceSettings = { ...current, ...patch }
  if (typeof window !== "undefined") {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  }
  return next
}

export function resetInvoiceSettings(): InvoiceSettings {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(STORAGE_KEY)
  }
  return { ...DEFAULT_INVOICE_SETTINGS }
}

export function getInvoiceSettingsForAudit() {
  return {
    keys: Object.keys(DEFAULT_INVOICE_SETTINGS) as Array<keyof InvoiceSettings>,
    storage: typeof window !== "undefined" ? "localStorage" : "memory",
    path: "/settings/invoice",
  }
}

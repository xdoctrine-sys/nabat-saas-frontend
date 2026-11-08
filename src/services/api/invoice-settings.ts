import {
  apiFetch,
  API_BASE_URL,
  USE_BACKEND_API,
  USE_DEMO_AUTH,
  buildUrl,
  type ApiRequestOptions,
} from "./client"
import type { InvoiceSettings, InvoicePaperSize } from "@/settings/invoice-settings"

/* =========================================================
   Backend raw types — snake_case (Django model / endpoint)
   ======================================================*/

export interface SaasInvoiceSettingsRaw {
  company_name?: string | null
  company_name_ar?: string | null
  address?: string | null
  phone?: string | null
  email?: string | null
  website?: string | null
  logo_url?: string | null
  invoice_title?: string | null
  invoice_prefix?: string | null
  footer_en?: string | null
  footer_ar?: string | null
  paper_size?: string | null
  primary_color?: string | null
  show_logo?: boolean | null
  show_customer_mobile?: boolean | null
  show_delivery_address?: boolean | null
  show_discount?: boolean | null
  show_order_date?: boolean | null
  show_order_number?: boolean | null
}

interface MappedInvoiceSettings {
  settings: InvoiceSettings
  logoUrl: string | null
}

/**
 * Retourne TRUE si une des valeurs backend contient des démos interdites.
 * (nabat.example, hello@, +974 5000 0000).
 */
export function hasBackendDemoValues(settings: InvoiceSettings): boolean {
  const concat = [
    settings.companyName,
    settings.companyNameArabic,
    settings.address,
    settings.phone,
    settings.email,
    settings.website,
    settings.invoiceTitle,
    settings.invoicePrefix,
    settings.footerText,
    settings.footerTextArabic,
  ]
    .filter(Boolean)
    .join("\n")
  return (
    concat.includes("nabat.example") ||
    concat.includes("hello@") ||
    concat.includes("+974 5000 0000") ||
    /\.example(\b|$)/.test(concat)
  )
}

function paperSizeFromRaw(v: string | null | undefined): InvoicePaperSize {
  if (v === "80mm") return "80mm"
  return "A4"
}

export function mapInvoiceRawToUi(
  raw: SaasInvoiceSettingsRaw | null | undefined,
  fallback: InvoiceSettings
): MappedInvoiceSettings {
  const r = raw ?? ({} as SaasInvoiceSettingsRaw)
  const settings: InvoiceSettings = {
    companyName: typeof r.company_name === "string" && r.company_name.trim().length > 0
      ? r.company_name.trim()
      : fallback.companyName,
    companyNameArabic: typeof r.company_name_ar === "string" && r.company_name_ar.trim().length > 0
      ? r.company_name_ar.trim()
      : fallback.companyNameArabic,
    address: typeof r.address === "string" && r.address.trim().length > 0
      ? r.address.trim()
      : fallback.address,
    phone: typeof r.phone === "string" && r.phone.trim().length > 0
      ? r.phone.trim()
      : fallback.phone,
    email: typeof r.email === "string" && r.email.trim().length > 0
      ? r.email.trim()
      : fallback.email,
    website: typeof r.website === "string" && r.website.trim().length > 0
      ? r.website.trim()
      : fallback.website,
    invoiceTitle: typeof r.invoice_title === "string" && r.invoice_title.trim().length > 0
      ? r.invoice_title.trim()
      : fallback.invoiceTitle,
    invoicePrefix: typeof r.invoice_prefix === "string" && r.invoice_prefix.trim().length > 0
      ? r.invoice_prefix.trim()
      : fallback.invoicePrefix,
    footerText: typeof r.footer_en === "string" && r.footer_en.trim().length > 0
      ? r.footer_en.trim()
      : fallback.footerText,
    footerTextArabic: typeof r.footer_ar === "string" && r.footer_ar.trim().length > 0
      ? r.footer_ar.trim()
      : fallback.footerTextArabic,
    primaryColor: typeof r.primary_color === "string" && r.primary_color.trim().length > 0
      ? r.primary_color.trim()
      : fallback.primaryColor,
    paperSize: paperSizeFromRaw(r.paper_size ?? null),
    showLogo: typeof r.show_logo === "boolean" ? r.show_logo : fallback.showLogo,
    showCustomerMobile:
      typeof r.show_customer_mobile === "boolean"
        ? r.show_customer_mobile
        : fallback.showCustomerMobile,
    showDeliveryAddress:
      typeof r.show_delivery_address === "boolean"
        ? r.show_delivery_address
        : fallback.showDeliveryAddress,
    showDiscount:
      typeof r.show_discount === "boolean" ? r.show_discount : fallback.showDiscount,
    showOrderDate:
      typeof r.show_order_date === "boolean" ? r.show_order_date : fallback.showOrderDate,
    showOrderNumber:
      typeof r.show_order_number === "boolean"
        ? r.show_order_number
        : fallback.showOrderNumber,
    logoDataUrl: undefined,
  }
  const logoUrl =
    typeof r.logo_url === "string" && r.logo_url.trim().length > 0 ? r.logo_url.trim() : null
  return { settings, logoUrl }
}

export function mapInvoiceUiToRaw(s: Partial<InvoiceSettings>): Partial<SaasInvoiceSettingsRaw> {
  const out: Partial<SaasInvoiceSettingsRaw> = {}
  if (typeof s.companyName === "string") out.company_name = s.companyName
  if (typeof s.companyNameArabic === "string") out.company_name_ar = s.companyNameArabic
  if (typeof s.address === "string") out.address = s.address
  if (typeof s.phone === "string") out.phone = s.phone
  if (typeof s.email === "string") out.email = s.email
  if (typeof s.website === "string") out.website = s.website
  if (typeof s.invoiceTitle === "string") out.invoice_title = s.invoiceTitle
  if (typeof s.invoicePrefix === "string") out.invoice_prefix = s.invoicePrefix
  if (typeof s.footerText === "string") out.footer_en = s.footerText
  if (typeof s.footerTextArabic === "string") out.footer_ar = s.footerTextArabic
  if (typeof s.paperSize === "string") out.paper_size = s.paperSize
  if (typeof s.primaryColor === "string") out.primary_color = s.primaryColor
  if (typeof s.showLogo === "boolean") out.show_logo = s.showLogo
  if (typeof s.showCustomerMobile === "boolean") out.show_customer_mobile = s.showCustomerMobile
  if (typeof s.showDeliveryAddress === "boolean") {
    out.show_delivery_address = s.showDeliveryAddress
  }
  if (typeof s.showDiscount === "boolean") out.show_discount = s.showDiscount
  if (typeof s.showOrderDate === "boolean") out.show_order_date = s.showOrderDate
  if (typeof s.showOrderNumber === "boolean") out.show_order_number = s.showOrderNumber
  return out
}

/* =========================================================
   API calls — credentials include PAR DÉFAUT (USE_BACKEND_API)
   ======================================================*/

export class InvoiceSettingsEndpointMissing extends Error {
  constructor(msg?: string) {
    super(msg ?? "Backend invoice settings endpoint not available")
    this.name = "InvoiceSettingsEndpointMissing"
  }
}

export async function getBackendInvoiceSettings(
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void,
  opts?: ApiRequestOptions
): Promise<MappedInvoiceSettings & { raw: SaasInvoiceSettingsRaw | null; demoFallback: boolean; endpointMissing: boolean; error?: string | null }> {
  const fallback: InvoiceSettings = {
    companyName: "NABAT",
    companyNameArabic: "نبات",
    address: "",
    phone: "",
    email: "",
    // website fallback garanti conforme exigence #2 (démo nabat.example jamais utilisé en fallback)
    website: "https://nabat.online",
    invoiceTitle: "Invoice",
    invoicePrefix: "NB-",
    footerText: "Thank you for your order.",
    footerTextArabic: "شكراً لطلبك.",
    primaryColor: "#1E784B",
    paperSize: "A4",
    showLogo: true,
    showCustomerMobile: true,
    showDeliveryAddress: true,
    showDiscount: true,
    showOrderDate: true,
    showOrderNumber: true,
    logoDataUrl: undefined,
  }
  if (!USE_BACKEND_API) {
    return {
      settings: fallback,
      logoUrl: null,
      raw: null,
      demoFallback: !USE_BACKEND_API,
      endpointMissing: true,
      error:
        "VITE_USE_BACKEND_API=false — invoice settings endpoint not called (demo-only build).",
    }
  }
  try {
    const raw = await apiFetch<SaasInvoiceSettingsRaw>(
      "/saas/settings/invoice/",
      {
        method: "GET",
        ...opts,
        withAuth: true,
        credentials: "include",
      }
    )
    const mapped = mapInvoiceRawToUi(raw, fallback)
    return {
      settings: mapped.settings,
      logoUrl: mapped.logoUrl,
      raw: raw ?? null,
      demoFallback: false,
      endpointMissing: false,
      error: null,
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    // 404 → endpoint pas créé côté backend
    const isEndpointMissing =
      /404|endpoint|not found/i.test(msg) ||
      (typeof (err as any)?.status === "number" && (err as any).status === 404)
    if (notify) {
      try {
        notify(
          isEndpointMissing ? "Backend invoice settings endpoint not available" : "Invoice settings unavailable",
          isEndpointMissing
            ? "Demander au backend agent de créer l'endpoint GET/PATCH /api/saas/settings/invoice/."
            : msg,
          "destructive"
        )
      } catch {
        void 0
      }
    }
    if (typeof console !== "undefined") {
      try {
        console.warn("[invoice] GET /saas/settings/invoice/ failed", {
          message: msg,
          isEndpointMissing,
        })
      } catch {
        void 0
      }
    }
    return {
      settings: fallback,
      logoUrl: null,
      raw: null,
      demoFallback: true,
      endpointMissing: isEndpointMissing,
      error: msg,
    }
  }
}

export async function patchBackendInvoiceSettings(
  patch: Partial<InvoiceSettings>,
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void,
  opts?: ApiRequestOptions
): Promise<MappedInvoiceSettings & { raw: SaasInvoiceSettingsRaw | null; saved: boolean; endpointMissing: boolean; error?: string | null }> {
  const fallback: InvoiceSettings = {
    companyName: "NABAT",
    companyNameArabic: "نبات",
    address: "",
    phone: "",
    email: "",
    website: "https://nabat.online",
    invoiceTitle: "Invoice",
    invoicePrefix: "NB-",
    footerText: "Thank you for your order.",
    footerTextArabic: "شكراً لطلبك.",
    primaryColor: "#1E784B",
    paperSize: "A4",
    showLogo: true,
    showCustomerMobile: true,
    showDeliveryAddress: true,
    showDiscount: true,
    showOrderDate: true,
    showOrderNumber: true,
    logoDataUrl: undefined,
  }
  if (!USE_BACKEND_API) {
    return {
      settings: fallback,
      logoUrl: null,
      raw: null,
      saved: false,
      endpointMissing: true,
      error: "VITE_USE_BACKEND_API=false — cannot PATCH invoice settings.",
    }
  }
  const body = mapInvoiceUiToRaw(patch)
  // Force A4: the online invoice must always be A4, regardless of the
  // paper-size selector value held in local UI state.
  body.paper_size = "A4"
  try {
    const raw = await apiFetch<SaasInvoiceSettingsRaw>(
      "/saas/settings/invoice/",
      {
        method: "PATCH",
        ...opts,
        withAuth: true,
        credentials: "include",
        body,
        skipJsonContentType: false,
      }
    )
    const mapped = mapInvoiceRawToUi(raw, patch as InvoiceSettings)
    if (notify) {
      try {
        notify("Invoice settings saved", "Invoice configuration saved to backend.", "default")
      } catch {
        void 0
      }
    }
    return {
      settings: mapped.settings,
      logoUrl: mapped.logoUrl,
      raw: raw ?? null,
      saved: true,
      endpointMissing: false,
      error: null,
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    const isEndpointMissing =
      /404|endpoint|not found/i.test(msg) ||
      (typeof (err as any)?.status === "number" && (err as any).status === 404)
    if (notify) {
      try {
        notify(
          isEndpointMissing ? "Backend invoice settings endpoint not available" : "Save failed",
          isEndpointMissing
            ? "Demander au backend agent de créer l'endpoint GET/PATCH /api/saas/settings/invoice/."
            : msg,
          "destructive"
        )
      } catch {
        void 0
      }
    }
    if (typeof console !== "undefined") {
      try {
        console.warn("[invoice] PATCH /saas/settings/invoice/ failed", {
          message: msg,
          isEndpointMissing,
          patch,
        })
      } catch {
        void 0
      }
    }
    return {
      settings: fallback,
      logoUrl: null,
      raw: null,
      saved: false,
      endpointMissing: isEndpointMissing,
      error: msg,
    }
  }
}

/* =========================================================
   PDF preview helpers
   ======================================================*/

const PREVIEW_PDF_ENDPOINT = "/saas/settings/invoice/preview-pdf/"
const SAAS_ORDER_INVOICE_PATH = "/saas/orders/ORDER_ID_PLACEHOLDER/invoice.pdf"

/**
 * Construit un URL PDF backend réel credentials:include pour <iframe src>.
 * Priorité:
 *   1) preview endpoint dédié si useBackendPreviewEndpoint=true
 *   2) sinon fallback = même preview endpoint sans order_id.
 *
 * IMPORTANT: utilise buildUrl() qui injecte /api/ (voir client.ts buildUrl:
 *   `${API_BASE_URL}/api${cleanPath}`
 *
 * credentials via cookies (include auto pour requests GET navigateur iframe cross-origin
 * si SameSite=None + Secure côté backend Django).
 */
export function buildBackendInvoicePreviewUrl(opts?: {
  sampleOrderId?: number | string
  useBackendPreviewEndpoint?: boolean
}): string {
  const usePreview = opts?.useBackendPreviewEndpoint ?? true
  if (usePreview) {
    return buildBackendSettingsInvoicePreviewUrl({ selectedOrderId: opts?.sampleOrderId ?? null })
  }
  // Fallback (no preview endpoint = même endpoint preview sans order_id.
  return buildBackendSettingsInvoicePreviewUrl({ selectedOrderId: null })
}

/**
 * Construit un URL PDF backend officiel pour une commande donnée (Orders UI: View / Download).
 *
 * Exigence #4: /api/saas/orders/{order.id}/invoice.pdf
 *
 * Utilise buildUrl() → prefixe automatique /api/.
 * Ajoute ?_ts=<nonce> pour bypass cache CDN/browser iframe.
 */
export function buildBackendSaasOrderInvoicePdfUrl(orderId: string | number): string {
  const id = String(orderId).trim().replace(/^#/, "")
  const path = `/saas/orders/${encodeURIComponent(id)}/invoice.pdf`
  const base = buildUrl(path)
  return base + (base.includes("?") ? "&" : "?") + "_ts=" + Date.now().toString()
}

/**
 * Alias backward-compat utilisé par recent-orders.tsx / order-details-view.tsx.
 * Signature garde option `useOrderNumber` (ignorée car l'id ou orderNumber est déjà
 * normalisé avant appel).
 */
export function buildBackendOrderInvoiceUrl(
  orderId: string | number,
  _opts?: { useOrderNumber?: boolean }
): string {
  return buildBackendSaasOrderInvoicePdfUrl(orderId)
}

/**
 * Construit un URL PDF preview backend settings avec order_id selectionné.
 * Exigence #3: /api/saas/settings/invoice/preview-pdf/?order_id={selectedOrderId}&_ts=<nonce>
 *
 * Utilise buildUrl() → prefix automatique /api/.
 * Si selectedOrderId est null/undefined → preview sans order_id specifique (backend sample default).
 */
export function buildBackendSettingsInvoicePreviewUrl(opts?: {
  selectedOrderId?: string | number | null
}): string {
  const path = "/saas/settings/invoice/preview-pdf/"
  const base = buildUrl(path)
  const query: string[] = []
  if (opts?.selectedOrderId != null && String(opts.selectedOrderId).trim().length > 0) {
    query.push("order_id=" + encodeURIComponent(String(opts.selectedOrderId).trim()))
  }
  query.push("_ts=" + Date.now().toString())
  return base + (base.includes("?") ? "&" : "?") + query.join("&")
}

/**
 * Ouvre un URL PDF backend dans un nouvel onglet (fallback "téléchargement" pour Orders UI).
 * (Exigence #6: pas de génération frontend, utilise window.open du backend.)
 */
export function openBackendInvoiceInNewTab(url: string): void {
  try {
    window.open(url, "_blank", "noopener,noreferrer")
  } catch {
    if (typeof window !== "undefined") {
      window.location.href = url
    }
  }
}

/**
 * Vérifie si USE_DEMO_AUTH est OFF (on ne veut pas de demo storage en prod).
 * Void pour éviter oxlint unused-var warning quand on importe USE_DEMO_AUTH.
 */
void USE_DEMO_AUTH

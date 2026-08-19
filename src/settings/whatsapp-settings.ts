export type WhatsAppTemplateStatus =
  | "APPROVED"
  | "PENDING"
  | "REJECTED"
  | "PAUSED"
  | "DISABLED"
  | "UNKNOWN"

export type WhatsAppTemplateCategory =
  | "UTILITY"
  | "MARKETING"
  | "AUTHENTICATION"
  | "UNKNOWN"

export type WhatsAppLanguageCode =
  | "en"
  | "ar"
  | "en_US"
  | "ar_QA"
  | (string & {})

export type WhatsAppMessageStatus =
  | "SENT"
  | "DELIVERED"
  | "READ"
  | "FAILED"
  | "UNKNOWN"

export type WhatsAppAutomationEvent =
  | "new_order"
  | "order_confirmed"
  | "order_preparing"
  | "order_ready"
  | "order_out_for_delivery"
  | "order_delivered"
  | "order_cancelled"
  | "payment_received"

export type WhatsAppWebhookEventType =
  | "messages"
  | "message_statuses"
  | "template_status_updates"

export type WhatsAppTimelineEventType =
  | "whatsapp_message_sent"
  | "whatsapp_message_delivered"
  | "whatsapp_message_read"
  | "whatsapp_message_failed"
  | "whatsapp_template_changed"

export type WhatsAppTemplateComponent =
  | "HEADER"
  | "BODY"
  | "FOOTER"
  | "BUTTONS"

export type WhatsAppQualityRating = "GREEN" | "YELLOW" | "RED" | "UNKNOWN"

export interface WhatsAppTemplateVariable {
  name: string
  example?: string
}

export interface WhatsAppTemplateButton {
  type: "URL" | "PHONE_NUMBER" | "QUICK_REPLY"
  text: string
  url?: string
  phoneNumber?: string
}

export interface WhatsAppTemplate {
  id: string
  metaTemplateId?: string
  name: string
  language: WhatsAppLanguageCode
  category: WhatsAppTemplateCategory
  status: WhatsAppTemplateStatus
  components?: Partial<Record<WhatsAppTemplateComponent, string>>
  variables?: WhatsAppTemplateVariable[]
  buttons?: WhatsAppTemplateButton[]
  rejectionReason?: string
  qualityRating?: WhatsAppQualityRating
  lastSyncedAt?: string
  createdAt?: string
}

export interface WhatsAppAutomationRule {
  id: string
  event: WhatsAppAutomationEvent
  label: string
  description: string
  enabled: boolean
  templateId: string | null
  language: WhatsAppLanguageCode
}

export interface WhatsAppConnectionStatus {
  connected: boolean
  businessNumber?: string
  wabaIdMasked?: string
  phoneNumberIdMasked?: string
  metaAppIdMasked?: string
  graphApiVersion?: string
  webhookConfigured: boolean
  lastConnectedAt?: string
  connectionStatus?: "CONNECTED" | "CONNECTED_PARTIAL" | "NOT_CONFIGURED" | "ERROR" | "UNKNOWN"
  errorMessage?: string
}

export interface WhatsAppBackendSecretStatus {
  key:
    | "WHATSAPP_ACCESS_TOKEN"
    | "WHATSAPP_WABA_ID"
    | "WHATSAPP_PHONE_NUMBER_ID"
    | "WHATSAPP_APP_SECRET"
    | "WHATSAPP_VERIFY_TOKEN"
  configured: boolean
  masked?: string
}

export interface WhatsAppWebhookStatus {
  url: string
  verificationStatus: "VERIFIED" | "PENDING" | "NOT_CONFIGURED" | "FAILED"
  lastReceivedAt?: string
  events: Partial<Record<WhatsAppWebhookEventType, boolean>>
}

export interface WhatsAppMessageLog {
  id: string
  sentAt: string
  orderId?: string
  orderNumber?: string
  customerName?: string
  templateName?: string
  templateId?: string
  phoneNumberMasked: string
  status: WhatsAppMessageStatus
  errorMessage?: string
}

export const DEFAULT_WHATSAPP_CONNECTION: WhatsAppConnectionStatus = {
  connected: false,
  businessNumber: undefined,
  wabaIdMasked: undefined,
  phoneNumberIdMasked: undefined,
  metaAppIdMasked: undefined,
  graphApiVersion: "v20.0",
  webhookConfigured: false,
  lastConnectedAt: undefined,
  connectionStatus: "NOT_CONFIGURED",
  errorMessage: undefined,
}

export const DEFAULT_WHATSAPP_BACKEND_SECRETS: WhatsAppBackendSecretStatus[] = [
  { key: "WHATSAPP_ACCESS_TOKEN", configured: false },
  { key: "WHATSAPP_WABA_ID", configured: false },
  { key: "WHATSAPP_PHONE_NUMBER_ID", configured: false },
  { key: "WHATSAPP_APP_SECRET", configured: false },
  { key: "WHATSAPP_VERIFY_TOKEN", configured: false },
]

export const DEFAULT_WHATSAPP_WEBHOOK: WhatsAppWebhookStatus = {
  url: "/api/webhooks/whatsapp/",
  verificationStatus: "NOT_CONFIGURED",
  lastReceivedAt: undefined,
  events: {
    messages: false,
    message_statuses: false,
    template_status_updates: false,
  },
}

export const DEMO_WHATSAPP_TEMPLATES: WhatsAppTemplate[] = [
  {
    id: "tpl-1",
    metaTemplateId: "123456789012345",
    name: "order_created",
    language: "en",
    category: "UTILITY",
    status: "APPROVED",
    components: {
      HEADER: "New Order Received",
      BODY: "Hello {{1}}, thank you for your order {{2}}. Total: {{3}} QAR. We are preparing it now.",
      FOOTER: "Nabat Qatar · Reply STOP to unsubscribe",
    },
    variables: [
      { name: "customer_name", example: "Khalid" },
      { name: "order_number", example: "NB-1056" },
      { name: "total", example: "125" },
    ],
    qualityRating: "GREEN",
    lastSyncedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "tpl-2",
    metaTemplateId: "123456789012346",
    name: "order_ready",
    language: "en",
    category: "UTILITY",
    status: "APPROVED",
    components: {
      HEADER: "Your Order is Ready",
      BODY: "Hi {{1}}, your order {{2}} is now ready for pickup / delivery. Estimated arrival: {{3}}.",
      FOOTER: "Nabat Qatar",
    },
    variables: [
      { name: "customer_name", example: "Khalid" },
      { name: "order_number", example: "NB-1056" },
      { name: "eta", example: "15 min" },
    ],
    qualityRating: "GREEN",
    lastSyncedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "tpl-3",
    metaTemplateId: "123456789012347",
    name: "order_cancelled",
    language: "en",
    category: "UTILITY",
    status: "PENDING",
    components: {
      BODY: "Hello {{1}}, your order {{2}} has been cancelled. Refund: {{3}} QAR. For questions contact hello@nabat.example.",
    },
    variables: [
      { name: "customer_name", example: "Khalid" },
      { name: "order_number", example: "NB-1052" },
      { name: "refund", example: "75" },
    ],
    lastSyncedAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
  },
  {
    id: "tpl-4",
    metaTemplateId: "123456789012348",
    name: "order_created_ar",
    language: "ar",
    category: "UTILITY",
    status: "APPROVED",
    components: {
      HEADER: "تم استلام طلبك",
      BODY: "مرحباً {{1}}، شكراً لطلبك {{2}}. الإجمالي: {{3}} ريال قطر. نقوم بتحضيره الآن.",
      FOOTER: "نبات قطر",
    },
    variables: [
      { name: "customer_name", example: "خالد" },
      { name: "order_number", example: "NB-1056" },
      { name: "total", example: "125" },
    ],
    qualityRating: "GREEN",
    lastSyncedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "tpl-5",
    metaTemplateId: "123456789012349",
    name: "marketing_weekend_sale",
    language: "en",
    category: "MARKETING",
    status: "REJECTED",
    components: {
      BODY: "Weekend plant sale! 20% off all indoor plants. Limited stock.",
    },
    rejectionReason: "Template promotes discount without opt-in. Add opt-out language and re-submit.",
    lastSyncedAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "tpl-6",
    metaTemplateId: "123456789012350",
    name: "auth_otp",
    language: "en",
    category: "AUTHENTICATION",
    status: "APPROVED",
    components: {
      BODY: "Your Nabat verification code is {{1}}. Valid for 10 minutes. Do not share this code.",
    },
    variables: [{ name: "code", example: "482193" }],
    qualityRating: "GREEN",
    lastSyncedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "tpl-7",
    metaTemplateId: "123456789012351",
    name: "order_confirmed",
    language: "en",
    category: "UTILITY",
    status: "APPROVED",
    components: {
      BODY: "Hi {{1}}, order {{2}} has been confirmed. Items: {{3}}. Expected {{4}}.",
      FOOTER: "Nabat Qatar",
    },
    variables: [
      { name: "customer_name", example: "Khalid" },
      { name: "order_number", example: "NB-1056" },
      { name: "items", example: "Monstera + Pot" },
      { name: "date", example: "Today" },
    ],
    lastSyncedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "tpl-8",
    metaTemplateId: "123456789012352",
    name: "order_out_for_delivery",
    language: "en",
    category: "UTILITY",
    status: "APPROVED",
    components: {
      BODY: "Hi {{1}}, your order {{2}} is out for delivery. Driver arriving in ~{{3}} min. Phone: {{4}}.",
      FOOTER: "Nabat Qatar",
    },
    variables: [
      { name: "customer_name", example: "Khalid" },
      { name: "order_number", example: "NB-1056" },
      { name: "eta_min", example: "25" },
      { name: "driver_phone", example: "+974 55..." },
    ],
    lastSyncedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "tpl-9",
    metaTemplateId: "123456789012353",
    name: "order_delivered",
    language: "en",
    category: "UTILITY",
    status: "APPROVED",
    components: {
      BODY: "Hello {{1}}, your order {{2}} has been delivered successfully. Enjoy your plants! 🌿",
      FOOTER: "Nabat Qatar",
    },
    variables: [
      { name: "customer_name", example: "Khalid" },
      { name: "order_number", example: "NB-1056" },
    ],
    lastSyncedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  },
]

export const DEFAULT_WHATSAPP_AUTOMATIONS: WhatsAppAutomationRule[] = [
  {
    id: "auto-new-order",
    event: "new_order",
    label: "New Order",
    description: "When a new order is placed",
    enabled: true,
    templateId: "tpl-1",
    language: "en",
  },
  {
    id: "auto-order-confirmed",
    event: "order_confirmed",
    label: "Order Confirmed",
    description: "When payment or confirmation is recorded",
    enabled: true,
    templateId: "tpl-7",
    language: "en",
  },
  {
    id: "auto-preparing",
    event: "order_preparing",
    label: "Preparing",
    description: "When staff moves order to Preparing",
    enabled: false,
    templateId: null,
    language: "en",
  },
  {
    id: "auto-ready",
    event: "order_ready",
    label: "Ready",
    description: "When order is Ready for pickup / dispatch",
    enabled: true,
    templateId: "tpl-2",
    language: "en",
  },
  {
    id: "auto-out",
    event: "order_out_for_delivery",
    label: "Out for Delivery",
    description: "When driver is assigned and leaves",
    enabled: true,
    templateId: "tpl-8",
    language: "en",
  },
  {
    id: "auto-delivered",
    event: "order_delivered",
    label: "Delivered",
    description: "When order is marked Delivered",
    enabled: true,
    templateId: "tpl-9",
    language: "en",
  },
  {
    id: "auto-cancelled",
    event: "order_cancelled",
    label: "Cancelled",
    description: "When order is Cancelled",
    enabled: true,
    templateId: "tpl-3",
    language: "en",
  },
]

export const DEMO_WHATSAPP_MESSAGE_LOGS: WhatsAppMessageLog[] = [
  {
    id: "log-1",
    sentAt: new Date(Date.now() - 12 * 60 * 1000).toISOString(),
    orderNumber: "NB-1056",
    orderId: "order-nb-1056",
    customerName: "Khalid Ahmed",
    templateName: "order_ready",
    templateId: "tpl-2",
    phoneNumberMasked: "+974 5000 *** 21",
    status: "DELIVERED",
  },
  {
    id: "log-2",
    sentAt: new Date(Date.now() - 3 * 60 * 1000).toISOString(),
    orderNumber: "NB-1056",
    orderId: "order-nb-1056",
    customerName: "Khalid Ahmed",
    templateName: "order_ready",
    templateId: "tpl-2",
    phoneNumberMasked: "+974 5000 *** 21",
    status: "READ",
  },
  {
    id: "log-3",
    sentAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    orderNumber: "NB-1052",
    orderId: "order-nb-1052",
    customerName: "Youssef Nouri",
    templateName: "order_cancelled",
    templateId: "tpl-3",
    phoneNumberMasked: "+974 5555 *** 08",
    status: "DELIVERED",
  },
  {
    id: "log-4",
    sentAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
    orderNumber: "NB-1045",
    orderId: "order-nb-1045",
    customerName: "Khalid Ahmed",
    templateName: "order_created",
    templateId: "tpl-1",
    phoneNumberMasked: "+974 5000 *** 21",
    status: "SENT",
  },
  {
    id: "log-5",
    sentAt: new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString(),
    orderNumber: "NB-1040",
    orderId: "order-nb-1040",
    customerName: "Customer Test",
    templateName: "order_ready",
    templateId: "tpl-2",
    phoneNumberMasked: "+974 5000 *** 99",
    status: "FAILED",
    errorMessage: "Invalid number format. Re-check country code.",
  },
]

export const WHATSAPP_CATEGORIES: Array<{
  value: WhatsAppTemplateCategory
  label: string
}> = [
  { value: "UTILITY", label: "Utility" },
  { value: "MARKETING", label: "Marketing" },
  { value: "AUTHENTICATION", label: "Authentication" },
]

export const WHATSAPP_LANGUAGES: Array<{ value: WhatsAppLanguageCode; label: string }> = [
  { value: "en", label: "English" },
  { value: "ar", label: "Arabic" },
  { value: "en_US", label: "English (US)" },
  { value: "ar_QA", label: "Arabic (Qatar)" },
]

export function getTemplateStatusTheme(s: WhatsAppTemplateStatus): {
  variant: "default" | "secondary" | "outline" | "destructive"
  cls?: string
  label: string
} {
  switch (s) {
    case "APPROVED":
      return {
        variant: "secondary",
        cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300",
        label: "Approved",
      }
    case "PENDING":
      return {
        variant: "secondary",
        cls: "bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300",
        label: "Pending",
      }
    case "REJECTED":
      return {
        variant: "destructive",
        cls: "bg-red-100 text-red-700 dark:bg-red-500/10 dark:text-red-300",
        label: "Rejected",
      }
    case "PAUSED":
      return {
        variant: "secondary",
        cls: "bg-violet-100 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300",
        label: "Paused",
      }
    case "DISABLED":
      return {
        variant: "secondary",
        cls: "bg-slate-200 text-slate-700 dark:bg-slate-500/10 dark:text-slate-300",
        label: "Disabled",
      }
    default:
      return { variant: "outline", label: "Unknown" }
  }
}

export function getMessageStatusTheme(s: WhatsAppMessageStatus): {
  cls: string
  label: string
} {
  switch (s) {
    case "SENT":
      return {
        cls: "bg-blue-100 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300",
        label: "Sent",
      }
    case "DELIVERED":
      return {
        cls: "bg-sky-100 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300",
        label: "Delivered",
      }
    case "READ":
      return {
        cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300",
        label: "Read",
      }
    case "FAILED":
      return {
        cls: "bg-red-100 text-red-700 dark:bg-red-500/10 dark:text-red-300",
        label: "Failed",
      }
    default:
      return { cls: "bg-muted text-muted-foreground", label: "Unknown" }
  }
}

export function getTemplateAvailabilityError(
  tpl: WhatsAppTemplate | undefined
): string | null {
  if (!tpl) return "Template unavailable"
  if (tpl.status === "APPROVED") return null
  if (tpl.status === "PENDING") return "Template pending approval"
  if (tpl.status === "REJECTED") return "Template rejected"
  if (tpl.status === "PAUSED") return "Template paused"
  if (tpl.status === "DISABLED") return "Template disabled"
  return "Template unavailable"
}

/* =========================================================================
   WhatsApp Chat API service (REST + WebSocket foundation).

   SECURITY (REQUIREMENT #29):
   This module NEVER reads, stores, or exposes Meta secrets:
   - WHATSAPP_ACCESS_TOKEN
   - META_APP_SECRET
   - SYSTEM_USER_TOKEN
   All credentials live in Django/Railway env only; frontend uses Django
   session cookie (credentials:"include") to call safe proxy endpoints.

   Authorized endpoints for STEP 4B (Django REST):

   READ — same as SUB-XB:
     GET    /api/saas/chat/conversations/
     GET    /api/saas/chat/conversations/{id}/
     GET    /api/saas/chat/conversations/{id}/messages/

   INTERNAL WORKFLOW (NEW in STEP 4B, READ/WRITE for staff ownership):
     POST   /api/saas/chat/conversations/{id}/read/
     POST   /api/saas/chat/conversations/{id}/close/
     POST   /api/saas/chat/conversations/{id}/reopen/
     POST   /api/saas/chat/conversations/{id}/claim/         (no payload)
     POST   /api/saas/chat/conversations/{id}/unassign/      (no payload)
     POST   /api/saas/chat/conversations/{id}/assign/        body {user_id}
     GET    /api/saas/chat/assignable-users/?search=&page=

   STEP 4B — STILL UNAUTHORIZED (write protection enforced):
   Send customer-facing message endpoints remain disabled:
     POST   send text / attachment / template (ANY direction to WhatsApp).
     They are preserved ONLY as legacy/demo foundation. API mode they MUST
     return WRITE_DISABLED_ERROR and issue ZERO HTTP requests.

   Future WebSocket events (broadcast by Django, NEVER by Meta directly):
     whatsapp.message.received
     whatsapp.message.sent
     whatsapp.message.delivered
     whatsapp.message.read
     whatsapp.message.failed
     whatsapp.conversation.updated
     whatsapp.conversation.assigned
   =======================================================================*/

import {
  apiFetch,
  USE_BACKEND_API,
  type ApiRequestOptions,
  ApiError,
} from "./client"
import {
  buildDemoConversations,
  DEMO_APPROVED_TEMPLATES,
  DEMO_CURRENT_STAFF_ID,
  DEMO_STAFF_USERS,
} from "@/data/demo-whatsapp-chat"
import type {
  WhatsAppApprovedTemplate,
  WhatsAppConversation,
  WhatsAppConversationMedia,
  WhatsAppConversationStatus,
  WhatsAppMessage,
  WhatsAppStaffUser,
  WhatsAppTemplateRef,
} from "@/data/demo-whatsapp-chat"

/* =========================================================================
   WebSocket event types (foundation) — not wired yet; prepared for Django.
   ======================================================================*/

export type WhatsAppSocketEventType =
  | "whatsapp.message.received"
  | "whatsapp.message.sent"
  | "whatsapp.message.delivered"
  | "whatsapp.message.read"
  | "whatsapp.message.failed"
  | "whatsapp.conversation.updated"
  | "whatsapp.conversation.assigned"

export interface WhatsAppSocketEventEnvelope<T = unknown> {
  type: WhatsAppSocketEventType
  ts: string
  payload: T
}

export interface WhatsAppMessageReceivedPayload {
  conversationId: string
  message: WhatsAppMessage
}

export interface WhatsAppMessageStatusPayload {
  conversationId: string
  messageId: string
  status: WhatsAppMessage["status"]
  at: string
}

export interface WhatsAppConversationAssignedPayload {
  conversationId: string
  assignedUserId: string | null
  assignedUserName: string | null
  at: string
}

/* =========================================================================
   Request / Response raw shapes (snake_case — Django)
   ======================================================================*/

export interface ApiWhatsAppConversationRaw {
  id: string
  customer_id: string
  customer_name: string
  customer_phone: string
  customer_initials?: string | null
  customer_avatar_tone?: string | null

  linked_order_id?: string | null
  linked_order_number?: string | null
  linked_delivery_id?: string | null
  linked_delivery_status?: string | null

  assigned_user_id?: string | null
  assigned_user_name?: string | null

  unread_count: number
  last_message_at?: string | null
  last_customer_message_at?: string | null
  reply_window_expires_at?: string | null

  status: WhatsAppConversationStatus | string
  internal_closed_at?: string | null

  last_message_text?: string | null
  last_message_type?: string | null
  last_message_direction?: string | null
  last_message_status?: string | null

  lastMessageText?: string | null
  lastMessageType?: string | null
  lastMessageDirection?: string | null
  lastMessageStatus?: string | null
}

export interface ApiWhatsAppMessageRaw {
  id: string
  conversation_id: string
  provider_message_id?: string | null

  direction: "incoming" | "outgoing"
  message_type:
    | "text"
    | "image"
    | "document"
    | "audio"
    | "video"
    | "template"
    | "system"

  text?: string | null
  media?: {
    url?: string | null
    type?: string | null
    caption?: string | null
    filename?: string | null
    size_bytes?: number | null
  } | null
  template?: WhatsAppTemplateRef | null

  status: "sending" | "sent" | "delivered" | "read" | "failed"
  sender?: {
    type: "customer" | "staff" | "system"
    id?: string | null
    name?: string | null
    initials?: string | null
  } | null

  created_at: string
  sent_at?: string | null
  delivered_at?: string | null
  read_at?: string | null
  failed_at?: string | null
  failure_reason?: string | null
}

export interface ApiWhatsAppTemplateRaw {
  id: string
  name: string
  category: string
  language: string
  status: "APPROVED" | "PENDING" | "REJECTED" | "DISABLED"
  preview_header?: string | null
  preview_body: string
  components?: ApiWhatsAppTemplateRaw["components"]
}

export interface ApiWhatsAppSendTextPayload {
  text: string
  clientRequestId: string
  previewUrl?: boolean
  quoted_message_id?: string | null
}

export function createChatClientRequestId(): string {
  if (
    typeof crypto !== "undefined" &&
    crypto &&
    typeof (crypto as Crypto).randomUUID === "function"
  ) {
    return (crypto as Crypto).randomUUID()
  }
  throw new Error(
    "createChatClientRequestId: crypto.randomUUID() not available in this runtime."
  )
}

export interface ApiWhatsAppSendTextResponseRaw {
  message: ApiWhatsAppMessageRaw | null
  conversation: ApiWhatsAppConversationRaw | null
  idempotentReplay?: boolean
}

export interface ChatTextSendResult {
  success: boolean
  message: WhatsAppMessage | null
  conversation: WhatsAppConversation | null
  idempotentReplay: boolean
  errorCode: string | null
  error: string | null
  httpStatus: number | null
}

export interface ApiWhatsAppSendMediaPayload {
  media_type: "image" | "document" | "audio" | "video"
  file?: unknown // handled by FormData on Django proxy
  link?: string | null
  caption?: string | null
}
export interface ApiWhatsAppSendTemplatePayload {
  template_id: string
  template_name: string
  language?: string | null
  components?: Array<{
    type: "header" | "body" | "button"
    parameters?: Array<{ type: "text" | "image"; text?: string; image?: { link?: string } }>
  }>
}
export interface ApiWhatsAppAssignPayload {
  user_id: string | number | null
}
export interface ApiWhatsAppReadPayload {
  up_to_message_id?: string | null
}

/** Assignable staff list — snake_case Django response, paginated via standard count/results */
export interface ApiWhatsAppAssignableUserRaw {
  id: string | number
  username: string
  first_name?: string | null
  last_name?: string | null
}
/** UI-safe assignable user — NO email exposed */
export interface ChatAssignableUser {
  id: string
  username: string
  firstName: string | null
  lastName: string | null
  displayName: string
  initials: string
}
export interface ChatAssignableUsersResult {
  users: ChatAssignableUser[]
  count: number
  hasMore: boolean
  loadedFromBackend: boolean
  error: ApiError | null
}
/** All conversation mutation endpoints return the updated conversation detail. */
export interface ChatMutationResult {
  success: boolean
  conversation: WhatsAppConversation | null
  error: string | null
  /** HTTP status code (e.g. 409 claim conflict, 403 forbidden, 404 missing) */
  statusCode: number | null
}

/* =========================================================================
   Mappers — raw (snake_case) → UI types
   ======================================================================*/

function parseDate(raw: string | Date | null | undefined): Date {
  if (!raw) return new Date()
  if (raw instanceof Date) return raw
  const t = Date.parse(raw)
  return Number.isFinite(t) ? new Date(t) : new Date()
}

function pickRaw<T = unknown>(o: Record<string, unknown>, a: string, b?: string, fallback?: T): unknown {
  if (o && a in o) return o[a] as T
  if (o && b && b in o) return o[b] as T
  return (fallback ?? undefined) as unknown as T
}

export function mapConversationRawToUi(
  raw: ApiWhatsAppConversationRaw | null | undefined
): WhatsAppConversation | null {
  if (!raw) return null
  const any = raw as unknown as Record<string, unknown>
  const customerName = String(
    pickRaw(any, "customer_name", "customerName", pickRaw(any, "profileName", null, "")) ?? ""
  )
  const customerPhone = String(
    pickRaw(any, "customer_phone", "customerPhone", pickRaw(any, "phone", null, "")) ?? ""
  )
  const customerInitialsRaw = pickRaw(any, "customer_initials", "customerInitials", null)
  const rawAssignedUser = pickRaw(any, "assigned_user", "assignedUser", null)
  const assignedUserIsObject =
    rawAssignedUser && typeof rawAssignedUser === "object"
  const assignedUserId = assignedUserIsObject
    ? String(pickRaw(rawAssignedUser as Record<string, unknown>, "id", "pk", null) ?? "")
    : String(pickRaw(any, "assigned_user_id", "assignedUserId", null) ?? "")
  const assignedUserName = assignedUserIsObject
    ? String(
        pickRaw(
          rawAssignedUser as Record<string, unknown>,
          "name",
          "full_name",
          pickRaw(rawAssignedUser as Record<string, unknown>, "username", null, "")
        ) ?? ""
      ).trim()
    : String(pickRaw(any, "assigned_user_name", "assignedUserName", null) ?? "").trim()
  return {
    id: String(pickRaw(any, "id", null, "") ?? ""),
    customerId: String(pickRaw(any, "customer_id", "customerId", "") ?? ""),
    customerName,
    customerPhone,
    customerInitials:
      customerInitialsRaw != null && String(customerInitialsRaw).length
        ? String(customerInitialsRaw)
        : customerName
            .split(" ")
            .filter(Boolean)
            .slice(0, 2)
            .map((s) => s[0]?.toUpperCase() ?? "?")
            .join("") || "??",
    customerAvatarTone: pickRaw(any, "customer_avatar_tone", "customerAvatarTone", null) as
      | string
      | null,

    linkedOrderId: pickRaw(any, "linked_order_id", "linkedOrderId", null) as string | number | null,
    linkedOrderNumber: pickRaw(any, "linked_order_number", "linkedOrderNumber", null) as
      | string
      | number
      | null,
    linkedDeliveryId: pickRaw(any, "linked_delivery_id", "linkedDeliveryId", null) as
      | string
      | number
      | null,
    linkedDeliveryStatus: pickRaw(any, "linked_delivery_status", "linkedDeliveryStatus", null) as
      | string
      | null,

    assignedUserId: assignedUserId.length ? String(assignedUserId) : null,

    assignedUserName: assignedUserName.length ? String(assignedUserName) : null,

    unreadCount: Number(pickRaw(any, "unread_count", "unreadCount", 0) ?? 0) || 0,

    lastMessageAt: parseDate(
      pickRaw(any, "last_message_at", "lastMessageAt", null) ?? null
    ),
    lastCustomerMessageAt: parseDate(
      pickRaw(any, "last_customer_message_at", "lastCustomerMessageAt", null) ?? null
    ),
    replyWindowExpiresAt: parseDate(
      pickRaw(any, "reply_window_expires_at", "replyWindowExpiresAt", null) ?? null
    ),

    status: normalizeConversationStatus(
      pickRaw(any, "status", null, "ACTIVE") as string | null
    ),
    internalClosedAt: pickRaw(any, "internal_closed_at", "internalClosedAt", null)
      ? parseDate(pickRaw(any, "internal_closed_at", "internalClosedAt", null) ?? null)
      : null,

    lastMessageText: (pickRaw(any, "last_message_text", "lastMessageText", null) as
      | string
      | null
      | undefined) ?? null,
    lastMessageType: (pickRaw(any, "last_message_type", "lastMessageType", null) as
      | string
      | null
      | undefined) ?? null,
    lastMessageDirection: (pickRaw(
      any,
      "last_message_direction",
      "lastMessageDirection",
      null
    ) as string | null | undefined) ?? null,
    lastMessageStatus: (pickRaw(any, "last_message_status", "lastMessageStatus", null) as
      | string
      | null
      | undefined) ?? null,

    messages: [],
  }
}

export function mapMessageRawToUi(
  raw: ApiWhatsAppMessageRaw | null | undefined
): WhatsAppMessage | null {
  if (!raw) return null
  const any = raw as unknown as Record<string, unknown>
  const msgType = String(pickRaw(any, "message_type", "messageType", "text") ?? "text").toLowerCase()
  const typeSafe: WhatsAppMessage["type"] =
    msgType === "image" ||
    msgType === "document" ||
    msgType === "audio" ||
    msgType === "video" ||
    msgType.startsWith("template") ||
    msgType === "system"
      ? msgType.startsWith("template")
        ? "template"
        : msgType
      : "text"
  const rawMedia = pickRaw(any, "media", "mediaUrl", null)
  const mediaIsObj = rawMedia && typeof rawMedia === "object"
  const mediaAny = (mediaIsObj ? rawMedia : {}) as Record<string, unknown>
  const media: WhatsAppConversationMedia | null =
    mediaIsObj &&
    (mediaAny.url || mediaAny.filename || mediaAny.caption || mediaAny.mediaUrl)
      ? {
          url: (mediaAny.url ?? mediaAny.mediaUrl ?? undefined) as string | undefined,
          type: (mediaAny.type ?? undefined) as string | undefined,
          caption: (mediaAny.caption ?? undefined) as string | undefined,
          filename: (mediaAny.filename ?? undefined) as string | undefined,
          sizeBytes: (pickRaw(mediaAny, "size_bytes", "sizeBytes", undefined) ??
            undefined) as number | undefined,
        }
      : null
  const direction = String(pickRaw(any, "direction", null, "incoming") ?? "incoming")
    .toLowerCase()
    .includes("out")
    ? "outgoing"
    : "incoming"
  const status = String(pickRaw(any, "status", null, "sent") ?? "sent").toLowerCase()
  const safeStatus: WhatsAppMessage["status"] =
    status === "sending" ||
    status === "sent" ||
    status === "delivered" ||
    status === "read" ||
    status === "failed"
      ? status
      : "sent"
  const rawSender = pickRaw(any, "sender", null, null)
  const senderIsObj = rawSender && typeof rawSender === "object"
  const senderAny = senderIsObj ? (rawSender as Record<string, unknown>) : null
  const sender: WhatsAppMessage["sender"] = senderIsObj
    ? {
        type: String(pickRaw(senderAny!, "type", null, "staff") ?? "staff") as
          | "staff"
          | "customer"
          | "system",
        id: pickRaw(senderAny!, "id", "pk", null) ? String(pickRaw(senderAny!, "id", "pk", null)) : null,
        name: pickRaw(senderAny!, "name", "full_name", null)
          ? String(pickRaw(senderAny!, "name", "full_name", null))
          : null,
        initials: pickRaw(senderAny!, "initials", null, null)
          ? String(pickRaw(senderAny!, "initials", null, null))
          : null,
      }
    : null
  return {
    id: String(pickRaw(any, "id", null, "") ?? ""),
    conversationId: String(pickRaw(any, "conversation_id", "conversationId", "") ?? ""),
    providerMessageId: (pickRaw(any, "provider_message_id", "providerMessageId", null) as
      | string
      | null) ?? null,

    direction,
    type: typeSafe,

    text: (pickRaw(any, "text", "body", null) as string | null) ?? null,
    media,
    template: (pickRaw(any, "template", null, null) as WhatsAppMessage["template"]) ?? null,

    status: safeStatus,

    sender,

    createdAt: parseDate(pickRaw(any, "created_at", "createdAt", null) ?? null),
    sentAt: pickRaw(any, "sent_at", "sentAt", null)
      ? parseDate(pickRaw(any, "sent_at", "sentAt", null) ?? null)
      : null,
    deliveredAt: pickRaw(any, "delivered_at", "deliveredAt", null)
      ? parseDate(pickRaw(any, "delivered_at", "deliveredAt", null) ?? null)
      : null,
    readAt: pickRaw(any, "read_at", "readAt", null)
      ? parseDate(pickRaw(any, "read_at", "readAt", null) ?? null)
      : null,
    failedAt: pickRaw(any, "failed_at", "failedAt", null)
      ? parseDate(pickRaw(any, "failed_at", "failedAt", null) ?? null)
      : null,
    failureReason: (pickRaw(any, "failure_reason", "failureReason", null) as string | null) ??
      null,
  }
}

export function mapTemplateRawToUi(
  raw: ApiWhatsAppTemplateRaw | null | undefined
): WhatsAppApprovedTemplate | null {
  if (!raw) return null
  if (raw.status !== "APPROVED") return null
  return {
    id: String(raw.id ?? ""),
    name: String(raw.name ?? ""),
    category: String(raw.category ?? ""),
    language: String(raw.language ?? "en"),
    status: "APPROVED",
    previewHeader: raw.preview_header ?? undefined,
    previewBody: String(raw.preview_body ?? ""),
    components: raw.components as WhatsAppApprovedTemplate["components"],
  }
}

export function mapAssignableUserRawToUi(
  raw: ApiWhatsAppAssignableUserRaw | null | undefined
): ChatAssignableUser | null {
  if (!raw) return null
  const firstName = raw.first_name ? String(raw.first_name) : null
  const lastName = raw.last_name ? String(raw.last_name) : null
  const nameParts: string[] = []
  if (firstName) nameParts.push(firstName)
  if (lastName) nameParts.push(lastName)
  const displayName =
    nameParts.length > 0 ? nameParts.join(" ").trim() : String(raw.username ?? "")
  const initialBase =
    (firstName?.[0] ?? "") + (lastName?.[0] ?? "")
  const initials =
    initialBase.length >= 2
      ? initialBase.toUpperCase()
      : displayName.slice(0, 2).toUpperCase() || "??"
  return {
    id: String(raw.id ?? ""),
    username: String(raw.username ?? ""),
    firstName,
    lastName,
    displayName,
    initials,
  }
}

function normalizeConversationStatus(
  s: WhatsAppConversationStatus | string | undefined | null
): WhatsAppConversationStatus {
  const v = String(s ?? "").toLowerCase().trim()
  if (v === "open" || v === "active") return "open"
  if (v === "expired" || v === "template_required" || v === "window_closed") return "expired"
  if (v === "closed" || v === "done") return "closed"
  return "open"
}

/* =========================================================================
   Helpers
   ======================================================================*/

function safeConversationList(
  data: unknown
): WhatsAppConversation[] {
  if (Array.isArray(data)) {
    const list = data
      .map((r) => {
        if (!r || typeof r !== "object") return null
        const hasId = "id" in r
        const hasCustomerField =
          "customer_name" in r ||
          "customerName" in r ||
          "profileName" in r ||
          "customer_phone" in r ||
          "customerPhone" in r ||
          "phone" in r
        return hasId && hasCustomerField
          ? mapConversationRawToUi(r as ApiWhatsAppConversationRaw)
          : null
      })
      .filter((x): x is WhatsAppConversation => !!x)
    return list
  }
  if (data && typeof data === "object") {
    const any = data as Record<string, unknown>
    const tryKeys: Array<keyof Record<string, unknown>> = [
      "results",
      "items",
      "conversations",
      "data",
    ]
    for (const k of tryKeys) {
      const v = any[k]
      if (Array.isArray(v)) return safeConversationList(v)
    }
  }
  return []
}

function safeMessageList(data: unknown): WhatsAppMessage[] {
  if (Array.isArray(data)) {
    return data
      .map((r) =>
        r && typeof r === "object" && "id" in r
          ? mapMessageRawToUi(r as ApiWhatsAppMessageRaw)
          : null
      )
      .filter((x): x is WhatsAppMessage => !!x)
  }
  if (data && typeof data === "object") {
    const any = data as Record<string, unknown>
    const tryKeys: Array<keyof Record<string, unknown>> = [
      "results",
      "items",
      "messages",
      "data",
    ]
    for (const k of tryKeys) {
      const v = any[k]
      if (Array.isArray(v)) return safeMessageList(v)
    }
  }
  return []
}

/* =========================================================================
   API calls

   STEP 4B AUTHORIZED ENDPOINTS — 3 READ + 6 INTERNAL WORKFLOW + 1 ASSIGNABLE USERS:
     GET    /api/saas/chat/conversations/
     GET    /api/saas/chat/conversations/<id>/
     GET    /api/saas/chat/conversations/<id>/messages/
     POST   /api/saas/chat/conversations/<id>/read/
     POST   /api/saas/chat/conversations/<id>/close/
     POST   /api/saas/chat/conversations/<id>/reopen/
     POST   /api/saas/chat/conversations/<id>/claim/
     POST   /api/saas/chat/conversations/<id>/unassign/
     POST   /api/saas/chat/conversations/<id>/assign/  (body {user_id})
     GET    /api/saas/chat/assignable-users/  (paginated + ?search=)

   Build URL composition (client.ts buildUrl):
     `${API_BASE_URL}/api${cleanPath}`
   So we MUST pass path WITHOUT /api prefix, i.e. "/saas/chat/...".

   Fallback demo is ONLY allowed when:
     USE_BACKEND_API === false (dev demo mode), OR
     explicitly requested via demo configuration helpers.

   SEND / TEMPLATE / MEDIA UPLOAD — STILL WRITE-PROTECTED in API mode.
   They return WRITE_DISABLED_ERROR without any HTTP request.
   ======================================================================*/

export interface ChatConversationsResult {
  conversations: WhatsAppConversation[]
  loadedFromBackend: boolean
  empty: boolean
  error: ApiError | null
}

const WRITE_DISABLED_ERROR =
  "READ-ONLY CUSTOMER MESSAGING — STEP 4B authorizes internal staff workflow actions only (read/close/reopen/claim/unassign/assign). Customer-facing writes (send text / send template / media upload) are not yet connected."

function demoConversationsFallback(): WhatsAppConversation[] {
  return buildDemoConversations()
}

function demoMessagesFallback(conversationId: string): WhatsAppMessage[] {
  const demo = buildDemoConversations().find((c) => c.id === conversationId)
  return Array.isArray(demo?.messages) ? demo!.messages! : []
}

/**
 * Sort messages chronologically (oldest first). Backend may return newest-first.
 * Frontend adapter guarantees chronological display for the message list.
 *
 * Deterministic tie-breaker: when createdAt timestamps are equal, fall back to
 * an ascending String-based comparison of message.id. WhatsAppMessage.id is
 * typed `string` so numeric-string ids sort correctly via localeCompare with
 * numeric: true, while non-numeric ids also get a stable global order.
 */
export function chronologicalSort(messages: WhatsAppMessage[]): WhatsAppMessage[] {
  if (!Array.isArray(messages) || messages.length < 2) return messages
  const copy = messages.slice()
  copy.sort((a, b) => {
    const dt = a.createdAt.getTime() - b.createdAt.getTime()
    if (dt !== 0) return dt
    return String(a.id).localeCompare(String(b.id), undefined, { numeric: true, sensitivity: "base" })
  })
  return copy
}

/**
 * Normalize any mutation endpoint HTTP 2xx response → WhatsAppConversation UI contract.
 * Backend returns conversation detail (camelCase or snake_case raw acceptable).
 * Do NOT manually build state — use API response as source of truth.
 */
function normalizeMutationConversation(raw: unknown): WhatsAppConversation | null {
  if (raw && typeof raw === "object") {
    const r = raw as Record<string, unknown>
    // Backend may return {"conversation": {...}} wrapper or the detail directly
    const nested =
      typeof r.conversation === "object" && r.conversation !== null
        ? (r.conversation as Record<string, unknown>)
        : null
    const pick: unknown = nested ?? raw
    if (pick && typeof pick === "object") {
      // Map via existing mapper if it looks like snake_case raw
      const hasRawKeys = "id" in pick && ("customer_name" in pick || "unread_count" in pick)
      if (hasRawKeys) {
        return mapConversationRawToUi(pick as unknown as ApiWhatsAppConversationRaw)
      }
      // Might be already camelCase UI contract — re-idempotent map via raw adapter first
      const convRaw: ApiWhatsAppConversationRaw = {
        id: String((pick as any).id ?? ""),
        customer_id: String((pick as any).customerId ?? ""),
        customer_name: String((pick as any).customerName ?? ""),
        customer_phone: String((pick as any).customerPhone ?? ""),
        customer_initials: (pick as any).customerInitials ?? null,
        customer_avatar_tone: (pick as any).customerAvatarTone ?? null,
        linked_order_id: (pick as any).linkedOrderId ?? null,
        linked_order_number: (pick as any).linkedOrderNumber ?? null,
        linked_delivery_id: (pick as any).linkedDeliveryId ?? null,
        linked_delivery_status: (pick as any).linkedDeliveryStatus ?? null,
        assigned_user_id: (pick as any).assignedUserId ?? null,
        assigned_user_name: (pick as any).assignedUserName ?? null,
        unread_count: Number((pick as any).unreadCount ?? 0),
        last_message_at: (pick as any).lastMessageAt ?? null,
        last_customer_message_at: (pick as any).lastCustomerMessageAt ?? null,
        reply_window_expires_at: (pick as any).replyWindowExpiresAt ?? null,
        status: (pick as any).status ?? "open",
        internal_closed_at: (pick as any).internalClosedAt ?? null,
        last_message_text: (pick as any).lastMessageText ?? null,
        last_message_type: (pick as any).lastMessageType ?? null,
        last_message_direction: (pick as any).lastMessageDirection ?? null,
        last_message_status: (pick as any).lastMessageStatus ?? null,
      }
      return mapConversationRawToUi(convRaw)
    }
  }
  return null
}

/**
 * Safe mutation result builder. Handlers 403 (permission), 404 (gone),
 * 409 (claim conflict), 400 (bad assign target). Never surfaces stack traces.
 */
function buildMutationResult(
  ok: boolean,
  rawOrNull: unknown,
  err: unknown | null,
  opts?: { fallbackSuccessConversation?: WhatsAppConversation | null }
): ChatMutationResult {
  if (ok) {
    const mapped = normalizeMutationConversation(rawOrNull) ?? opts?.fallbackSuccessConversation ?? null
    return {
      success: true,
      conversation: mapped,
      error: null,
      statusCode: 200,
    }
  }
  const apiErr = err instanceof ApiError ? err : null
  const status = apiErr?.status ?? null
  const safeMsg = (() => {
    if (!apiErr) return err instanceof Error ? err.message : "Unknown error."
    if (status === 401) return "Session expired. Please sign in again."
    if (status === 403) return "You don't have permission for this action."
    if (status === 404) return "This conversation no longer exists."
    if (status === 409) return (apiErr.message && apiErr.message.length ? apiErr.message : "Another staff member already claimed this conversation.")
    if (status === 400) return (apiErr.message && apiErr.message.length ? apiErr.message : "Unable to complete this action.")
    return apiErr.message || "Unable to complete this action."
  })()
  return {
    success: false,
    conversation: null,
    error: safeMsg,
    statusCode: status,
  }
}

export async function fetchChatConversations(
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void,
  opts?: ApiRequestOptions
): Promise<ChatConversationsResult> {
  const demoFallbackResult = (): ChatConversationsResult => ({
    conversations: demoConversationsFallback(),
    loadedFromBackend: false,
    empty: false,
    error: null,
  })
  if (!USE_BACKEND_API) return demoFallbackResult()
  try {
    const raw = await apiFetch<unknown>("/saas/chat/conversations/", {
      method: "GET",
      ...opts,
    })
    const mapped = safeConversationList(raw)
    return {
      conversations: mapped,
      loadedFromBackend: true,
      empty: mapped.length === 0,
      error: null,
    }
  } catch (err) {
    // API mode: DO NOT silently replace backend failure with demo data.
    // Callers show Error/Retry UI via error field.
    const apiErr =
      err instanceof ApiError ? err : new ApiError(500, "/saas/chat/conversations/", err instanceof Error ? err.message : "Unknown error.", null)
    if (notify) {
      try {
        notify("Unable to load conversations", apiErr.message, "destructive")
      } catch {
        /* ignore */
      }
    }
    return { conversations: [], loadedFromBackend: false, empty: true, error: apiErr }
  }
}

export interface ChatConversationDetailResult {
  conversation: WhatsAppConversation | null
  loadedFromBackend: boolean
  error: ApiError | null
}

export async function fetchConversationById(
  conversationId: string,
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void,
  opts?: ApiRequestOptions
): Promise<ChatConversationDetailResult> {
  if (!USE_BACKEND_API) {
    // Demo mode — use in-memory demo lookup.
    const demo = demoConversationsFallback().find((c) => c.id === conversationId) ?? null
    return { conversation: demo, loadedFromBackend: false, error: null }
  }
  try {
    const raw = await apiFetch<unknown>(
      `/saas/chat/conversations/${encodeURIComponent(conversationId)}/`,
      { method: "GET", ...opts }
    )
    const mapped = mapConversationRawToUi(raw as ApiWhatsAppConversationRaw)
    return {
      conversation: mapped,
      loadedFromBackend: !!mapped,
      error: null,
    }
  } catch (err) {
    const apiErr =
      err instanceof ApiError
        ? err
        : new ApiError(
            500,
            `/saas/chat/conversations/${conversationId}/`,
            err instanceof Error ? err.message : "Unknown error.",
            null
          )
    if (notify) {
      try {
        notify("Unable to load conversation", apiErr.message, "destructive")
      } catch {
        /* ignore */
      }
    }
    return { conversation: null, loadedFromBackend: false, error: apiErr }
  }
}

export interface ChatMessagesResult {
  messages: WhatsAppMessage[]
  loadedFromBackend: boolean
  empty: boolean
  error: ApiError | null
  count?: number
  truncated?: boolean
}

/* =========================================================================
   Message pagination helpers (LOCAL ONLY — no global client.ts changes).
   ======================================================================*/

/**
 * Normalize a backend-provided `next` URL for consumption by `apiFetch`,
 * which ALWAYS prepends `${API_BASE_URL}/api` to clean paths.
 *
 * Supports:
 *   A. Absolute `https://nabat.online/api/saas/.../messages/?page=2`
 *   B. Root-relative `/api/saas/.../messages/?page=2`
 *   C. Path-relative `messages/?page=2` (resolved against current page URL).
 *
 * Returns:
 *   - `{ kind: "api", path: "/saas/.../messages/", query: {...} }` when safe.
 *   - `{ kind: "rejected" }` when origin/prefix is mismatched or URL is invalid.
 */
type NormalizedNextPath =
  | { kind: "api"; path: string; query: Record<string, string> }
  | { kind: "rejected" }

function getMessagesBaseUrl(conversationId: string): string {
  const cid = encodeURIComponent(conversationId)
  const suffix = `/api/saas/chat/conversations/${cid}/messages/`
  return `${API_BASE_URL}${suffix}`
}

function normalizeNextUrl(nextUrl: unknown, conversationId: string): NormalizedNextPath {
  if (typeof nextUrl !== "string" || nextUrl.length === 0) return { kind: "rejected" }
  let parsed: URL
  try {
    // Resolve relative paths (B and C) against the fully-qualified first-page URL.
    const base = getMessagesBaseUrl(conversationId)
    parsed = new URL(nextUrl, base)
  } catch {
    return { kind: "rejected" }
  }
  const expectedOrigin = API_BASE_URL ? new URL(API_BASE_URL, window.location.href).origin : window.location.origin
  if (parsed.origin !== expectedOrigin) return { kind: "rejected" }
  if (!parsed.pathname.startsWith("/api/")) return { kind: "rejected" }
  const cleanPath = parsed.pathname.slice("/api".length) || "/"
  const query: Record<string, string> = {}
  for (const [k, v] of parsed.searchParams.entries()) query[k] = v
  return { kind: "api", path: cleanPath.startsWith("/") ? cleanPath : `/${cleanPath}`, query }
}

/* Extract paginated-wrapper fields safely, when present. */
interface PaginatedEnvelope {
  count: number | null
  next: string | null
  previous: string | null
}
function readPaginatedEnvelope(raw: unknown): PaginatedEnvelope {
  const empty: PaginatedEnvelope = { count: null, next: null, previous: null }
  if (!raw || typeof raw !== "object") return empty
  const any = raw as Record<string, unknown>
  const count = typeof any.count === "number" && Number.isFinite(any.count) ? any.count : null
  const next = any.next == null ? null : typeof any.next === "string" ? any.next : null
  const previous = any.previous == null ? null : typeof any.previous === "string" ? any.previous : null
  return { count, next, previous }
}

function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === "AbortError"
}

export async function fetchConversationMessages(
  conversationId: string,
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void,
  opts?: ApiRequestOptions
): Promise<ChatMessagesResult> {
  const demoFallbackResult = (): ChatMessagesResult => ({
    messages: chronologicalSort(demoMessagesFallback(conversationId)),
    loadedFromBackend: false,
    empty: false,
    error: null,
  })
  if (!USE_BACKEND_API) return demoFallbackResult()
  const firstPagePath = `/saas/chat/conversations/${encodeURIComponent(conversationId)}/messages/`

  const abortSignal = opts?.signal
  const addSignalTo = (innerOpts?: ApiRequestOptions): ApiRequestOptions | undefined => {
    if (!abortSignal) return innerOpts
    return { ...(innerOpts ?? {}), signal: abortSignal }
  }

  try {
    const firstRaw = await apiFetch<unknown>(firstPagePath, { method: "GET", ...addSignalTo(opts) })
    const firstEnvelope = readPaginatedEnvelope(firstRaw)
    const firstMapped = safeMessageList(firstRaw)
    const seenMessages = new Map<string, WhatsAppMessage>()
    for (const m of firstMapped) seenMessages.set(String(m.id), m)
    const seenNextUrls = new Set<string>()

    let count: number | null = firstEnvelope.count
    let nextRaw: string | null = firstEnvelope.next
    let truncated = false
    let paginationError: ApiError | null = null

    const countReached = (): boolean =>
      count != null && count >= 0 && seenMessages.size >= count

    while (typeof nextRaw === "string" && nextRaw.length > 0 && !countReached()) {
      const normalized = normalizeNextUrl(nextRaw, conversationId)
      if (normalized.kind === "rejected") {
        truncated = true
        paginationError =
          paginationError ??
          new ApiError(
            422,
            firstPagePath,
            "Rejected an untrusted pagination URL origin while loading messages.",
            null
          )
        break
      }
      const normKey = `${normalized.path}?${new URLSearchParams(normalized.query).toString()}`
      if (seenNextUrls.has(normKey)) {
        truncated = true
        paginationError =
          paginationError ??
          new ApiError(
            409,
            firstPagePath,
            "Cyclic pagination URL detected while loading messages.",
            null
          )
        break
      }
      seenNextUrls.add(normKey)
      let pageRaw: unknown
      try {
        pageRaw = await apiFetch<unknown>(normalized.path, {
          method: "GET",
          query: normalized.query,
          ...addSignalTo(opts),
        })
      } catch (pageErr) {
        if (isAbortError(pageErr)) throw pageErr
        truncated = true
        paginationError =
          paginationError ??
          (pageErr instanceof ApiError
            ? pageErr
            : new ApiError(
                502,
                firstPagePath,
                pageErr instanceof Error ? pageErr.message : "Unable to load additional messages.",
                null
              ))
        break
      }
      const pageEnvelope = readPaginatedEnvelope(pageRaw)
      if (count == null && pageEnvelope.count != null) count = pageEnvelope.count
      const pageMapped = safeMessageList(pageRaw)
      for (const m of pageMapped) seenMessages.set(String(m.id), m)
      nextRaw = pageEnvelope.next
    }

    const chronological = chronologicalSort(Array.from(seenMessages.values()))
    return {
      messages: chronological,
      loadedFromBackend: true,
      empty: chronological.length === 0,
      error: truncated ? paginationError : null,
      count: count ?? undefined,
      truncated,
    }
  } catch (err) {
    if (isAbortError(err)) {
      return {
        messages: [],
        loadedFromBackend: false,
        empty: true,
        error: null,
      }
    }
    const apiErr =
      err instanceof ApiError
        ? err
        : new ApiError(
            500,
            firstPagePath,
            err instanceof Error ? err.message : "Unknown error.",
            null
          )
    if (notify) {
      try {
        notify("Unable to load messages", apiErr.message, "destructive")
      } catch {
        /* ignore */
      }
    }
    return { messages: [], loadedFromBackend: false, empty: true, error: apiErr }
  }
}

/**
 * Approved templates.
 *
 * API MODE — NO UNDOCUMENTED ENDPOINT AUTHORIZED for this phase.
 *   → DO NOT call any /templates URL.
 *   → Return empty list (UI will show "no approved templates available").
 *
 * DEMO MODE — use local demo template list.
 */
export async function fetchApprovedTemplates(
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void,
  _opts?: ApiRequestOptions
): Promise<WhatsAppApprovedTemplate[]> {
  void notify
  if (!USE_BACKEND_API) {
    return DEMO_APPROVED_TEMPLATES.slice()
  }
  // SUB-XB: Templates endpoint NOT part of the documented backend contract.
  // Return an empty list WITHOUT any HTTP request.
  return []
}

export async function getStaffUsers(): Promise<WhatsAppStaffUser[]> {
  // Future: GET /api/staff/users/ (Django). Demo only for now.
  return DEMO_STAFF_USERS.slice()
}

export function getCurrentStaffUserDemo(): WhatsAppStaffUser {
  const u =
    DEMO_STAFF_USERS.find((x) => x.id === DEMO_CURRENT_STAFF_ID) ??
    DEMO_STAFF_USERS[0]
  if (!u) {
    return { id: "staff-me", name: "Me", initials: "ME", color: "bg-sky-500" }
  }
  return u
}

export interface ChatSendResult {
  success: boolean
  message?: WhatsAppMessage | null
  error?: string | null
}

function silentSuccessWrap<T>(promise: Promise<T | null>, fallback: T): Promise<T> {
  return promise.then(
    (v) => v ?? fallback,
    () => fallback
  )
}

/* =========================================================================
   SEND / TEMPLATE / MEDIA UPLOAD — STILL WRITE-PROTECTED in STEP 4B
   ======================================================================*/

export async function sendTextMessage(
  conversationId: string,
  payload: ApiWhatsAppSendTextPayload,
  opts?: ApiRequestOptions
): Promise<ChatTextSendResult> {
  void opts
  if (!USE_BACKEND_API) {
    const createdAt = new Date()
    const me = getCurrentStaffUserDemo()
    return {
      success: true,
      message: {
        id: `demo-out-${createdAt.getTime()}`,
        conversationId,
        providerMessageId: null,
        direction: "outgoing",
        type: "text",
        text: payload.text,
        status: "sent",
        sender: { type: "staff", id: me.id, name: me.name, initials: me.initials },
        createdAt,
        sentAt: createdAt,
        deliveredAt: null,
        readAt: null,
        failedAt: null,
      },
      conversation: null,
      idempotentReplay: false,
      errorCode: null,
      error: null,
      httpStatus: 201,
    }
  }
  const body = {
    text: payload.text,
    clientRequestId: payload.clientRequestId,
    previewUrl: payload.previewUrl ?? true,
  }
  try {
    const rawWrapped = await apiFetch<ApiWhatsAppSendTextResponseRaw>(
      `/saas/chat/conversations/${encodeURIComponent(conversationId)}/messages/`,
      {
        method: "POST",
        body,
        rawResult: true,
        ...(opts ?? {}),
      } as any
    ) as { status: number; statusText: string; ok: boolean; body: ApiWhatsAppSendTextResponseRaw }
    const statusNum = rawWrapped && typeof rawWrapped.status === "number" ? rawWrapped.status : 200
    const raw = rawWrapped?.body ?? null
    const message = mapMessageRawToUi(raw?.message ?? null)
    const conversation = normalizeMutationConversation(raw?.conversation ?? null)
    return {
      success: true,
      message,
      conversation,
      idempotentReplay: Boolean(raw?.idempotentReplay ?? false),
      errorCode: null,
      error: null,
      httpStatus: statusNum,
    }
  } catch (err) {
    const apiErr = err instanceof ApiError ? err : null
    const bodyAny = apiErr?.responseBody as
      | {
          code?: unknown
          detail?: unknown
          message?: unknown
          conversation?: unknown
          idempotentReplay?: unknown
        }
      | undefined
    const codeStr =
      bodyAny && bodyAny.code != null && typeof bodyAny.code === "string"
        ? bodyAny.code
        : null
    const detailStr =
      bodyAny && bodyAny.detail != null && typeof bodyAny.detail === "string"
        ? bodyAny.detail
        : null
    const failedRawMessage =
      bodyAny && bodyAny.message && typeof bodyAny.message === "object"
        ? (bodyAny.message as ApiWhatsAppMessageRaw)
        : null
    const convRaw =
      bodyAny && bodyAny.conversation && typeof bodyAny.conversation === "object"
        ? (bodyAny.conversation as ApiWhatsAppConversationRaw)
        : null
    const message = mapMessageRawToUi(failedRawMessage)
    const conversation = convRaw
      ? mapConversationRawToUi(convRaw)
      : null
    const idempotentReplay = Boolean(bodyAny?.idempotentReplay ?? false)
    const httpStatus: number | null = apiErr && typeof apiErr.status === "number" ? apiErr.status : null
    const fallback =
      !apiErr && err instanceof Error
        ? err.message
        : !apiErr
          ? "Unknown error."
          : apiErr.status === 401
            ? "Session expired. Please sign in again."
            : apiErr.status === 403
              ? codeStr === "FEATURE_DISABLED"
                ? detailStr ?? "WhatsApp chat text sending is disabled on the server."
                : "You don't have permission to send messages on this conversation."
              : apiErr.status === 404
                ? "This conversation no longer exists."
                : apiErr.status === 409
                  ? detailStr ?? "Unable to send at this time."
                  : detailStr ?? apiErr.message ?? "Unable to send message."
    return {
      success: false,
      message,
      conversation,
      idempotentReplay,
      errorCode: codeStr,
      error: detailStr ?? fallback ?? "Unable to send message.",
      httpStatus,
    }
  }
}

export async function sendTemplateMessage(
  conversationId: string,
  payload: ApiWhatsAppSendTemplatePayload,
  opts?: ApiRequestOptions
): Promise<ChatSendResult> {
  void opts
  if (!USE_BACKEND_API) {
    const createdAt = new Date()
    const me = getCurrentStaffUserDemo()
    return {
      success: true,
      message: {
        id: `demo-tpl-${createdAt.getTime()}`,
        conversationId,
        providerMessageId: null,
        direction: "outgoing",
        type: "template",
        text: payload.template_name,
        template: {
          id: payload.template_id,
          name: payload.template_name,
          language: payload.language,
          components: payload.components,
        },
        status: "sent",
        sender: { type: "staff", id: me.id, name: "Nabat System", initials: me.initials },
        createdAt,
        sentAt: createdAt,
        deliveredAt: null,
        readAt: null,
        failedAt: null,
      },
    }
  }
  return { success: false, error: WRITE_DISABLED_ERROR }
}

/* =========================================================================
   INTERNAL WORKFLOW — 6 authorized mutation endpoints + 1 GET assignable-users
   (STEP 4B).

   Each mutation endpoint returns ChatMutationResult with:
     success
     conversation (updated detail, source of truth — use API response)
     error (user-safe message)
     statusCode (for 409 conflict / 403 forbidden handling)
   ======================================================================*/

/**
 * Mark conversation as read.
 * Demo: optimistic local set unread=0.
 * API: POST /saas/chat/conversations/<id>/read/
 *
 * Prefer calling only when unreadCount>0 and conversation is selected.
 */
export async function markConversationRead(
  conversationId: string,
  payload: ApiWhatsAppReadPayload = {},
  opts?: ApiRequestOptions
): Promise<ChatMutationResult> {
  if (!USE_BACKEND_API) {
    // Demo mode — no backend. Return success (caller sets unread=0 optimistically).
    const demo = demoConversationsFallback().find((c) => c.id === conversationId) ?? null
    const fallback = demo ? { ...demo, unreadCount: 0, messages: demo.messages.slice() } : null
    return buildMutationResult(true, null, null, { fallbackSuccessConversation: fallback })
  }
  try {
    const raw = await apiFetch<unknown>(
      `/saas/chat/conversations/${encodeURIComponent(conversationId)}/read/`,
      { method: "POST", body: payload ?? {}, ...opts }
    )
    return buildMutationResult(true, raw, null)
  } catch (err) {
    return buildMutationResult(false, null, err)
  }
}

/**
 * Close conversation (internal workflow only; does NOT send WhatsApp message).
 * Demo: optimistic status=closed + internalClosedAt.
 * API: POST /saas/chat/conversations/<id>/close/
 */
export async function closeConversation(
  conversationId: string,
  opts?: ApiRequestOptions
): Promise<ChatMutationResult> {
  if (!USE_BACKEND_API) {
    const demo = demoConversationsFallback().find((c) => c.id === conversationId) ?? null
    const fallback = demo
      ? { ...demo, status: "closed" as const, internalClosedAt: new Date(), messages: demo.messages.slice() }
      : null
    return buildMutationResult(true, null, null, { fallbackSuccessConversation: fallback })
  }
  try {
    const raw = await apiFetch<unknown>(
      `/saas/chat/conversations/${encodeURIComponent(conversationId)}/close/`,
      { method: "POST", ...opts }
    )
    return buildMutationResult(true, raw, null)
  } catch (err) {
    return buildMutationResult(false, null, err)
  }
}

/**
 * Reopen a closed conversation.
 * Demo: optimistic status=open or expired depending on reply window.
 * API: POST /saas/chat/conversations/<id>/reopen/
 *
 * NOTE: We do NOT manipulate replyWindowState manually.
 * A reopened conversation may correctly be ACTIVE + EXPIRED window (template required).
 * Backend response is the source of truth.
 */
export async function reopenConversation(
  conversationId: string,
  opts?: ApiRequestOptions
): Promise<ChatMutationResult> {
  if (!USE_BACKEND_API) {
    const demo = demoConversationsFallback().find((c) => c.id === conversationId) ?? null
    if (!demo) return buildMutationResult(true, null, null)
    // Demo fallback — decide open vs expired by window timestamp, don't force open.
    const now = Date.now()
    const stillOpen =
      demo.replyWindowExpiresAt && now < demo.replyWindowExpiresAt.getTime()
    const fallback: WhatsAppConversation = {
      ...demo,
      status: stillOpen ? "open" : "expired",
      internalClosedAt: null,
      messages: demo.messages.slice(),
    }
    return buildMutationResult(true, null, null, { fallbackSuccessConversation: fallback })
  }
  try {
    const raw = await apiFetch<unknown>(
      `/saas/chat/conversations/${encodeURIComponent(conversationId)}/reopen/`,
      { method: "POST", ...opts }
    )
    return buildMutationResult(true, raw, null)
  } catch (err) {
    return buildMutationResult(false, null, err)
  }
}

/**
 * Claim an unassigned conversation. Backend assigns to request.user.
 * No payload.
 *
 * API: POST /saas/chat/conversations/<id>/claim/
 *
 * On 409 CONFLICT: do NOT overwrite local assignment.
 *   Caller should refresh conversation detail and surface "already claimed by another staff".
 */
export async function claimConversation(
  conversationId: string,
  opts?: ApiRequestOptions
): Promise<ChatMutationResult> {
  if (!USE_BACKEND_API) {
    const demo = demoConversationsFallback().find((c) => c.id === conversationId) ?? null
    const me = getCurrentStaffUserDemo()
    const fallback = demo
      ? { ...demo, assignedUserId: me.id, messages: demo.messages.slice() }
      : null
    return buildMutationResult(true, null, null, { fallbackSuccessConversation: fallback })
  }
  try {
    const raw = await apiFetch<unknown>(
      `/saas/chat/conversations/${encodeURIComponent(conversationId)}/claim/`,
      { method: "POST", ...opts }
    )
    return buildMutationResult(true, raw, null)
  } catch (err) {
    // 409 means backend rejected the claim because another staff got there first.
    // Do not overwrite; caller refreshes detail. buildMutationResult already surfaces it.
    return buildMutationResult(false, null, err)
  }
}

/**
 * Self-unassign OR manager unassign — remove assigned staff from conversation.
 * No payload (ownership removal is implicit on current conv).
 *
 * API: POST /saas/chat/conversations/<id>/unassign/
 */
export async function unassignConversation(
  conversationId: string,
  opts?: ApiRequestOptions
): Promise<ChatMutationResult> {
  if (!USE_BACKEND_API) {
    const demo = demoConversationsFallback().find((c) => c.id === conversationId) ?? null
    const fallback = demo
      ? { ...demo, assignedUserId: null, messages: demo.messages.slice() }
      : null
    return buildMutationResult(true, null, null, { fallbackSuccessConversation: fallback })
  }
  try {
    const raw = await apiFetch<unknown>(
      `/saas/chat/conversations/${encodeURIComponent(conversationId)}/unassign/`,
      { method: "POST", ...opts }
    )
    return buildMutationResult(true, raw, null)
  } catch (err) {
    return buildMutationResult(false, null, err)
  }
}

/**
 * Assign conversation to a specific staff user (manager workflow).
 *
 * API: POST /saas/chat/conversations/<id>/assign/
 *   body: { "user_id": <id> }
 *
 * userId can be number (Django pk) or string — payload normalizes number/string to number if numeric.
 */
export async function assignConversation(
  conversationId: string,
  payload: ApiWhatsAppAssignPayload,
  opts?: ApiRequestOptions
): Promise<ChatMutationResult> {
  if (!USE_BACKEND_API) {
    const demo = demoConversationsFallback().find((c) => c.id === conversationId) ?? null
    const fallback = demo
      ? {
          ...demo,
          assignedUserId: payload.user_id != null ? String(payload.user_id) : null,
          messages: demo.messages.slice(),
        }
      : null
    return buildMutationResult(true, null, null, { fallbackSuccessConversation: fallback })
  }
  // Normalize number/string to a simple primitive (number if numeric string, else string).
  const uid = (() => {
    const raw = payload.user_id
    if (raw == null) return ""
    if (typeof raw === "number") return raw
    const s = String(raw).trim()
    if (/^\d+$/.test(s)) return Number(s)
    return s
  })()
  try {
    const raw = await apiFetch<unknown>(
      `/saas/chat/conversations/${encodeURIComponent(conversationId)}/assign/`,
      { method: "POST", body: { user_id: uid }, ...opts }
    )
    return buildMutationResult(true, raw, null)
  } catch (err) {
    return buildMutationResult(false, null, err)
  }
}

/**
 * Fetch assignable staff users for the conversation assignment picker.
 *
 * API: GET /saas/chat/assignable-users/
 * Query params:
 *   search?=<substring>     — backend search by name/username
 *   page?=<1-based index>   — backend pagination
 *
 * Never calls generic /users/. Never renders email addresses.
 */
export async function fetchAssignableUsers(
  params?: { search?: string; page?: number },
  opts?: ApiRequestOptions
): Promise<ChatAssignableUsersResult> {
  if (!USE_BACKEND_API) {
    // Demo mode: local DEMO_STAFF_USERS list with pseudo-pagination + client search.
    const q = (params?.search ?? "").toString().trim().toLowerCase()
    let list = DEMO_STAFF_USERS.slice().map((u) => ({
      id: u.id,
      username: u.id,
      firstName: u.name.split(" ")[0] ?? null,
      lastName: u.name.split(" ").slice(1).join(" ") || null,
      displayName: u.name,
      initials: u.initials,
    }))
    if (q.length) {
      list = list.filter(
        (u) =>
          u.displayName.toLowerCase().includes(q) ||
          u.username.toLowerCase().includes(q)
      )
    }
    const page = Math.max(1, Number(params?.page ?? 1) || 1)
    const pageSize = 20
    const total = list.length
    const start = (page - 1) * pageSize
    const paged = list.slice(start, start + pageSize)
    return {
      users: paged,
      count: total,
      hasMore: start + paged.length < total,
      loadedFromBackend: false,
      error: null,
    }
  }
  try {
    const query: Record<string, string | number> = {}
    if (params?.search && String(params.search).trim().length > 0) {
      query.search = params.search
    }
    if (params?.page && Number(params.page) >= 2) {
      query.page = Number(params.page)
    }
    const raw = await apiFetch<unknown>("/saas/chat/assignable-users/", {
      method: "GET",
      query: Object.keys(query).length > 0 ? query : undefined,
      ...opts,
    })
    let users: ChatAssignableUser[] = []
    let count = 0
    let hasMore = false
    if (Array.isArray(raw)) {
      users = raw
        .map((r) => mapAssignableUserRawToUi(r as ApiWhatsAppAssignableUserRaw))
        .filter((x): x is ChatAssignableUser => !!x)
      count = users.length
    } else if (raw && typeof raw === "object") {
      const r = raw as Record<string, unknown>
      const arrKey = ["results", "items", "users", "data"].find(
        (k) => Array.isArray((r as any)[k])
      )
      const arr = arrKey ? ((r as any)[arrKey] as unknown[]) : []
      users = arr
        .map((row) => mapAssignableUserRawToUi(row as ApiWhatsAppAssignableUserRaw))
        .filter((x): x is ChatAssignableUser => !!x)
      count = typeof r.count === "number" ? r.count : users.length
      hasMore =
        typeof r.next === "string"
          ? r.next.length > 0
          : typeof r.hasNext === "boolean"
            ? r.hasNext
            : users.length < count
    }
    return { users, count, hasMore, loadedFromBackend: true, error: null }
  } catch (err) {
    const apiErr =
      err instanceof ApiError
        ? err
        : new ApiError(
            500,
            "/saas/chat/assignable-users/",
            err instanceof Error ? err.message : "Unable to load assignable users.",
            null
          )
    return { users: [], count: 0, hasMore: false, loadedFromBackend: false, error: apiErr }
  }
}

/**
 * Helpers: Current staff user privileges — STEP 4B permission guard.
 *
 * Per rule #9: Do NOT reproduce backend authorization incorrectly.
 * Manager assign controls require:
 *   raw_permissions includes "whatsapp_chat.can_assign_other_staff_to_conversation"
 *   OR is_superuser === true
 *
 * is_staff alone does NOT unlock manager controls.
 *
 * If permission info is unavailable → return false (hide controls by default).
 */
export function canCurrentUserAssignOthers(
  rawPermissions: unknown[] | string | null | undefined,
  isSuperuser: boolean | undefined
): boolean {
  if (typeof isSuperuser === "boolean" && isSuperuser) return true
  const key = "whatsapp_chat.can_assign_other_staff_to_conversation"
  if (Array.isArray(rawPermissions)) {
    for (const p of rawPermissions) {
      if (typeof p === "string" && p === key) return true
      if (
        p &&
        typeof p === "object" &&
        "codename" in p &&
        (p as any).codename === "can_assign_other_staff_to_conversation"
      )
        return true
    }
  } else if (typeof rawPermissions === "string") {
    const lower = rawPermissions.toLowerCase()
    if (lower.includes("can_assign_other_staff_to_conversation") && lower.includes("whatsapp")) {
      return true
    }
  }
  return false
}

// Silence unused-var warnings on legacy helper from old versions.
void silentSuccessWrap

/*
   TODO: FUTURE Django Webhook (requirement #28)
   Django must:
   1. Receive Meta webhook at /api/webhooks/whatsapp/ (raw body + X-Hub-Signature-256)
   2. Validate webhook signature using WHATSAPP_APP_SECRET — NEVER in frontend
   3. Persist incoming message / status change
   4. Update conversation.last_customer_message_at + reply_window_expires_at = now + 24h
   5. Broadcast to Django channels / WebSocket group:
        whatsapp.message.received / whatsapp.message.delivered / whatsapp.message.read / ...
   Frontend subscribes via Django WebSocket auth'd session cookie.
   Meta private credentials NEVER reach the React bundle.
*/

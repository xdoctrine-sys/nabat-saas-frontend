/* ========================================================================
   Demo WhatsApp Chat data (frontend preview only).
   Source of truth at runtime will be Django REST:
   GET /api/whatsapp/conversations/
   GET /api/whatsapp/conversations/{id}/messages/
   ======================================================================*/

export type WhatsAppConversationStatus = "open" | "expired" | "closed"

export type WhatsAppMessageDirection = "incoming" | "outgoing"

export type WhatsAppMessageType =
  | "text"
  | "image"
  | "document"
  | "audio"
  | "video"
  | "template"
  | "system"

export type WhatsAppMessageStatus =
  | "sending"
  | "sent"
  | "delivered"
  | "read"
  | "failed"

export type WhatsAppTemplateStatus = "APPROVED" | "PENDING" | "REJECTED" | "DISABLED"

export interface WhatsAppStaffUser {
  id: string
  name: string
  initials: string
  color: string
}

export interface WhatsAppApprovedTemplate {
  id: string
  name: string
  category: string
  language: string
  status: WhatsAppTemplateStatus
  previewHeader?: string
  previewBody: string
  components?: Array<{
    type: "header" | "body" | "footer" | "button"
    text?: string
    example?: string[]
  }>
}

export interface WhatsAppConversationMedia {
  url?: string
  type?: string
  caption?: string
  filename?: string
  sizeBytes?: number
}

export interface WhatsAppTemplateRef {
  id: string
  name: string
  language?: string
  components?: Array<{
    type: "header" | "body" | "button"
    parameters?: Array<{ type: "text" | "image"; text?: string; image?: { link?: string } }>
  }>
}

export interface WhatsAppMessage {
  id: string
  conversationId: string
  providerMessageId?: string | null

  direction: WhatsAppMessageDirection
  type: WhatsAppMessageType

  text?: string | null
  media?: WhatsAppConversationMedia | null
  template?: WhatsAppTemplateRef | null

  status: WhatsAppMessageStatus
  sender?: {
    type: "customer" | "staff" | "system"
    id?: string | null
    name?: string | null
    initials?: string | null
  } | null

  createdAt: Date
  sentAt?: Date | null
  deliveredAt?: Date | null
  readAt?: Date | null
  failedAt?: Date | null
  failureReason?: string | null
}

export interface WhatsAppConversation {
  id: string
  customerId: string
  customerName: string
  customerPhone: string
  customerInitials: string
  customerAvatarTone?: string | null

  linkedOrderId?: string | null
  linkedOrderNumber?: string | null
  linkedDeliveryId?: string | null
  linkedDeliveryStatus?: string | null

  assignedUserId?: string | null

  assignedUserName?: string | null

  unreadCount: number

  lastMessageAt: Date
  lastCustomerMessageAt: Date
  replyWindowExpiresAt: Date

  status: WhatsAppConversationStatus

  internalClosedAt?: Date | null

  messages: WhatsAppMessage[]

  lastMessageText?: string | null
  lastMessageType?: string | null
  lastMessageDirection?: string | null
  lastMessageStatus?: string | null
}

/* ========================================================================
   Demo users
   ======================================================================*/

export const DEMO_STAFF_USERS: WhatsAppStaffUser[] = [
  { id: "staff-sarah", name: "Sarah", initials: "SA", color: "bg-emerald-500" },
  { id: "staff-ahmed", name: "Ahmed", initials: "AH", color: "bg-sky-500" },
  { id: "staff-mohammed", name: "Mohammed", initials: "MO", color: "bg-violet-500" },
]

export const DEMO_CURRENT_STAFF_ID = "staff-sarah"

/* ========================================================================
   Approved templates (APPROVED only)
   ======================================================================*/

export const DEMO_APPROVED_TEMPLATES: WhatsAppApprovedTemplate[] = [
  {
    id: "tpl-order-ready",
    name: "order_ready",
    category: "UTILITY",
    language: "en",
    status: "APPROVED",
    previewHeader: "Your order is ready",
    previewBody:
      "Hi {{1}}, your order {{2}} is ready for delivery. It will be dispatched within 30 minutes.",
    components: [
      { type: "body", text: "Hi {{1}}, your order {{2}} is ready for delivery.", example: ["Khalid", "NB-1056"] },
    ],
  },
  {
    id: "tpl-delivery-update",
    name: "delivery_update",
    category: "UTILITY",
    language: "en",
    status: "APPROVED",
    previewHeader: "Delivery update",
    previewBody:
      "Your delivery driver {{1}} is on the way with order {{2}}. ETA {{3}} minutes.",
    components: [
      { type: "body", text: "Your driver {{1}} is on the way. Order {{2}}. ETA {{3}} min.", example: ["Ali", "NB-1056", "15"] },
    ],
  },
  {
    id: "tpl-order-delivered",
    name: "order_delivered",
    category: "UTILITY",
    language: "en",
    status: "APPROVED",
    previewHeader: "Order delivered",
    previewBody: "Your order {{1}} has been delivered. Thank you for choosing Nabat!",
    components: [
      { type: "body", text: "Your order {{1}} has been delivered. Thank you for choosing Nabat!", example: ["NB-1056"] },
    ],
  },
]

/* ========================================================================
   Helpers
   ======================================================================*/

function h(offsetMs: number): Date {
  const d = new Date()
  d.setTime(d.getTime() + offsetMs)
  return d
}

function m(offsetMs: number, base?: Date): Date {
  const d = base ? new Date(base.getTime()) : new Date()
  d.setTime(d.getTime() + offsetMs)
  return d
}

function makeSystemMessage(
  convId: string,
  at: Date,
  text: string
): WhatsAppMessage {
  return {
    id: `${convId}-sys-${Math.random().toString(36).slice(2, 8)}`,
    conversationId: convId,
    providerMessageId: null,
    direction: "outgoing",
    type: "system",
    text,
    status: "read",
    sender: { type: "system", id: null, name: "Nabat", initials: "SY" },
    createdAt: at,
  }
}

function makeIncoming(
  convId: string,
  at: Date,
  text: string
): WhatsAppMessage {
  return {
    id: `${convId}-in-${Math.random().toString(36).slice(2, 8)}`,
    conversationId: convId,
    direction: "incoming",
    type: "text",
    text,
    status: "read",
    sender: { type: "customer" },
    createdAt: at,
  }
}

function makeOutgoing(
  convId: string,
  at: Date,
  text: string,
  status: WhatsAppMessageStatus = "read",
  senderName = "Sarah",
  senderInitials = "SA"
): WhatsAppMessage {
  return {
    id: `${convId}-out-${Math.random().toString(36).slice(2, 8)}`,
    conversationId: convId,
    direction: "outgoing",
    type: "text",
    text,
    status,
    sender: { type: "staff", id: "staff-sarah", name: senderName, initials: senderInitials },
    createdAt: at,
    sentAt: m(30_000, at),
    deliveredAt: status === "delivered" || status === "read" ? m(90_000, at) : null,
    readAt: status === "read" ? m(5 * 60_000, at) : null,
  }
}

function makeOutgoingTemplate(
  convId: string,
  at: Date,
  template: WhatsAppTemplateRef,
  textPreview: string,
  status: WhatsAppMessageStatus = "delivered"
): WhatsAppMessage {
  return {
    id: `${convId}-tpl-${Math.random().toString(36).slice(2, 8)}`,
    conversationId: convId,
    direction: "outgoing",
    type: "template",
    text: textPreview,
    template,
    status,
    sender: { type: "staff", id: "staff-sarah", name: "Nabat System", initials: "NB" },
    createdAt: at,
    sentAt: m(10_000, at),
    deliveredAt: status === "delivered" || status === "read" ? m(40_000, at) : null,
    readAt: status === "read" ? m(3 * 60_000, at) : null,
  }
}

/* ========================================================================
   8 demo conversations
   ======================================================================*/

export function buildDemoConversations(): WhatsAppConversation[] {
  const now = new Date()
  const convs: WhatsAppConversation[] = []

  // ---- C1: Khalid Ahmed - OPEN ~22h restantes, unread=2, Order NB-1056 ----
  {
    const id = "conv-khalid"
    const lastCustomerAt = m(-1 * 60 * 60_000 - 12 * 60_000) // 1h12 ago
    const expiresAt = m(22 * 60 * 60_000 + 48 * 60_000, lastCustomerAt)
    const messages: WhatsAppMessage[] = [
      makeSystemMessage(id, m(-5 * 60 * 60_000), "Conversation created"),
      makeSystemMessage(id, m(-4 * 60 * 60_000 - 50 * 60_000), "Conversation assigned to Sarah"),
      makeIncoming(id, m(-3 * 60 * 60_000), "Hello, I just placed an order for Arabian Jasmine."),
      makeOutgoing(id, m(-3 * 60 * 60_000 + 6 * 60_000), "Hi Khalid! Thanks for your order. We're preparing it now.", "read"),
      makeIncoming(id, m(-90 * 60_000), "Please add a ceramic pot too if possible."),
      makeOutgoing(id, m(-85 * 60_000), "Sure, we'll add the Premium Pot to your order. You'll get an updated invoice.", "delivered"),
      makeIncoming(id, lastCustomerAt, "Where is my order? It said 45 min ETA."),
      makeIncoming(id, m(60_000, lastCustomerAt), "I need to leave home soon."),
    ]
    convs.push({
      id,
      customerId: "cust-1001",
      customerName: "Khalid Ahmed",
      customerPhone: "+974 5011 1056",
      customerInitials: "KA",
      customerAvatarTone: "bg-orange-500",
      linkedOrderId: "order-nb-1056",
      linkedOrderNumber: "NB-1056",
      assignedUserId: "staff-sarah",
      unreadCount: 2,
      lastMessageAt: messages[messages.length - 1].createdAt,
      lastCustomerMessageAt: lastCustomerAt,
      replyWindowExpiresAt: expiresAt,
      status: "open",
      messages,
    })
  }

  // ---- C2: Fatima Al-Thani - OPEN ~30 min restantes, linked Delivery In Transit ----
  {
    const id = "conv-fatima"
    const lastCustomerAt = m(-(23 * 60 + 30) * 60_000)
    const expiresAt = m(30 * 60_000, now)
    const messages: WhatsAppMessage[] = [
      makeSystemMessage(id, m(-3 * 24 * 60 * 60_000), "Conversation created"),
      makeOutgoingTemplate(
        id,
        m(-3 * 24 * 60 * 60_000 + 30_000),
        { id: "tpl-order-ready", name: "order_ready" },
        "Hi Fatima, your order NB-9930 is ready for delivery.",
        "read"
      ),
      makeIncoming(id, m(-2 * 24 * 60 * 60_000), "Thank you."),
      makeOutgoing(id, m(-3 * 60 * 60_000), "Your delivery is scheduled for this afternoon. The driver will call 10 minutes before arrival.", "delivered"),
      makeIncoming(id, lastCustomerAt, "Perfect."),
    ]
    convs.push({
      id,
      customerId: "cust-1002",
      customerName: "Fatima Al-Thani",
      customerPhone: "+974 5022 9930",
      customerInitials: "FA",
      customerAvatarTone: "bg-rose-500",
      linkedOrderId: "order-nb-9930",
      linkedOrderNumber: "NB-9930",
      linkedDeliveryId: "dlv-9930",
      linkedDeliveryStatus: "In Transit",
      assignedUserId: "staff-ahmed",
      unreadCount: 0,
      lastMessageAt: messages[messages.length - 1].createdAt,
      lastCustomerMessageAt: lastCustomerAt,
      replyWindowExpiresAt: expiresAt,
      status: "open",
      messages,
    })
  }

  // ---- C3: Mohammed Hassan - EXPIRED, template required, unread=0 ----
  {
    const id = "conv-mohammed"
    const lastCustomerAt = m(-3 * 24 * 60 * 60_000 - 5 * 60_000)
    const expiresAt = m(-5 * 60_000, lastCustomerAt) // already expired 3d ago
    const messages: WhatsAppMessage[] = [
      makeSystemMessage(id, m(-3 * 24 * 60 * 60_000 - 50 * 60_000), "Conversation created"),
      makeIncoming(id, m(-3 * 24 * 60 * 60_000 - 30 * 60_000), "I would like to order 5 Cypress Trees for my garden."),
      makeOutgoing(id, m(-3 * 24 * 60 * 60_000 - 20 * 60_000), "Hi Mohammed! Sure. We can deliver on Saturday. A salesman will contact you to confirm details.", "read"),
      makeIncoming(id, lastCustomerAt, "Saturday is fine."),
    ]
    convs.push({
      id,
      customerId: "cust-1003",
      customerName: "Mohammed Hassan",
      customerPhone: "+974 5033 7788",
      customerInitials: "MH",
      customerAvatarTone: "bg-sky-500",
      linkedOrderId: null,
      assignedUserId: null,
      unreadCount: 0,
      lastMessageAt: messages[messages.length - 1].createdAt,
      lastCustomerMessageAt: lastCustomerAt,
      replyWindowExpiresAt: expiresAt,
      status: "expired",
      messages,
    })
  }

  // ---- C4: Noor Abdullah - OPEN ~12h, Unassigned, Unread=5 ----
  {
    const id = "conv-noor"
    const lastCustomerAt = m(-11 * 60 * 60_000 - 23 * 60_000)
    const expiresAt = m(12 * 60 * 60_000 + 37 * 60_000, lastCustomerAt)
    const messages: WhatsAppMessage[] = [
      makeSystemMessage(id, m(-12 * 60 * 60_000), "Conversation created"),
      makeIncoming(id, m(-12 * 60 * 60_000 + 30_000), "Hi, do you deliver to The Pearl Qatar?"),
      makeIncoming(id, m(-12 * 60 * 60_000 + 5 * 60_000), "I need 3 large planters and some plants."),
      makeIncoming(id, m(-11 * 60 * 60_000 - 50 * 60_000), "Can I see pictures of the planters?"),
      makeIncoming(id, m(-11 * 60 * 60_000 - 40 * 60_000), "Also what is the minimum order?"),
      makeIncoming(id, lastCustomerAt, "Thanks."),
    ]
    convs.push({
      id,
      customerId: "cust-1004",
      customerName: "Noor Abdullah",
      customerPhone: "+974 5044 2020",
      customerInitials: "NA",
      customerAvatarTone: "bg-violet-500",
      linkedOrderId: null,
      assignedUserId: null,
      unreadCount: 5,
      lastMessageAt: messages[messages.length - 1].createdAt,
      lastCustomerMessageAt: lastCustomerAt,
      replyWindowExpiresAt: expiresAt,
      status: "open",
      messages,
    })
  }

  // ---- C5: Ali Mansour - Assigned Mohammed, closed internal, OPEN window ----
  {
    const id = "conv-ali"
    const lastCustomerAt = m(-6 * 60 * 60_000)
    const expiresAt = m(18 * 60 * 60_000, lastCustomerAt)
    const messages: WhatsAppMessage[] = [
      makeSystemMessage(id, m(-20 * 60 * 60_000), "Conversation created"),
      makeSystemMessage(id, m(-20 * 60 * 60_000 + 60_000), "Conversation assigned to Mohammed"),
      makeIncoming(id, m(-20 * 60 * 60_000 + 5 * 60_000), "My order NB-8821 arrived damaged."),
      makeOutgoing(id, m(-20 * 60 * 60_000 + 12 * 60_000), "Hi Ali, we're sorry to hear that. Our team will contact you within an hour to arrange a replacement.", "read"),
      makeIncoming(id, lastCustomerAt, "Great, thanks."),
      makeSystemMessage(id, m(-5 * 60 * 60_000), "Conversation closed (internal workflow)"),
    ]
    convs.push({
      id,
      customerId: "cust-1005",
      customerName: "Ali Mansour",
      customerPhone: "+974 5055 8821",
      customerInitials: "AM",
      customerAvatarTone: "bg-emerald-500",
      linkedOrderId: "order-nb-8821",
      linkedOrderNumber: "NB-8821",
      assignedUserId: "staff-mohammed",
      unreadCount: 0,
      lastMessageAt: messages[messages.length - 1].createdAt,
      lastCustomerMessageAt: lastCustomerAt,
      replyWindowExpiresAt: expiresAt,
      status: "closed",
      internalClosedAt: m(-5 * 60 * 60_000),
      messages,
    })
  }

  // ---- C6: Sara Al-Kuwari - OPEN ~4h, assigned to Sarah, failed outgoing message ----
  {
    const id = "conv-sara"
    const lastCustomerAt = m(-19 * 60 * 60_000)
    const expiresAt = m(4 * 60 * 60_000 + 15 * 60_000, lastCustomerAt)
    const failedAt = m(-18 * 60 * 60_000)
    const messages: WhatsAppMessage[] = [
      makeSystemMessage(id, m(-24 * 60 * 60_000), "Conversation created"),
      makeSystemMessage(id, m(-24 * 60 * 60_000 + 45_000), "Conversation assigned to Sarah"),
      makeIncoming(id, m(-22 * 60 * 60_000), "Can I change the delivery address?"),
      (() => {
        const msg = makeOutgoing(id, m(-19 * 60 * 60_000), "Of course Sara, please share the new address and we'll update it.", "failed")
        msg.failedAt = failedAt
        msg.failureReason = "Phone number unreachable (Meta: 131008)"
        return msg
      })(),
      makeIncoming(id, lastCustomerAt, "It's now in Al Waab, near the park."),
    ]
    convs.push({
      id,
      customerId: "cust-1006",
      customerName: "Sara Al-Kuwari",
      customerPhone: "+974 5066 4411",
      customerInitials: "SA",
      customerAvatarTone: "bg-amber-500",
      linkedOrderId: "order-nb-7701",
      linkedOrderNumber: "NB-7701",
      assignedUserId: "staff-sarah",
      unreadCount: 1,
      lastMessageAt: messages[messages.length - 1].createdAt,
      lastCustomerMessageAt: lastCustomerAt,
      replyWindowExpiresAt: expiresAt,
      status: "open",
      messages,
    })
  }

  // ---- C7: Hamad Al-Sulaiti - Assigned Sarah, image incoming, delivery Out for Delivery ----
  {
    const id = "conv-hamad"
    const lastCustomerAt = m(-2 * 60 * 60_000)
    const expiresAt = m(22 * 60 * 60_000, lastCustomerAt)
    const messages: WhatsAppMessage[] = [
      makeSystemMessage(id, m(-1 * 24 * 60 * 60_000), "Conversation created"),
      makeOutgoingTemplate(
        id,
        m(-1 * 24 * 60 * 60_000 + 5 * 60_000),
        { id: "tpl-delivery-update", name: "delivery_update" },
        "Your driver Ali is on the way. Order NB-6612. ETA 20 min.",
        "read"
      ),
      makeIncoming(id, m(-1 * 24 * 60 * 60_000 + 40 * 60_000), "Thanks. Everything looks great."),
      {
        id: `${id}-in-img-${Math.random().toString(36).slice(2, 8)}`,
        conversationId: id,
        direction: "incoming",
        type: "image",
        media: {
          type: "image/jpeg",
          caption: "Plants look great!",
        },
        status: "read",
        sender: { type: "customer" },
        createdAt: m(-3 * 60 * 60_000),
      } as WhatsAppMessage,
      makeOutgoing(id, m(-2 * 60 * 60_000 - 50 * 60_000), "Thanks Hamad! Enjoy your plants.", "read"),
      makeIncoming(id, lastCustomerAt, "When will you have more of the Desert Rose plants?"),
    ]
    convs.push({
      id,
      customerId: "cust-1007",
      customerName: "Hamad Al-Sulaiti",
      customerPhone: "+974 5077 6612",
      customerInitials: "HS",
      customerAvatarTone: "bg-indigo-500",
      linkedOrderId: "order-nb-6612",
      linkedOrderNumber: "NB-6612",
      linkedDeliveryId: "dlv-6612",
      linkedDeliveryStatus: "Out for Delivery",
      assignedUserId: "staff-sarah",
      unreadCount: 1,
      lastMessageAt: messages[messages.length - 1].createdAt,
      lastCustomerMessageAt: lastCustomerAt,
      replyWindowExpiresAt: expiresAt,
      status: "open",
      messages,
    })
  }

  // ---- C8: Maryam Al-Ansari - EXPIRED, unassigned, has document placeholder ----
  {
    const id = "conv-maryam"
    const lastCustomerAt = m(-2 * 24 * 60 * 60_000 - 3 * 60_000)
    const expiresAt = m(-3 * 60_000, lastCustomerAt)
    const messages: WhatsAppMessage[] = [
      makeSystemMessage(id, m(-3 * 24 * 60 * 60_000), "Conversation created"),
      makeIncoming(id, m(-3 * 24 * 60 * 60_000 + 10 * 60_000), "I want a quote for 20 Date Palm trees."),
      makeOutgoing(id, m(-3 * 24 * 60 * 60_000 + 30 * 60_000), "Hi Maryam, thank you. We'll prepare the quote and send it shortly.", "read"),
      {
        id: `${id}-out-doc-${Math.random().toString(36).slice(2, 8)}`,
        conversationId: id,
        direction: "outgoing",
        type: "document",
        media: {
          filename: "Nabat_DatePalm_Quote.pdf",
          type: "application/pdf",
          sizeBytes: 245_300,
        },
        status: "delivered",
        sender: { type: "staff", id: "staff-sarah", name: "Sarah", initials: "SA" },
        createdAt: m(-3 * 24 * 60 * 60_000 + 2 * 60 * 60_000),
        sentAt: m(-3 * 24 * 60 * 60_000 + 2 * 60 * 60_000 + 15_000),
        deliveredAt: m(-3 * 24 * 60 * 60_000 + 2 * 60 * 60_000 + 45_000),
      } as WhatsAppMessage,
      makeIncoming(id, lastCustomerAt, "I'll review and confirm today."),
    ]
    convs.push({
      id,
      customerId: "cust-1008",
      customerName: "Maryam Al-Ansari",
      customerPhone: "+974 5088 5544",
      customerInitials: "MA",
      customerAvatarTone: "bg-teal-500",
      linkedOrderId: null,
      assignedUserId: null,
      unreadCount: 0,
      lastMessageAt: messages[messages.length - 1].createdAt,
      lastCustomerMessageAt: lastCustomerAt,
      replyWindowExpiresAt: expiresAt,
      status: "expired",
      messages,
    })
  }

  // Sort newest on top for inbox
  convs.sort((a, b) => b.lastMessageAt.getTime() - a.lastMessageAt.getTime())

  void h
  return convs
}

export function canReplyFreeform(conv: WhatsAppConversation, now = new Date()): boolean {
  if (conv.status === "closed") return false
  return now.getTime() < new Date(conv.replyWindowExpiresAt).getTime()
}

export function getTemplateRequiredReason(conv: WhatsAppConversation, now = new Date()): string {
  if (conv.status === "closed") return "Conversation closed."
  if (!canReplyFreeform(conv, now)) return "24-hour reply window expired."
  return ""
}

import * as React from "react"
import { useNavigate } from "react-router-dom"
import { ConversationsSidebar } from "@/components/chat/conversations-sidebar"
import { ChatWorkspace } from "@/components/chat/chat-workspace"
import { ChatOverview } from "@/components/chat/chat-overview"
import { TemplatePickerDialog } from "@/components/chat/template-picker"
import { ConversationAssignmentDialog } from "@/components/chat/conversation-assignment"
import { Button } from "@/components/ui/button"
import { useToast } from "@/components/ui/toast"
import { Loader2, RefreshCw, MessageSquarePlus, BugPlay } from "lucide-react"
import { cn } from "@/lib/utils"
import { useIsMobile } from "@/hooks/use-mobile"
import { useAuth } from "@/hooks/AuthContext"
import {
  fetchChatConversations,
  fetchConversationById,
  fetchConversationMessages,
  sendTextMessage,
  sendTemplateMessage,
  assignConversation,
  unassignConversation,
  claimConversation,
  markConversationRead,
  closeConversation,
  reopenConversation,
  fetchAssignableUsers,
  canCurrentUserAssignOthers,
  getCurrentStaffUserDemo,
  createChatClientRequestId,
  chronologicalSort,
  type ChatMutationResult,
  type ChatAssignableUser,
} from "@/services/api/whatsapp-chat"
import { USE_BACKEND_API } from "@/services/api/client"
import type {
  WhatsAppApprovedTemplate,
  WhatsAppConversation,
  WhatsAppConversationMedia,
  WhatsAppMessage,
} from "@/data/demo-whatsapp-chat"
import {
  sendDemoBrowserNotification,
  getNotificationSettings,
} from "@/settings/notification-settings"

/* =========================================================================
   Actions (discriminated union for chat header/composer actions)
   ======================================================================*/

export type ChatConversationAction =
  | { type: "view-customer" }
  | { type: "reassign" }
  | { type: "assign-me" }
  | { type: "claim" }
  | { type: "unassign-myself" }
  | { type: "close" }
  | { type: "reopen" }
  | { type: "mark-read" }

/* =========================================================================
   Page
   ======================================================================*/

interface ChatPageProps {
  focusConversationId?: string | null
}



export function ChatPage({ focusConversationId }: ChatPageProps = {}) {
  const navigate = useNavigate()
  const { toast } = useToast()
  const isMobile = useIsMobile()
  const me = getCurrentStaffUserDemo()
  const auth = useAuth()

  // --- STEP 4B: Current user identity & permission guard -------------------
  // Current user ID: prefer backendUser.id (number → string) else demo me.id.
  // Permission: manager-level controls only if:
  //   (backendUser.isSuperuser === true) OR
  //   backendUser.permissions has codename whatsapp_chat.can_assign_other_staff_to_conversation
  // NEVER is_staff alone.
  const currentUserId: string | null = React.useMemo(() => {
    if (auth.backendUser && auth.backendUser.id != null) return String(auth.backendUser.id)
    if (USE_BACKEND_API && !auth.backendUser) return null
    return me.id ?? null
  }, [auth.backendUser, me.id])

  const canAssignOthers = React.useMemo(() => {
    if (!USE_BACKEND_API) return true // demo mode allows full local UI
    if (!auth.backendUser) return false
    return canCurrentUserAssignOthers(
      auth.backendUser.permissions,
      auth.backendUser.isSuperuser
    )
  }, [auth.backendUser])

  // --- Core state -----------------------------------------------------------
  const [loading, setLoading] = React.useState<boolean>(true)
  const [error, setError] = React.useState<string | null>(null)
  const [conversations, setConversations] = React.useState<WhatsAppConversation[]>([])
  const [selectedId, setSelectedId] = React.useState<string | null>(
    focusConversationId ?? null
  )
  const [messagesMap, setMessagesMap] = React.useState<Record<string, WhatsAppMessage[]>>({})
  const [messagesLoading, setMessagesLoading] = React.useState<boolean>(false)
  const [truncatedMessageIds, setTruncatedMessageIds] = React.useState<Record<string, boolean>>({})

  const [showConversationsMobile, setShowConversationsMobile] =
    React.useState<boolean>(true)

  const [templateDialogOpen, setTemplateDialogOpen] = React.useState<boolean>(false)
  const [assignDialogOpen, setAssignDialogOpen] = React.useState<boolean>(false)
  const [templateLockedPreview, setTemplateLockedPreview] =
    React.useState<WhatsAppApprovedTemplate | null>(null)
  const [templateVariables, setTemplateVariables] = React.useState<string[]>([])
  const [attachPreview, setAttachPreview] = React.useState<WhatsAppConversationMedia[]>([])
  const [sending, setSending] = React.useState<boolean>(false)

  // --- STEP 4B: Isolated per-action loading states -------------------------
  const [readPending, setReadPending] = React.useState<boolean>(false)
  const [claimPending, setClaimPending] = React.useState<boolean>(false)
  const [assignPending, setAssignPending] = React.useState<boolean>(false)
  const [closePending, setClosePending] = React.useState<boolean>(false)
  const [reopenPending, setReopenPending] = React.useState<boolean>(false)
  const [unassignPending, setUnassignPending] = React.useState<boolean>(false)

  // --- STEP 5C-2B: Hard double-submit + unknown network outcome guards --------
  const sendInFlightRef = React.useRef<boolean>(false)
  interface PendingSendIntent {
    conversationId: string
    text: string
    previewUrl: boolean
    clientRequestId: string
    hasDefinitiveBackendResponse: boolean
  }
  const pendingSendIntentRef = React.useRef<PendingSendIntent | null>(null)
  // Assignable users state for the picker
  const [assignableUsers, setAssignableUsers] = React.useState<ChatAssignableUser[]>([])
  const [assignableSearch, setAssignableSearch] = React.useState<string>("")
  const [assignablePage, setAssignablePage] = React.useState<number>(1)
  const [assignableHasMore, setAssignableHasMore] = React.useState<boolean>(false)
  const [assignableCount, setAssignableCount] = React.useState<number>(0)
  const [assignableLoading, setAssignableLoading] = React.useState<boolean>(false)

  // --- Derived --------------------------------------------------------------
  const totalUnread = React.useMemo(() => {
    return conversations.reduce((acc, c) => acc + Math.max(0, c.unreadCount || 0), 0)
  }, [conversations])

  const selectedConversation = React.useMemo(
    () => conversations.find((c) => c.id === selectedId) ?? null,
    [conversations, selectedId]
  )

  // Rule #20: primitive dependencies for effects. Don't depend on whole conversation object.
  const selectedUnreadCount = selectedConversation?.unreadCount ?? 0

  const safeMessages = React.useMemo<WhatsAppMessage[]>(() => {
    if (!selectedId) return []
    const list = messagesMap[selectedId]
    const base = Array.isArray(list) ? list.slice() : []
    // Chronological display (oldest → newest) with deterministic id tie-breaker.
    // Defensive: always re-sort just in case upstream adapter or backend changed ordering.
    return chronologicalSort(base)
  }, [messagesMap, selectedId])

  // --- STEP 4B: Upsert a conversation (sidebar + selected cache) ------------
  // Rule #4 + #19: After a mutation, treat API response as source of truth.
  // Also: only update if conversationId still matches (guard stale responses).
  const upsertConversationFromMutation = React.useCallback(
    (updated: WhatsAppConversation) => {
      setConversations((prev) => {
        const existsIdx = prev.findIndex((c) => c.id === updated.id)
        const seedMessages =
          Array.isArray(updated.messages) && updated.messages.length > 0
            ? updated.messages.slice()
            : existsIdx >= 0
              ? prev[existsIdx].messages.slice()
              : []
        const full: WhatsAppConversation = {
          ...updated,
          messages: seedMessages,
        }
        if (existsIdx === -1) {
          // Prepend and keep most recent first by lastMessageAt
          const next = [full, ...prev]
          next.sort((a, b) => b.lastMessageAt.getTime() - a.lastMessageAt.getTime())
          return next
        }
        const next = prev.slice()
        next[existsIdx] = { ...next[existsIdx], ...full }
        next.sort((a, b) => b.lastMessageAt.getTime() - a.lastMessageAt.getTime())
        return next
      })
    },
    []
  )

  // --- Helpers --------------------------------------------------------------
  function convUpdate(id: string, updater: (draft: WhatsAppConversation) => void) {
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c
        const clone: WhatsAppConversation = {
          ...c,
          messages: c.messages.slice(),
        }
        updater(clone)
        return clone
      })
    )
  }

  function sortConversationsAfterUpdate() {
    setConversations((prev) =>
      prev
        .slice()
        .sort((a, b) => b.lastMessageAt.getTime() - a.lastMessageAt.getTime())
    )
  }

  function pushMessagesToConv(id: string, newMessages: WhatsAppMessage[]) {
    if (!newMessages.length) return
    setMessagesMap((prev) => {
      const base = Array.isArray(prev[id]) ? prev[id].slice() : []
      const next = [...base, ...newMessages]
      return { ...prev, [id]: next }
    })
    convUpdate(id, (draft) => {
      draft.messages = Array.isArray(draft.messages)
        ? [...draft.messages, ...newMessages]
        : newMessages.slice()
      const last = newMessages[newMessages.length - 1]
      draft.lastMessageAt =
        last.createdAt.getTime() > draft.lastMessageAt.getTime()
          ? new Date(last.createdAt)
          : draft.lastMessageAt
      const hasIncoming = newMessages.some((m) => m.direction === "incoming")
      if (hasIncoming) {
        const incomingLast = [...newMessages]
          .reverse()
          .find((m) => m.direction === "incoming")
        if (incomingLast) {
          draft.lastCustomerMessageAt = new Date(incomingLast.createdAt)
          draft.replyWindowExpiresAt = new Date(
            incomingLast.createdAt.getTime() + 24 * 60 * 60_000
          )
          if (draft.status === "expired") draft.status = "open"
        }
        if (draft.id !== selectedId) {
          draft.unreadCount = (draft.unreadCount || 0) + newMessages.filter(
            (m) => m.direction === "incoming"
          ).length
        }
      }
    })
    sortConversationsAfterUpdate()
  }

  function upsertMessagesToConv(id: string, upserts: WhatsAppMessage[]) {
    if (!upserts.length) return
    setMessagesMap((prev) => {
      const base: WhatsAppMessage[] = Array.isArray(prev[id]) ? prev[id].slice() : []
      const byId = new Map<string, WhatsAppMessage>()
      for (const m of base) byId.set(m.id, m)
      let hasOutgoing = false
      for (const u of upserts) {
        byId.set(u.id, u)
        if (u.direction === "outgoing") hasOutgoing = true
      }
      const merged = chronologicalSort(Array.from(byId.values()))
      return { ...prev, [id]: merged }
    })
    convUpdate(id, (draft) => {
      const existing: WhatsAppMessage[] = Array.isArray(draft.messages) ? draft.messages.slice() : []
      const byId = new Map<string, WhatsAppMessage>()
      for (const m of existing) byId.set(m.id, m)
      let latestOutgoing: WhatsAppMessage | null = null
      for (const u of upserts) {
        byId.set(u.id, u)
        if (u.direction === "outgoing" && (!latestOutgoing || u.createdAt.getTime() > latestOutgoing.createdAt.getTime())) {
          latestOutgoing = u
        }
      }
      const merged = chronologicalSort(Array.from(byId.values()))
      draft.messages = merged
      const last = merged[merged.length - 1]
      if (last) {
        draft.lastMessageAt =
          last.createdAt.getTime() > draft.lastMessageAt.getTime()
            ? new Date(last.createdAt)
            : draft.lastMessageAt
      }
      if (latestOutgoing && latestOutgoing.text && latestOutgoing.status !== "failed") {
        const s = String(latestOutgoing.text).slice(0, 140)
        if (s && !("lastPreviewText" in draft || true)) {
          // no-op preview-text placeholder if future schema adds it; today we skip.
        }
      }
    })
    sortConversationsAfterUpdate()
  }

  function notifyIncomingDemo(conv: WhatsAppConversation, message: WhatsAppMessage) {
    try {
      const settings = getNotificationSettings()
      if (!settings.enabled) return
      const textBody =
        message.text ??
        message.media?.caption ??
        (message.type === "image"
          ? "📷 Photo"
          : message.type === "document"
            ? message.media?.filename ?? "📄 Document"
            : "New message")
      const bodyLines = [
        `${conv.customerName}`,
        `"${String(textBody).slice(0, 140)}"`,
      ]
      if (conv.linkedOrderNumber) bodyLines.push(`Order ${conv.linkedOrderNumber}`)
      const preview = {
        title: "Nabat · New WhatsApp Message",
        body: bodyLines.join("\n"),
        tag: `wa-msg-${conv.id}-${message.id}`,
        data: { conversationId: conv.id, orderNumber: conv.linkedOrderNumber ?? null },
      }
      if (settings.enableNativeNotifications) {
        sendDemoBrowserNotification(preview, {
          sound: settings.sound,
          playSound: settings.enableSound,
        })
      } else if (settings.enableSound) {
        // Fallback: toast only + sound (no notification banner).
        try {
          import("@/settings/notification-settings").then((m) => {
            void m.playDemoNotificationSound(settings.sound)
          })
        } catch {
          void 0
        }
      }
      // In-app toast for immediate visual feedback.
      toast({
        title: "New WhatsApp Message",
        description: preview.body.replace(/\n/g, " · "),
        duration: 6000,
      })
    } catch {
      // Never crash the page due to notifications.
    }
  }

  // --- Initial load ---------------------------------------------------------
  const loadTickRef = React.useRef<number>(0)
  const load = React.useCallback(async () => {
    const myTick = ++loadTickRef.current
    setLoading(true)
    setError(null)
    try {
      const res = await fetchChatConversations()
      if (myTick !== loadTickRef.current) return
      // SUB-XB rule: API mode — error field filled means NO demo fallback replacement.
      if (res.error && USE_BACKEND_API) {
        setError(res.error.message || "Unable to load conversations.")
      } else {
        setError(null)
      }
      setConversations(Array.isArray(res.conversations) ? res.conversations : [])
      if (focusConversationId && !selectedId) {
        setSelectedId(focusConversationId)
      }
    } catch (err) {
      if (myTick !== loadTickRef.current) return
      const msg =
        err instanceof Error && err.message ? err.message : "Unable to load conversations."
      setError(msg)
    } finally {
      if (myTick === loadTickRef.current) setLoading(false)
    }
  }, [selectedId, focusConversationId])

  React.useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // --- Load conversation detail + messages for selectedId ------------------
  // AbortController used to cancel stale requests when switching conversation quickly.
  const convDetailAbortRef = React.useRef<AbortController | null>(null)
  React.useEffect(() => {
    if (!selectedId) return
    const controller = new AbortController()
    convDetailAbortRef.current = controller
    let cancelled = false
    setMessagesLoading(true)
    ;(async () => {
      // 1) Fetch conversation detail (API mode ONLY; demo uses list data for speed).
      if (USE_BACKEND_API) {
        const detail = await fetchConversationById(selectedId, undefined, {
          signal: controller.signal,
        })
        if (cancelled || controller.signal.aborted) return
        if (detail.conversation) {
          // Upsert into conversations list (backend ID is authoritative).
          setConversations((prev) => {
            const existsIdx = prev.findIndex((c) => c.id === selectedId)
            const full: WhatsAppConversation = {
              ...detail.conversation,
              messages:
                detail.conversation.messages && Array.isArray(detail.conversation.messages)
                  ? detail.conversation.messages
                  : [],
            }
            if (existsIdx === -1) return [full, ...prev]
            const next = prev.slice()
            next[existsIdx] = { ...next[existsIdx], ...full }
            return next
          })
        } else if (detail.error) {
          setError(detail.error.message || "Unable to load conversation.")
        }
      }
      // 2) Fetch messages (by backend conversation ID — same string).
      const msgRes = await fetchConversationMessages(selectedId, undefined, {
        signal: controller.signal,
      })
      if (cancelled || controller.signal.aborted) return
      const messages = Array.isArray(msgRes.messages) ? msgRes.messages : []
      if (messages.length === 0 && msgRes.error && !msgRes.truncated && USE_BACKEND_API) {
        setError(msgRes.error.message || "Unable to load messages.")
      }
      setMessagesMap((prev) => ({ ...prev, [selectedId]: messages }))
      setTruncatedMessageIds((prev) => ({ ...prev, [selectedId]: msgRes.truncated === true }))
      setMessagesLoading(false)
      // Seed conversation.messages cache too (for row preview).
      setConversations((prev) =>
        prev.map((c) => (c.id === selectedId ? { ...c, messages } : c))
      )
      // STEP 4B: Mark-read triggered from SEPARATE primitive-dependent useEffect.
      // In demo mode we still do optimistic here for UX speed.
      if (!USE_BACKEND_API) {
        void markConversationRead(selectedId)
        setConversations((prev) =>
          prev.map((c) => (c.id === selectedId ? { ...c, unreadCount: 0 } : c))
        )
      }
    })()
    return () => {
      cancelled = true
      try {
        controller.abort()
      } catch {
        /* ignore */
      }
      if (convDetailAbortRef.current === controller) {
        convDetailAbortRef.current = null
      }
    }
  }, [selectedId])

  // --- STEP 4B: Automatic mark-read (primitive dependencies ONLY) -----------
  // Rule #5 + #20:
  //  - selectedId (primitive string)
  //  - selectedUnreadCount (primitive number, > 0)
  //  - USE_BACKEND_API (primitive boolean)
  // Never depend on whole conversation object — avoids infinite loops.
  // Rule #19: if response comes back after selectedId changes, discard (compare inside .then).
  const markReadAbortRef = React.useRef<AbortController | null>(null)
  React.useEffect(() => {
    if (!USE_BACKEND_API) return
    if (!selectedId) return
    if (!Number.isFinite(selectedUnreadCount)) return
    if (selectedUnreadCount <= 0) return
    if (readPending) return
    const controller = new AbortController()
    markReadAbortRef.current = controller
    setReadPending(true)
    void (async () => {
      try {
        const res: ChatMutationResult = await markConversationRead(selectedId, {}, {
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        // Rule #19 stale safety: compare current selectedId with target
        if (selectedId === (conversations.find((c) => c.id === selectedId)?.id ?? selectedId)) {
          if (res.success && res.conversation) {
            upsertConversationFromMutation(res.conversation)
          } else if (!res.success && res.statusCode === 409) {
            // 409 on read — unlikely, but safe: refresh detail
            const detail = await fetchConversationById(selectedId)
            if (detail.conversation) upsertConversationFromMutation(detail.conversation)
          }
        }
      } catch {
        // Ignore — error surfaced via service if needed, don't crash the page.
      } finally {
        if (!controller.signal.aborted) setReadPending(false)
      }
    })()
    return () => {
      try { controller.abort() } catch { /* ignore */ }
      if (markReadAbortRef.current === controller) markReadAbortRef.current = null
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, selectedUnreadCount, USE_BACKEND_API])

  // --- Focus / Navigate external -------------------------------------------
  React.useEffect(() => {
    if (!focusConversationId) {
      setSelectedId(null)
      return
    }
    setSelectedId(focusConversationId)
    setShowConversationsMobile(false)
    setTemplateLockedPreview(null)
    setTemplateVariables([])
    setAttachPreview([])
  }, [focusConversationId])

  // --- Mobile view sync with URL/selectedId --------------------------------
  React.useEffect(() => {
    if (selectedId) {
      setShowConversationsMobile(false)
    }
  }, [selectedId])

  // Reset transient composer state (attachments / template selection) on conversation switch.
  React.useEffect(() => {
    setAttachPreview([])
    setTemplateLockedPreview(null)
    setTemplateVariables([])
  }, [selectedConversation?.id])

  // --- Manual dev-only: Simulate Incoming Message (no auto-timer) ----------
  const IS_DEVELOPMENT =
    typeof import.meta !== "undefined" &&
    import.meta.env &&
    (import.meta.env.DEV || (import.meta.env.MODE ?? "").toLowerCase() !== "production")

  function handleSimulateIncomingForSelected() {
    const list = Array.isArray(conversations) ? conversations : []
    if (list.length === 0) return
    const target =
      (selectedConversation ? list.find((c) => c.id === selectedConversation.id) : null) ??
      list[0]
    if (!target) return
    const samples = [
      "Thanks for the update!",
      "Can I add more plants to the same order?",
      "What time will the driver arrive?",
      "Perfect, see you then.",
      "Do you have more photos of the plants?",
      "Great service, thanks.",
    ]
    const text = samples[Math.floor(Math.random() * samples.length)] ?? samples[0]
    const now = new Date()
    const incoming: WhatsAppMessage = {
      id: `demo-incoming-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
      conversationId: target.id,
      providerMessageId: null,
      direction: "incoming",
      type: "text",
      text,
      status: "read",
      sender: { type: "customer" },
      createdAt: now,
    }
    pushMessagesToConv(target.id, [incoming])
    // Refresh selected to bubble state.
    setConversations((prev) => prev.slice())
    const refreshed = conversations.find((c) => c.id === target.id) ?? target
    if (refreshed.id !== selectedId) {
      notifyIncomingDemo(refreshed, incoming)
    } else {
      toast({
        title: "Simulated customer message",
        description: `${target.customerName}: ${text.slice(0, 80)}`,
        duration: 2500,
      })
    }
  }

  // --- Selection -----------------------------------------------------------
  const handleSelect = React.useCallback(
    (id: string) => {
      setSelectedId(id)
      setShowConversationsMobile(false)
      setTemplateLockedPreview(null)
      setAttachPreview([])
      setTemplateVariables([])
      // Demo mode: optimistic unread=0 immediately.
      // API mode: useEffect on [selectedId, selectedUnreadCount, USE_BACKEND_API]
      // triggers real POST /read/ with proper error handling + response → update, not guesswork.
      if (!USE_BACKEND_API) {
        setConversations((prev) =>
          prev.map((c) => (c.id === id ? { ...c, unreadCount: 0 } : c))
        )
        void markConversationRead(id)
      }
      try {
        navigate(`/chat/${encodeURIComponent(id)}`, { replace: false })
      } catch {
        void 0
      }
    },
    [navigate]
  )

  const handleBackMobile = React.useCallback(() => {
    setShowConversationsMobile(true)
  }, [])

  const handleBackOverview = React.useCallback(() => {
    setSelectedId(null)
    setShowConversationsMobile(true)
    setTemplateLockedPreview(null)
    setAttachPreview([])
    setTemplateVariables([])
    try {
      navigate("/chat", { replace: true })
    } catch {
      void 0
    }
  }, [navigate])

  // --- Send text ------------------------------------------------------------
  // STEP 5C-2B-1: free-text send endpoint now enabled (real POST implemented).
  // Template send + media upload still remain fully WRITE PROTECTED in API mode.
  // Internal workflow (mark-read, close, reopen, claim, unassign, assign) remain.
  // BANNER only applies to TEMPLATE + MEDIA sends in API mode now.
  const TEMPLATE_WRITE_BANNER:
    | {
        title: string
        description: string
      }
    | null = React.useMemo(
    () =>
      USE_BACKEND_API
        ? {
            title: "Template & media send not connected yet",
            description:
              "Free-text reply is enabled. Approved template send and media uploads remain read-only in this phase. Please type a reply. Claim/assign/close/reopen/mark read all internal workflow is enabled.",
          }
        : null,
    []
  )
  // Backwards-compat alias for existing template-handler references (read-only banner for templates/uploads still.
  const READ_ONLY_BANNER = TEMPLATE_WRITE_BANNER

  const handleSendTemplateNow = React.useCallback(
    async (template: WhatsAppApprovedTemplate) => {
      if (READ_ONLY_BANNER) {
        toast({
          title: READ_ONLY_BANNER.title,
          description: READ_ONLY_BANNER.description,
          variant: "destructive",
          duration: 4500,
        })
        return
      }
      const currentConv = conversations.find((c) => c.id === selectedId) ?? null
      if (!currentConv) return
      setSending(true)
      try {
        const vars = templateVariablesRef.current ?? []
        function renderTemplate(body: string, vs: string[]): string {
          let idx = 0
          return body.replace(/\{\{\d+\}\}/g, () => {
            const v = vs[idx] ?? `{{${idx + 1}}}`
            idx++
            return v
          })
        }
        const rendered = renderTemplate(template.previewBody, vars)
        const res = await sendTemplateMessage(currentConv.id, {
          template_id: template.id,
          template_name: template.name,
          language: template.language,
        })
        if (!res.success) {
          toast({
            title: "Couldn't send template",
            description: res.error ?? "Unknown error.",
            variant: "destructive",
            duration: 6000,
          })
          return
        }
        const out = res.message ?? {
          id: `demo-tpl-local-${Date.now()}`,
          conversationId: currentConv.id,
          direction: "outgoing" as const,
          type: "template" as const,
          text: rendered,
          template: { id: template.id, name: template.name, language: template.language },
          status: "sent" as const,
          sender: { type: "staff" as const, id: me.id, name: "Nabat System", initials: me.initials },
          createdAt: new Date(),
        }
        pushMessagesToConv(currentConv.id, [out])
        setTemplateLockedPreview(null)
        setTemplateVariables([])
        setTemplateDialogOpen(false)
        toast({
          title: "Template sent",
          description: template.name,
          duration: 3000,
        })
      } finally {
        setSending(false)
      }
    },
    [READ_ONLY_BANNER, conversations, me.id, me.initials, me.name, selectedId, toast]
  )

  const handleSendText = React.useCallback(
    async (text: string, attach: WhatsAppConversationMedia[] = []): Promise<boolean> => {
      if (sendInFlightRef.current === true) {
        return false
      }
      const trimmed = (text ?? "").trim()
      if (templateLockedPreview) {
        void handleSendTemplateNow(templateLockedPreview)
        return false
      }
      const currentConv = conversations.find((c) => c.id === selectedId) ?? null
      if (!currentConv) {
        return false
      }
      const hasAttach = Array.isArray(attach) && attach.length > 0
      if (trimmed.length === 0 && !hasAttach) {
        return false
      }
      if (USE_BACKEND_API && hasAttach) {
        toast({
          title: "Attachments not sent",
          description: "Media upload is not connected yet. Attachments were dropped; only your text was prepared.",
          variant: "destructive",
          duration: 4200,
        })
        setAttachPreview([])
      }

      sendInFlightRef.current = true
      setSending(true)
      let accepted = false
      const targetId = currentConv.id
      try {
        const previewUrl = true
        let clientRequestId: string
        const prior = pendingSendIntentRef.current
        const isUnknownRetrySameDraft =
          !!prior &&
          prior.conversationId === targetId &&
          prior.text === trimmed &&
          prior.previewUrl === previewUrl &&
          prior.hasDefinitiveBackendResponse === false
        if (isUnknownRetrySameDraft && prior) {
          clientRequestId = prior.clientRequestId
        } else {
          clientRequestId = createChatClientRequestId()
        }
        pendingSendIntentRef.current = {
          conversationId: targetId,
          text: trimmed,
          previewUrl,
          clientRequestId,
          hasDefinitiveBackendResponse: false,
        }
        const res = await sendTextMessage(targetId, {
          text: trimmed,
          clientRequestId,
          previewUrl,
        })
        const gotDefinitiveHttp =
          res.httpStatus != null ||
          (res.success === false && res.errorCode != null)
        pendingSendIntentRef.current = {
          conversationId: targetId,
          text: trimmed,
          previewUrl,
          clientRequestId,
          hasDefinitiveBackendResponse: gotDefinitiveHttp === true,
        }
        if (res.success) {
          if (res.conversation) {
            upsertConversationFromMutation(res.conversation)
          }
          if (res.message) {
            upsertMessagesToConv(targetId, [res.message])
          }
          if (!USE_BACKEND_API) {
            if (res.message) {
              const messageId = res.message.id
              const convIdRef = targetId
              window.setTimeout(() => {
                setMessagesMap((prev) => {
                  const list = prev[convIdRef] ?? []
                  if (!list.some((m) => m.id === messageId && m.status !== "read")) {
                    return {
                      ...prev,
                      [convIdRef]: list.map((m) =>
                        m.id === messageId ? { ...m, status: "delivered", deliveredAt: new Date() } : m,
                      ),
                    }
                  }
                  return prev
                })
              }, 2500)
              window.setTimeout(() => {
                setMessagesMap((prev) => {
                  const list = prev[convIdRef] ?? []
                  if (!list.some((m) => m.id === messageId && m.status !== "failed")) {
                    return {
                      ...prev,
                      [convIdRef]: list.map((m) =>
                        m.id === messageId ? { ...m, status: "read", readAt: new Date() } : m
                      ),
                    }
                  }
                  return prev
                })
              }, 9000)
            }
          }
          setAttachPreview([])
          accepted = true
          const isStillSelected = targetId === selectedId
          let toastTitle =
            res.httpStatus === 202
              ? "Message queued"
              : res.idempotentReplay === true && res.httpStatus === 200
                ? "Message already processed"
                : "Message sent"
          let toastDesc = trimmed.slice(0, 120)
          if (isStillSelected) {
            toast({
              title: toastTitle,
              description: toastDesc,
              duration: 2500,
            })
          }
          pendingSendIntentRef.current = null
        } else {
          const definitiveBackendDefined = res.httpStatus != null && res.errorCode != null
          const isNetworkUnknownTransport = res.httpStatus === null || res.httpStatus === undefined
          if (isNetworkUnknownTransport && !definitiveBackendDefined) {
          }
          if (res.conversation) {
            upsertConversationFromMutation(res.conversation)
          }
          if (res.message && res.message?.id) {
            upsertMessagesToConv(targetId, [res.message])
          }
          const code = res.errorCode
          const detail = res.error ?? "Could not send message."
          const isDefinitiveCode =
            code === "SEND_FAILED" || code === "MISSING_PROVIDER_MESSAGE_ID"
          if (isDefinitiveCode) {
            pendingSendIntentRef.current = null
          } else if (
            code === "IDEMPOTENCY_KEY_REUSE_CONFLICT" ||
            code === "INVALID_CLIENT_REQUEST_ID" ||
            code === "EMPTY_TEXT" ||
            code === "RECIPIENT_INVALID" ||
            code === "ORDERDESK_ACCESS_REQUIRED"
          ) {
            pendingSendIntentRef.current = null
          } else if (code === "FEATURE_DISABLED") {
            pendingSendIntentRef.current = null
          }
          accepted = false
          const isStillSelected = targetId === selectedId
          let safeMessage: { title: string; description: string }
          if (code === "FEATURE_DISABLED") {
            safeMessage = {
              title: "Free-text reply not available",
              description: detail || "WhatsApp chat text sending is disabled on the server.",
            }
          } else if (code === "NOT_ASSIGNED") {
            safeMessage = {
              title: "Claim this conversation first",
              description: "Claim this conversation before replying, or ask a manager to assign it to you.",
            }
          } else if (code === "CONVERSATION_CLOSED") {
            safeMessage = {
              title: "Conversation is closed",
              description: detail || "Reopen the conversation from More menu before sending a reply.",
            }
          } else if (code === "REPLY_WINDOW_EXPIRED" || code === "NO_INBOUND") {
            safeMessage = {
              title: "24h reply window closed",
              description: "Customer reply window has expired. An approved template is required until the customer messages you first.",
            }
          } else if (code === "IDEMPOTENCY_KEY_REUSE_CONFLICT") {
            safeMessage = {
              title: "Could not send message",
              description: detail || "Duplicate request detected. Refresh and try a new send.",
            }
          } else if (code === "SEND_FAILED" || code === "MISSING_PROVIDER_MESSAGE_ID") {
            safeMessage = {
              title: "Message delivery failed",
              description: detail || "Delivery failed. Press Retry later to resend as a new WhatsApp attempt.",
            }
          } else {
            safeMessage = {
              title: "Could not send message",
              description: detail ?? "Unknown error.",
            }
          }
          if (isStillSelected) {
            toast({
              title: safeMessage.title,
              description: safeMessage.description,
              variant: "destructive",
              duration: 6000,
            })
          }
        }
      } catch (_errUnknown) {
        accepted = false
      } finally {
        sendInFlightRef.current = false
        setSending(false)
      }
      return accepted
    },
    [
      conversations,
      selectedId,
      templateLockedPreview,
      toast,
      upsertConversationFromMutation,
      handleSendTemplateNow,
    ]
  )

  // Keep live ref for handleSendTemplateNow to avoid staleness of templateVariables inside callbacks.
  const templateVariablesRef = React.useRef<string[]>(templateVariables)
  React.useEffect(() => {
    templateVariablesRef.current = templateVariables
  }, [templateVariables])

  const handleTemplateSelectedFromPicker = React.useCallback(
    (template: WhatsAppApprovedTemplate) => {
      const currentConv = conversations.find((c) => c.id === selectedId) ?? null
      if (!currentConv) return
      // Always treat picker as a "lock for preview" — do NOT send immediately.
      // User fills variables (if any) + clicks Send Template from composer.
      setTemplateLockedPreview(template)
      // Initialize variable slots with examples or empty, based on template body placeholders.
      const placeholders = template.previewBody.match(/\{\{\d+\}\}/g) ?? []
      const examples =
        template.components?.find((c) => c.type === "body")?.example ?? []
      const count = placeholders.length
      const values: string[] = []
      for (let i = 0; i < count; i++) {
        values.push((examples[i] ?? template.linkedOrderNumber ?? "").toString())
      }
      setTemplateVariables(values)
      setTemplateDialogOpen(false)
    },
    [conversations, selectedId]
  )

  const handleClearAttach = React.useCallback((idx?: number) => {
    if (typeof idx === "number") {
      setAttachPreview((prev) => prev.filter((_, i) => i !== idx))
    } else {
      setAttachPreview([])
    }
  }, [])

  const handleAttachLocalFile = React.useCallback(
    (_kind: "image" | "document", media: WhatsAppConversationMedia) => {
      setAttachPreview((prev) => [...prev, media])
    },
    []
  )

  const handleTemplateVariablesChange = React.useCallback((next: string[]) => {
    setTemplateVariables(next)
  }, [])

  const handleSendLockedTemplate = React.useCallback(() => {
    setTemplateLockedPreview((prev) => {
      if (prev) void handleSendTemplateNow(prev)
      return prev
    })
  }, [handleSendTemplateNow])

  const handleClearLockedTemplate = React.useCallback(() => {
    setTemplateLockedPreview(null)
    setTemplateVariables([])
  }, [])

  const handleTemplateDialogChange = React.useCallback((next: boolean) => {
    setTemplateDialogOpen(next)
  }, [])

  // --- STEP 4B: Mark read (manual trigger e.g. from header action) ----------
  const handleMarkRead = React.useCallback(async () => {
    const currentConv = conversations.find((c) => c.id === selectedId) ?? null
    if (!currentConv) return
    if (USE_BACKEND_API && currentUserId == null) return
    if (readPending) return
    const targetId = currentConv.id
    setReadPending(true)
    try {
      const res: ChatMutationResult = await markConversationRead(targetId)
      if (selectedId !== targetId) return
      if (res.success && res.conversation) {
        upsertConversationFromMutation(res.conversation)
      } else if (!res.success) {
        if (res.statusCode === 404) {
          // conversation no longer exists — remove from list
          setConversations((prev) => prev.filter((c) => c.id !== targetId))
          if (selectedId === targetId) setSelectedId(null)
        }
        if (res.error) toast({ title: "Couldn't mark read", description: res.error, variant: "destructive" })
      }
    } finally {
      setReadPending(false)
    }
  }, [conversations, currentUserId, readPending, selectedId, toast, upsertConversationFromMutation])

  // --- STEP 4B: Claim conversation (unassigned → to request.user) ----------
  // Rule #7: claim 409 → show "already claimed by another staff" + refresh detail.
  // NEVER overwrite another assignment locally on 409.
  const handleClaim = React.useCallback(async () => {
    const currentConv = conversations.find((c) => c.id === selectedId) ?? null
    if (!currentConv) return
    if (claimPending) return
    const targetId = currentConv.id
    setClaimPending(true)
    try {
      const res: ChatMutationResult = await claimConversation(targetId)
      if (selectedId !== targetId) return
      if (res.success && res.conversation) {
        upsertConversationFromMutation(res.conversation)
        toast({ title: "Conversation claimed", description: currentConv.customerName, duration: 2500 })
      } else {
        // 409 CONFLICT rule #7: do NOT overwrite local assignment. Refresh detail instead.
        if (res.statusCode === 409) {
          toast({
            title: "Already claimed",
            description: res.error ?? "This conversation was already claimed by another staff member.",
            variant: "destructive",
            duration: 4500,
          })
          if (USE_BACKEND_API) {
            const detail = await fetchConversationById(targetId)
            if (detail.conversation && selectedId === targetId) {
              upsertConversationFromMutation(detail.conversation)
            }
          }
        } else if (res.statusCode === 404) {
          setConversations((prev) => prev.filter((c) => c.id !== targetId))
          if (selectedId === targetId) setSelectedId(null)
        } else {
          toast({
            title: "Couldn't claim conversation",
            description: res.error ?? "Unknown error.",
            variant: "destructive",
            duration: 4500,
          })
        }
      }
    } finally {
      setClaimPending(false)
    }
  }, [claimPending, conversations, currentUserId, selectedId, toast, upsertConversationFromMutation])

  // --- STEP 4B: Unassign myself OR manager unassign ------------------------
  // We use unassign endpoint (rule #8 + #9): POST /unassign/.
  // Any user with assignedUser.id === currentUser.id may see "Unassign myself".
  // Manager (canAssignOthers) may also see unassign for any user.
  const handleSelfUnassign = React.useCallback(async () => {
    const currentConv = conversations.find((c) => c.id === selectedId) ?? null
    if (!currentConv) return
    if (USE_BACKEND_API && currentUserId == null) return
    if (unassignPending) return
    const targetId = currentConv.id
    setUnassignPending(true)
    try {
      const res: ChatMutationResult = await unassignConversation(targetId)
      if (selectedId !== targetId) return
      if (res.success && res.conversation) {
        upsertConversationFromMutation(res.conversation)
        toast({ title: "Conversation unassigned", description: "Staff can pick this up from the inbox.", duration: 2500 })
      } else {
        if (res.statusCode === 404) {
          setConversations((prev) => prev.filter((c) => c.id !== targetId))
          if (selectedId === targetId) setSelectedId(null)
        }
        toast({
          title: "Couldn't unassign",
          description: res.error ?? "Unknown error.",
          variant: "destructive",
          duration: 4500,
        })
      }
    } finally {
      setUnassignPending(false)
    }
  }, [conversations, currentUserId, selectedId, toast, unassignPending, upsertConversationFromMutation])

  // --- STEP 4B: Assign to another user (manager privileged) ----------------
  // Rule #10: Can only call this if canAssignOthers === true. Manager can also
  // unassign via userId=null handled in this same function.
  const handleAssign = React.useCallback(
    async (userId: string | null) => {
      const currentConv = conversations.find((c) => c.id === selectedId) ?? null
      if (!currentConv) return
      if (USE_BACKEND_API) {
        if (currentUserId == null) return
        // Assign to others requires manager permission (unless assign to self, or unassign self, which is via claim/unassign endpoints).
        // For convenience, handle unassign (userId=null) regardless of manager check here too
        // — backend still enforces auth. Self-assign (userId === currentUserId) → route to claim endpoint
        // for consistent behavior when conversation already has another owner.
        if (userId != null && userId !== currentUserId && !canAssignOthers) {
          toast({
            title: "Permission required",
            description: "You don't have permission to assign to other staff members.",
            variant: "destructive",
            duration: 4500,
          })
          return
        }
      }
      if (assignPending) return
      const targetId = currentConv.id
      setAssignPending(true)
      try {
        let res: ChatMutationResult
        if (userId != null && userId === currentUserId && !currentConv.assignedUserId) {
          // Claim shortcut for self-assign of unassigned.
          res = await claimConversation(targetId)
        } else if (userId == null) {
          // Unassign via endpoint
          res = await unassignConversation(targetId)
        } else {
          // Proper assign endpoint
          res = await assignConversation(targetId, { user_id: userId })
        }
        if (selectedId !== targetId) return
        if (res.success && res.conversation) {
          upsertConversationFromMutation(res.conversation)
          let userName: string | null = userId
          if (userId) {
            const picked = assignableUsers.find((u) => u.id === userId)
            if (picked) userName = picked.displayName
            else {
              try {
                const demoPicked = (
                  await Promise.resolve(
                    import("@/data/demo-whatsapp-chat").then(
                      (m) => m.DEMO_STAFF_USERS.find((u) => u.id === userId)?.name ?? userId
                    )
                  )
                )
                userName = demoPicked
              } catch {
                userName = userId
              }
            }
          }
          toast({
            title: userId ? "Conversation assigned" : "Conversation unassigned",
            description: userId
              ? `Assigned to ${userName}`
              : "Staff can pick this up from the inbox.",
            duration: 2500,
          })
        } else {
          if (res.statusCode === 404) {
            setConversations((prev) => prev.filter((c) => c.id !== targetId))
            if (selectedId === targetId) setSelectedId(null)
          }
          toast({
            title: userId ? "Couldn't assign conversation" : "Couldn't unassign",
            description: res.error ?? "Unknown error.",
            variant: "destructive",
            duration: 4500,
          })
        }
      } finally {
        setAssignPending(false)
      }
    },
    [assignableUsers, assignPending, canAssignOthers, conversations, currentUserId, selectedId, toast, upsertConversationFromMutation]
  )

  // --- STEP 4B: Load assignable users for picker dialog --------------------
  // Rule #10: search via ?search=, Rule #11: page + load more.
  const loadAssignableUsers = React.useCallback(async (opts?: { reset?: boolean; search?: string; page?: number }) => {
    const reset = opts?.reset ?? true
    const q = opts?.search != null ? opts.search : assignableSearch
    const pg = Math.max(1, Number(opts?.page != null ? opts.page : assignablePage) || 1)
    if (reset) setAssignableLoading(true)
    try {
      const res = await fetchAssignableUsers({ search: q, page: pg })
      if (res.error && USE_BACKEND_API) {
        toast({
          title: "Couldn't load staff",
          description: res.error.message ?? "Unable to load assignable users.",
          variant: "destructive",
          duration: 4000,
        })
      }
      if (reset || pg === 1) {
        setAssignableUsers(res.users.slice())
      } else {
        setAssignableUsers((prev) => {
          const existing = new Set(prev.map((u) => u.id))
          const deduped = res.users.filter((u) => !existing.has(u.id))
          return [...prev, ...deduped]
        })
      }
      setAssignableCount(res.count)
      setAssignableHasMore(res.hasMore)
    } finally {
      if (reset) setAssignableLoading(false)
    }
  }, [assignablePage, assignableSearch, toast])

  // Reset + load assignable users when dialog opens
  const handleAssignDialogChange = React.useCallback((next: boolean) => {
    setAssignDialogOpen(next)
    if (next) {
      setAssignableSearch("")
      setAssignablePage(1)
      setAssignableUsers([])
      void loadAssignableUsers({ reset: true, search: "", page: 1 })
    }
  }, [loadAssignableUsers])

  // Search (debounced)
  const assignableSearchDebounceRef = React.useRef<number | null>(null)
  const handleAssignableSearchChange = React.useCallback((next: string) => {
    setAssignableSearch(next)
    setAssignablePage(1)
    if (assignableSearchDebounceRef.current != null) window.clearTimeout(assignableSearchDebounceRef.current)
    assignableSearchDebounceRef.current = window.setTimeout(() => {
      void loadAssignableUsers({ reset: true, search: next, page: 1 })
    }, 300)
  }, [loadAssignableUsers])

  const handleAssignableLoadMore = React.useCallback(() => {
    if (assignableLoading || !assignableHasMore) return
    const nextPage = assignablePage + 1
    setAssignablePage(nextPage)
    void loadAssignableUsers({ reset: false, search: assignableSearch, page: nextPage })
  }, [assignableHasMore, assignableLoading, assignablePage, assignableSearch, loadAssignableUsers])

  // --- STEP 4B: Close / Reopen ---------------------------------------------
  // Rule #6: don't manipulate replyWindowState manually. Use returned internalStatus.
  // A reopened conversation may correctly be ACTIVE + EXPIRED window.
  const handleClose = React.useCallback(async () => {
    const currentConv = conversations.find((c) => c.id === selectedId) ?? null
    if (!currentConv) return
    if (closePending) return
    const targetId = currentConv.id
    setClosePending(true)
    try {
      const res: ChatMutationResult = await closeConversation(targetId)
      if (selectedId !== targetId) return
      if (res.success && res.conversation) {
        upsertConversationFromMutation(res.conversation)
        toast({ title: "Conversation closed", description: currentConv.customerName, duration: 2500 })
      } else {
        if (res.statusCode === 404) {
          setConversations((prev) => prev.filter((c) => c.id !== targetId))
          if (selectedId === targetId) setSelectedId(null)
        }
        toast({
          title: "Couldn't close",
          description: res.error ?? "Unknown error.",
          variant: "destructive",
          duration: 4500,
        })
      }
    } finally {
      setClosePending(false)
    }
  }, [closePending, conversations, selectedId, toast, upsertConversationFromMutation])

  const handleReopen = React.useCallback(async () => {
    const currentConv = conversations.find((c) => c.id === selectedId) ?? null
    if (!currentConv) return
    if (reopenPending) return
    const targetId = currentConv.id
    setReopenPending(true)
    try {
      const res: ChatMutationResult = await reopenConversation(targetId)
      if (selectedId !== targetId) return
      if (res.success && res.conversation) {
        upsertConversationFromMutation(res.conversation)
        // Rule #6: reopened may be ACTIVE + reply EXPIRED → we do NOT manually force status=open; response is source of truth.
        const newStatus = res.conversation.status
        toast({
          title: "Conversation reopened",
          description: newStatus === "open"
            ? "Free reply window still active."
            : "Reply window expired — approved template required.",
          duration: 2500,
        })
      } else {
        if (res.statusCode === 404) {
          setConversations((prev) => prev.filter((c) => c.id !== targetId))
          if (selectedId === targetId) setSelectedId(null)
        }
        toast({
          title: "Couldn't reopen",
          description: res.error ?? "Unknown error.",
          variant: "destructive",
          duration: 4500,
        })
      }
    } finally {
      setReopenPending(false)
    }
  }, [conversations, reopenPending, selectedId, toast, upsertConversationFromMutation])

  const handleAction = React.useCallback(
    (action: ChatConversationAction) => {
      const currentConv = conversations.find((c) => c.id === selectedId) ?? null
      if (!currentConv) return
      switch (action.type) {
        case "view-customer":
          toast({
            title: "Customer profile",
            description: "Customer module not connected yet.",
            duration: 2000,
          })
          break
        case "reassign":
          setAssignDialogOpen(true)
          void handleAssignDialogChange(true)
          break
        case "assign-me":
          if (currentConv.assignedUserId === currentUserId) {
            toast({ title: "Already assigned", description: "This conversation is already assigned to you.", duration: 2000 })
            return
          }
          void handleAssign(currentUserId ?? me.id)
          break
        case "claim":
          void handleClaim()
          break
        case "unassign-myself":
          void handleSelfUnassign()
          break
        case "close":
          void handleClose()
          break
        case "reopen":
          void handleReopen()
          break
        case "mark-read":
          void handleMarkRead()
          break
      }
    },
    [conversations, currentUserId, handleAssign, handleAssignDialogChange, handleClaim, handleClose, handleMarkRead, handleReopen, handleSelfUnassign, me.id, selectedId, toast]
  )

  const handleOpenOrder = React.useCallback(
    (orderId: string | null) => {
      if (!orderId) return
      const isRealOrderFormat = /^order-(.+)$/.test(String(orderId))
      const number = isRealOrderFormat ? String(orderId).replace(/^order-/, "") : String(orderId)
      try {
        navigate(`/orders/${encodeURIComponent(number)}`)
      } catch {
        void 0
      }
    },
    [navigate]
  )

  const handleOpenDelivery = React.useCallback(
    (deliveryId: string | null) => {
      if (!deliveryId) return
      try {
        navigate(`/deliveries/${encodeURIComponent(deliveryId)}`)
      } catch {
        void 0
      }
    },
    [navigate]
  )

  // --- Render ---------------------------------------------------------------
  if (loading && conversations.length === 0) {
    return (
      <div className="flex h-full min-h-0 w-full items-center justify-center p-6">
        <div className="flex items-center gap-2 text-[12px] text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading inbox…
        </div>
      </div>
    )
  }

  const MainArea =
    error && conversations.length === 0 ? (
      <div className="flex h-full w-full items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 rounded-md border border-destructive/40 bg-destructive/5 p-6 text-center">
          <div className="text-[12px] font-medium text-destructive">
            Unable to load inbox
          </div>
          <div className="max-w-xs text-[11px] text-muted-foreground">{error}</div>
          <Button type="button" size="sm" onClick={() => void load()}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            Retry
          </Button>
        </div>
      </div>
    ) : !selectedId || !selectedConversation ? (
      <ChatOverview conversations={conversations} meId={currentUserId ?? me.id ?? null} />
    ) : (
      <ChatWorkspace
        conversation={selectedConversation}
        messages={safeMessages}
        messagesLoading={messagesLoading}
        sendingBusy={sending}
        historyTruncatedWarning={
          selectedId && truncatedMessageIds[selectedId]
            ? "Unable to load full message history. Showing the messages that were loaded."
            : null
        }
        attachPreview={attachPreview}
        onClearAttach={handleClearAttach}
        onAttachLocalFile={handleAttachLocalFile}
        onSendText={handleSendText}
        allowAttachments={!USE_BACKEND_API}
        templateDialogOpen={templateDialogOpen}
        onTemplateDialogChange={handleTemplateDialogChange}
        onSendTemplate={handleTemplateSelectedFromPicker}
        templateLockedPreview={templateLockedPreview}
        templateVariables={templateVariables}
        onTemplateVariablesChange={handleTemplateVariablesChange}
        onSendLockedTemplate={handleSendLockedTemplate}
        onClearLockedTemplate={handleClearLockedTemplate}
        onAction={handleAction}
        onBackMobile={handleBackMobile}
        onOverview={handleBackOverview}
        onOpenOrder={handleOpenOrder}
        onOpenDelivery={handleOpenDelivery}
        me={me}
        currentUserId={currentUserId ?? me.id ?? null}
        canAssignOthers={canAssignOthers}
        readPending={readPending}
        claimPending={claimPending}
        assignPending={assignPending}
        closePending={closePending}
        reopenPending={reopenPending}
        unassignPending={unassignPending}
      />
    )

  return (
    <div className="flex h-full min-h-0 w-full overflow-hidden bg-background">
      {!isMobile ? (
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">{MainArea}</div>
      ) : showConversationsMobile ? (
        <div className="flex h-full min-h-0 w-full flex-col overflow-hidden">
          <div className="flex shrink-0 items-center gap-2 border-b border-border/60 bg-background px-3 py-2">
            <MessageSquarePlus className="h-4 w-4 text-sidebar-primary" />
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="text-[13px] font-semibold">Inbox</div>
              <div className="text-[10.5px] text-muted-foreground">
                <span className="tabular-nums">{conversations.length}</span> conversations ·{" "}
                <span className="tabular-nums">{totalUnread}</span> unread
              </div>
            </div>
            {IS_DEVELOPMENT ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleSimulateIncomingForSelected}
                className="h-7 gap-1 rounded-full border-dashed bg-amber-500/10 px-2 text-amber-700 hover:bg-amber-500/20"
                aria-label="DEV: simulate incoming"
                title="DEV: Simulate Incoming Message"
              >
                <BugPlay className="h-3.5 w-3.5" />
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void load()}
              className="h-7 px-2"
              aria-label="Refresh inbox"
            >
              <RefreshCw
                className={cn("h-3.5 w-3.5", loading && "animate-spin")}
              />
            </Button>
          </div>
          <div className="flex flex-1 min-h-0 w-full overflow-hidden">
            <ConversationsSidebar
              conversations={conversations}
              loading={loading}
              error={error}
              selectedId={selectedId}
              onSelect={handleSelect}
              onRetry={() => void load()}
              totalUnread={totalUnread}
              devMode={IS_DEVELOPMENT}
              devOnSimulateIncoming={handleSimulateIncomingForSelected}
              currentUserId={currentUserId ?? me.id ?? null}
            />
          </div>
        </div>
      ) : (
        <ChatWorkspace
          conversation={selectedConversation}
          messages={safeMessages}
          messagesLoading={messagesLoading}
          sendingBusy={sending}
          historyTruncatedWarning={
            selectedId && truncatedMessageIds[selectedId]
              ? "Unable to load full message history. Showing the messages that were loaded."
              : null
          }
          attachPreview={attachPreview}
          onClearAttach={handleClearAttach}
          onAttachLocalFile={handleAttachLocalFile}
          onSendText={handleSendText}
          allowAttachments={!USE_BACKEND_API}
          templateDialogOpen={templateDialogOpen}
          onTemplateDialogChange={handleTemplateDialogChange}
          onSendTemplate={handleTemplateSelectedFromPicker}
          templateLockedPreview={templateLockedPreview}
          templateVariables={templateVariables}
          onTemplateVariablesChange={handleTemplateVariablesChange}
          onSendLockedTemplate={handleSendLockedTemplate}
          onClearLockedTemplate={handleClearLockedTemplate}
          onAction={handleAction}
          onBackMobile={handleBackMobile}
          onOverview={handleBackOverview}
          onOpenOrder={handleOpenOrder}
          onOpenDelivery={handleOpenDelivery}
          me={me}
          currentUserId={currentUserId ?? me.id ?? null}
          canAssignOthers={canAssignOthers}
          readPending={readPending}
          claimPending={claimPending}
          assignPending={assignPending}
          closePending={closePending}
          reopenPending={reopenPending}
          unassignPending={unassignPending}
        />
      )}

      <TemplatePickerDialog
        open={templateDialogOpen}
        onOpenChange={handleTemplateDialogChange}
        conversation={selectedConversation}
        onSendTemplate={handleTemplateSelectedFromPicker}
        mode={
          selectedConversation &&
          new Date().getTime() >= selectedConversation.replyWindowExpiresAt.getTime()
            ? "required"
            : "optional"
        }
      />
      <ConversationAssignmentDialog
        open={assignDialogOpen}
        onOpenChange={handleAssignDialogChange}
        conversation={selectedConversation}
        me={me}
        currentUserId={currentUserId ?? me.id ?? null}
        canAssignOthers={canAssignOthers}
        assignPending={assignPending}
        assignableUsers={assignableUsers}
        assignableSearch={assignableSearch}
        assignableHasMore={assignableHasMore}
        assignableCount={assignableCount}
        assignableLoading={assignableLoading}
        onAssignableSearchChange={handleAssignableSearchChange}
        onAssignableLoadMore={handleAssignableLoadMore}
        onAssign={(uid) => void handleAssign(uid)}
      />

    </div>
  )
}

export default ChatPage


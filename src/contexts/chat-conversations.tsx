import * as React from "react"
import { fetchChatConversations } from "@/services/api/whatsapp-chat"
import { USE_BACKEND_API } from "@/services/api/client"
import type { WhatsAppConversation } from "@/data/demo-whatsapp-chat"

export interface ChatConversationsContextValue {
  conversations: WhatsAppConversation[]
  loading: boolean
  error: string | null

  refreshConversations: () => Promise<void>

  upsertConversation: (conversation: WhatsAppConversation) => void

  updateConversationById: (
    id: string,
    updater:
      | Partial<WhatsAppConversation>
      | ((conversation: WhatsAppConversation) => WhatsAppConversation)
  ) => void

  removeConversationById: (id: string) => void

  totalUnread: number
}

export const ChatConversationsContext =
  React.createContext<ChatConversationsContextValue | null>(null)

export function useChatConversations(): ChatConversationsContextValue {
  const ctx = React.useContext(ChatConversationsContext)
  if (!ctx) {
    throw new Error(
      "useChatConversations must be used within ChatConversationsProvider"
    )
  }
  return ctx
}

function sortByLastMessageDesc(list: WhatsAppConversation[]): WhatsAppConversation[] {
  return list
    .slice()
    .sort((a, b) => b.lastMessageAt.getTime() - a.lastMessageAt.getTime())
}

export function ChatConversationsProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const [conversations, setConversations] = React.useState<WhatsAppConversation[]>([])
  const [loading, setLoading] = React.useState<boolean>(true)
  const [error, setError] = React.useState<string | null>(null)

  const abortRef = React.useRef<AbortController | null>(null)
  const inFlightRef = React.useRef<Promise<void> | null>(null)

  const loadTickRef = React.useRef<number>(0)

  const doLoad = React.useCallback(
    async (): Promise<void> => {
      if (inFlightRef.current) {
        await inFlightRef.current
        return
      }
      const myTick = ++loadTickRef.current
      try {
        const controller = new AbortController()
        const prev = abortRef.current
        abortRef.current = controller
        try {
          if (prev && !prev.signal.aborted) {
            try { prev.abort() } catch { void 0 }
          }
        } catch { void 0 }

        const run: Promise<void> = (async () => {
          try {
            const res = await fetchChatConversations(undefined, {
              signal: controller.signal,
            })
            if (controller.signal.aborted) return
            if (myTick !== loadTickRef.current) return

            const isErrorResponse = Boolean(res.error && USE_BACKEND_API)

            if (isErrorResponse) {
              setError(res.error!.message || "Unable to load conversations.")
              setConversations((prev) => (prev.length ? prev : []))
            } else {
              setError(null)
              if (Array.isArray(res.conversations)) {
                setConversations(
                  res.conversations.length === 0
                    ? []
                    : sortByLastMessageDesc(res.conversations)
                )
              } else {
                setConversations([])
              }
            }
          } catch (err) {
            if (controller.signal.aborted) return
            if (myTick !== loadTickRef.current) return
            const msg =
              err instanceof Error && err.message
                ? err.message
                : "Unable to load conversations."
            setError(msg)
            setConversations((prev) => (prev.length ? prev : []))
          } finally {
            if (!controller.signal.aborted && myTick === loadTickRef.current) {
              setLoading(false)
            }
          }
        })()

        inFlightRef.current = run
        await run
      } finally {
        if (inFlightRef.current && loadTickRef.current === myTick) {
          inFlightRef.current = null
        }
      }
    },
    []
  )

  const refreshConversations = React.useCallback(async () => {
    if (inFlightRef.current) {
      await inFlightRef.current
      return
    }
    setLoading(true)
    setError(null)
    await doLoad()
  }, [doLoad])

  const upsertConversation = React.useCallback(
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
        let next: WhatsAppConversation[]
        if (existsIdx === -1) {
          next = [full, ...prev]
        } else {
          next = prev.slice()
          next[existsIdx] = { ...next[existsIdx], ...full }
        }
        return sortByLastMessageDesc(next)
      })
    },
    []
  )

  const updateConversationById = React.useCallback(
    (
      id: string,
      updater:
        | Partial<WhatsAppConversation>
        | ((conversation: WhatsAppConversation) => WhatsAppConversation)
    ) => {
      setConversations((prev) => {
        let changed = false
        const next = prev.map((c) => {
          if (c.id !== id) return c
          let updated: WhatsAppConversation
          if (typeof updater === "function") {
            const clone: WhatsAppConversation = {
              ...c,
              messages: c.messages.slice(),
            }
            updated = updater(clone) ?? clone
          } else {
            updated = {
              ...c,
              ...updater,
              messages:
                updater.messages !== undefined
                  ? updater.messages.slice()
                  : c.messages.slice(),
            }
          }
          changed = changed || updated !== c
          return updated
        })
        if (!changed) return prev
        return sortByLastMessageDesc(next)
      })
    },
    []
  )

  const removeConversationById = React.useCallback((id: string) => {
    setConversations((prev) => prev.filter((c) => c.id !== id))
  }, [])

  const totalUnread = React.useMemo(() => {
    return conversations.reduce(
      (acc, c) => acc + Math.max(0, Number.isFinite(c.unreadCount) ? (c.unreadCount as number) : 0),
      0
    )
  }, [conversations])

  React.useEffect(() => {
    void doLoad()
    return () => {
      inFlightRef.current = null
      try {
        const c = abortRef.current
        if (c && !c.signal.aborted) c.abort()
      } catch { void 0 }
    }
  }, [doLoad])

  const value: ChatConversationsContextValue = {
    conversations,
    loading,
    error,
    refreshConversations,
    upsertConversation,
    updateConversationById,
    removeConversationById,
    totalUnread,
  }

  return (
    <ChatConversationsContext.Provider value={value}>
      {children}
    </ChatConversationsContext.Provider>
  )
}

export default ChatConversationsContext

import * as React from "react"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import { ChatMessageRow } from "@/components/chat/chat-message"
import type { WhatsAppConversation, WhatsAppMessage } from "@/data/demo-whatsapp-chat"
import { getCurrentStaffUserDemo } from "@/services/api/whatsapp-chat"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { ChevronDown, MessageCircle } from "lucide-react"

interface ChatMessageListProps {
  conversation: WhatsAppConversation | null
  messages: WhatsAppMessage[]
  loading?: boolean
  className?: string
  scrollRef?: React.RefObject<HTMLDivElement | null>
  onRequestScrollToBottom?: () => void
}

export function ChatMessageList({
  conversation,
  messages,
  loading,
  className,
  scrollRef,
  onRequestScrollToBottom,
}: ChatMessageListProps) {
  const outerRef = React.useRef<HTMLDivElement | null>(null)
  const ref = scrollRef ?? outerRef
  const me = getCurrentStaffUserDemo()
  const listRef = React.useRef<HTMLDivElement | null>(null)

  const safe = React.useMemo(() => {
    return Array.isArray(messages) ? messages : []
  }, [messages])

  const convId = conversation?.id ?? null
  const prevCountRef = React.useRef<number>(safe.length)
  const prevConvRef = React.useRef<string | null>(convId)
  const [showNewMessageIndicator, setShowNewMessageIndicator] =
    React.useState<boolean>(false)
  const [pendingUnread, setPendingUnread] = React.useState<number>(0)

  // Track whether user is intentionally near the bottom.
  const nearBottomRef = React.useRef<boolean>(true)

  const scrollToBottomNow = React.useCallback((behavior: ScrollBehavior = "smooth") => {
    const node = listRef.current
    if (!node) return
    try {
      node.scrollTo({ top: node.scrollHeight, behavior })
    } catch {
      void 0
    }
  }, [])

  const onAttachViewport = React.useCallback(
    (viewportEl: HTMLDivElement | null) => {
      // Wire list ref and onscroll handler to the Radix viewport element.
      listRef.current = viewportEl
      if (!viewportEl) return
      try {
        // Attach onscroll as a property listener (not React synthetic) so
        // we see Radix-internal scroll events too.
        // eslint-disable-next-line no-param-reassign
        viewportEl.onscroll = () => {
          const node = listRef.current
          if (!node) return
          const threshold = 80
          const atBottom =
            node.scrollHeight - node.scrollTop - node.clientHeight <= threshold
          nearBottomRef.current = atBottom
          if (atBottom && showNewMessageIndicator) {
            setShowNewMessageIndicator(false)
            setPendingUnread(0)
          }
        }
      } catch {
        void 0
      }
      if (typeof ref === "function") ref(viewportEl)
      else if (ref && "current" in ref) {
        ;(ref as React.MutableRefObject<HTMLDivElement | null>).current = viewportEl
      }
    },
    [ref, showNewMessageIndicator]
  )

  if (onRequestScrollToBottom) {
    void onRequestScrollToBottom
  }

  // When conversation changes or loading flips to true-skeleton → scroll bottom immediately.
  React.useEffect(() => {
    prevConvRef.current = convId
    prevCountRef.current = safe.length
    setShowNewMessageIndicator(false)
    setPendingUnread(0)
    nearBottomRef.current = true
    // Allow DOM paint.
    window.requestAnimationFrame(() => {
      scrollToBottomNow("auto")
    })
  }, [convId, loading, scrollToBottomNow])

  // When messages grow: auto scroll only if near bottom; else show new message pill.
  React.useEffect(() => {
    const addedCount = Math.max(0, safe.length - prevCountRef.current)
    prevCountRef.current = safe.length
    if (addedCount <= 0) return
    if (nearBottomRef.current) {
      window.requestAnimationFrame(() => {
        scrollToBottomNow("smooth")
      })
    } else {
      const hasIncomingNew = safe
        .slice(safe.length - addedCount)
        .some((m) => m.direction === "incoming")
      if (hasIncomingNew) {
        setPendingUnread((p) => p + 1)
        setShowNewMessageIndicator(true)
      }
    }
  }, [safe.length, scrollToBottomNow])

  // Walk the Radix ScrollArea DOM after paint to locate the viewport element,
  // since the Viewport component does not forward refs externally by default.
  React.useEffect(() => {
    if (listRef.current) return
    const root = outerRef.current
    if (!root) return
    let cancelled = false
    const install = () => {
      if (cancelled) return
      if (listRef.current) return
      const vp = root.querySelector<HTMLDivElement>(
        '[data-slot="scroll-area-viewport"]'
      )
      if (vp) onAttachViewport(vp)
    }
    install()
    const id = window.setTimeout(install, 50)
    const mo =
      typeof MutationObserver !== "undefined"
        ? new MutationObserver(() => install())
        : null
    if (mo) mo.observe(root, { childList: true, subtree: true })
    return () => {
      cancelled = true
      window.clearTimeout(id)
      if (mo) mo.disconnect()
    }
  }, [onAttachViewport])

  return (
    <div
      className={cn("relative h-full min-h-0 w-full overflow-hidden", className)}
      ref={outerRef}
    >
      <ScrollArea className="h-full min-h-0 w-full overflow-hidden">
        {loading ? (
          <div className="flex flex-col gap-3 px-4 py-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className={cn(
                  "flex w-full",
                  i % 2 === 0 ? "justify-start" : "justify-end"
                )}
              >
                <Skeleton
                  className={cn(
                    "h-12 rounded-xl",
                    i % 2 === 0 ? "w-[60%]" : "w-[50%]"
                  )}
                />
              </div>
            ))}
          </div>
        ) : !conversation || safe.length === 0 ? (
          <div className="flex min-h-full items-center justify-center px-6 py-16 text-center">
            <div className="flex max-w-xs flex-col items-center gap-2">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
                ✉️
              </div>
              <div className="text-[13px] font-semibold text-foreground">
                {conversation ? "No messages yet" : "Select a conversation"}
              </div>
              <div className="text-[11.5px] text-muted-foreground">
                {conversation
                  ? "Messages between staff and the customer will appear here."
                  : "Choose a conversation from the sidebar to start chatting."}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex min-h-full flex-col gap-2.5 px-4 py-4">
            {safe.map((m, i) => {
              const prev = i > 0 ? safe[i - 1] : null
              const sameSender =
                !!prev &&
                prev.direction === m.direction &&
                (prev.sender?.id ?? "X") === (m.sender?.id ?? "Y") &&
                prev.type !== "system" &&
                m.type !== "system" &&
                (m.createdAt.getTime() - prev.createdAt.getTime()) < 10 * 60 * 1000
              return (
                <div key={m.id} className={cn(sameSender ? "mt-[-4px]" : "mt-0")}>
                  <ChatMessageRow
                    message={m}
                    showSender={!sameSender && m.direction === "incoming"}
                    currentStaffColor={me.color}
                    currentStaffInitials={me.initials}
                  />
                </div>
              )
            })}
          </div>
        )}
      </ScrollArea>

      {showNewMessageIndicator ? (
        <div className="pointer-events-none absolute bottom-2 left-1/2 z-10 -translate-x-1/2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="pointer-events-auto h-7 gap-1.5 rounded-full border shadow-sm"
            onClick={() => {
              scrollToBottomNow("smooth")
              setShowNewMessageIndicator(false)
              setPendingUnread(0)
            }}
          >
            <MessageCircle className="h-3.5 w-3.5 text-primary" />
            <span className="text-[11px] font-medium">
              {pendingUnread > 0 ? `${pendingUnread} new` : "New message"}
            </span>
            <ChevronDown className="h-3.5 w-3.5" />
          </Button>
        </div>
      ) : null}
    </div>
  )
}

export const __scrollBottomForTest = (): void => void 0

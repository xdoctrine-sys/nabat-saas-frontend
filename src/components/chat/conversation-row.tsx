import * as React from "react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import type { WhatsAppConversation } from "@/data/demo-whatsapp-chat"
import { canReplyFreeform } from "@/data/demo-whatsapp-chat"
import { DEMO_STAFF_USERS } from "@/data/demo-whatsapp-chat"

interface ConversationRowProps {
  conversation: WhatsAppConversation
  active: boolean
  onClick: () => void
}

function formatLastMessageTime(d: Date, now = new Date()): string {
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  const isYesterday =
    d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate()
  if (sameDay) {
    const hh = d.getHours() % 12 === 0 ? 12 : d.getHours() % 12
    const mm = d.getMinutes().toString().padStart(2, "0")
    const ap = d.getHours() >= 12 ? "PM" : "AM"
    return `${hh}:${mm} ${ap}`
  }
  if (isYesterday) return "Yesterday"
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" })
}

function lastPreview(conv: WhatsAppConversation): string {
  if (typeof conv.lastMessageText === "string" && conv.lastMessageText.length > 0) {
    return conv.lastMessageText
  }
  const msgs = Array.isArray(conv.messages) ? conv.messages : []
  const last = msgs[msgs.length - 1]
  if (!last) return "No messages yet."
  if (last.type === "system") {
    return typeof last.text === "string" ? last.text : "System event."
  }
  if (last.direction === "outgoing") {
    if (last.type === "template") return `Template: ${last.template?.name ?? last.text ?? ""}`
    if (last.type === "image") return "You sent an image."
    if (last.type === "document") return `You sent ${last.media?.filename ?? "a document"}.`
    return `You: ${last.text ?? ""}`
  }
  if (last.type === "image") return last.media?.caption ?? "📷 Photo"
  if (last.type === "document") return last.media?.filename ?? "📄 Document"
  return last.text ?? "..."
}

function statusBadgeFor(conv: WhatsAppConversation, now: Date) {
  if (conv.status === "closed")
    return (
      <Badge variant="outline" className="h-4 px-1 text-[9px] font-medium text-muted-foreground">
        CLOSED
      </Badge>
    )
  if (!canReplyFreeform(conv, now))
    return (
      <Badge
        variant="secondary"
        className="h-4 px-1 text-[9px] font-medium text-amber-700 dark:text-amber-300 bg-amber-100/70 dark:bg-amber-500/15 border-amber-200/60 dark:border-amber-500/20"
      >
        TEMPLATE REQUIRED
      </Badge>
    )
  return (
    <Badge
      variant="secondary"
      className="h-4 px-1 text-[9px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-100/70 dark:bg-emerald-500/15 border-emerald-200/60 dark:border-emerald-500/20"
    >
      OPEN
    </Badge>
  )
}

export function ConversationRow({
  conversation,
  active,
  onClick,
}: ConversationRowProps) {
  const [now, setNow] = React.useState(() => new Date())
  React.useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(t)
  }, [])
  const avatarTone = conversation.customerAvatarTone ?? "bg-sky-500"
  const assigned = DEMO_STAFF_USERS.find((u) => u.id === conversation.assignedUserId)

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group relative flex w-full items-start gap-2.5 border-b border-border/60 px-3 py-2.5 text-left transition-colors",
        active
          ? "bg-sidebar-accent text-sidebar-accent-foreground"
          : "hover:bg-sidebar-accent/50"
      )}
    >
      <Avatar className="h-9 w-9 shrink-0 rounded-full border">
        <AvatarFallback className={cn("text-[11px] font-semibold text-white", avatarTone)}>
          {conversation.customerInitials.slice(0, 2)}
        </AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex w-full items-center gap-1.5">
          <span className="truncate text-[13px] font-semibold leading-tight text-foreground">
            {conversation.customerName}
          </span>
          <span className="ml-auto shrink-0 text-[10.5px] leading-none text-muted-foreground tabular-nums">
            {formatLastMessageTime(conversation.lastMessageAt, now)}
          </span>
        </div>
        <div className="flex w-full items-start gap-1.5">
          <span className="line-clamp-2 text-[11.5px] leading-snug text-muted-foreground break-words">
            {lastPreview(conversation)}
          </span>
          {conversation.unreadCount > 0 ? (
            <span className="ml-auto inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-sidebar-primary px-1 text-[10px] font-semibold text-sidebar-primary-foreground tabular-nums">
              {conversation.unreadCount > 99 ? "99+" : conversation.unreadCount}
            </span>
          ) : null}
        </div>
        <div className="mt-0.5 flex w-full items-center gap-1.5">
          {conversation.linkedOrderNumber ? (
            <span className="inline-flex items-center gap-1 rounded border border-border bg-background/60 px-1.5 py-0 text-[9.5px] text-muted-foreground">
              Order{" "}
              <span className="font-semibold text-foreground tabular-nums">
                {conversation.linkedOrderNumber}
              </span>
            </span>
          ) : null}
          {statusBadgeFor(conversation, now)}
          {assigned ? (
            <span
              className={cn(
                "ml-auto inline-flex h-3.5 w-3.5 items-center justify-center rounded-full text-[8px] font-semibold text-white",
                assigned.color
              )}
              title={`Assigned to ${assigned.name}`}
            >
              {assigned.initials.slice(0, 2)}
            </span>
          ) : (
            <span
              className="ml-auto inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border border-dashed border-muted-foreground/40 text-[8px] text-muted-foreground"
              title="Unassigned"
            >
              ∅
            </span>
          )}
        </div>
      </div>
    </button>
  )
}

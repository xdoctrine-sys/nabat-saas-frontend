import * as React from "react"
import { Search, FilterX, BugPlay, RefreshCw } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { ConversationRow } from "@/components/chat/conversation-row"
import { cn } from "@/lib/utils"
import type { WhatsAppConversation } from "@/data/demo-whatsapp-chat"
import { canReplyFreeform } from "@/data/demo-whatsapp-chat"
import { getCurrentStaffUserDemo } from "@/services/api/whatsapp-chat"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"

export type ConversationFilterKey = "all" | "unread" | "mine"

interface ConversationsSidebarProps {
  conversations: WhatsAppConversation[]
  loading?: boolean
  error?: string | null
  selectedId?: string | null
  onSelect: (id: string) => void
  onRetry?: () => void
  totalUnread?: number
  devOnSimulateIncoming?: () => void
  devMode?: boolean
  /** Backend authenticated user id (API mode) or null — when set, used for "mine" filter. Falls back to demo user. */
  currentUserId?: string | null
}

const FILTERS: Array<{ key: ConversationFilterKey; label: string }> = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "mine", label: "Assigned to me" },
]

export function ConversationsSidebar({
  conversations,
  loading,
  error,
  selectedId,
  onSelect,
  onRetry,
  totalUnread,
  devOnSimulateIncoming,
  devMode,
  currentUserId,
}: ConversationsSidebarProps) {
  const [search, setSearch] = React.useState("")
  const [filter, setFilter] = React.useState<ConversationFilterKey>("all")
  const [now] = React.useState(() => new Date())
  const demoMe = getCurrentStaffUserDemo()
  const meId = currentUserId ?? demoMe.id

  const visible = React.useMemo(() => {
    const safe = Array.isArray(conversations) ? conversations : []
    const q = search.trim().toLowerCase()
    const filtered = safe.filter((c) => {
      if (filter === "unread" && c.unreadCount <= 0) return false
      if (filter === "mine" && c.assignedUserId !== meId) return false
      if (q) {
        const hits = [
          c.customerName,
          c.customerPhone,
          c.linkedOrderNumber ?? "",
        ]
          .join(" ")
          .toLowerCase()
        if (!hits.includes(q)) return false
      }
      return true
    })
    // Newest on top (already pre-sorted normally — keep stable sort).
    return filtered.slice().sort((a, b) => {
      if (a.unreadCount > 0 && b.unreadCount === 0) return -1
      if (b.unreadCount > 0 && a.unreadCount === 0) return 1
      return b.lastMessageAt.getTime() - a.lastMessageAt.getTime()
    })
  }, [conversations, search, filter, meId])

  const counts = React.useMemo(() => {
    const safe = Array.isArray(conversations) ? conversations : []
    return {
      all: safe.length,
      unread: safe.filter((c) => c.unreadCount > 0).length,
      mine: safe.filter((c) => c.assignedUserId === meId).length,
    }
  }, [conversations, meId])

  return (
    <TooltipProvider delayDuration={100}>
      <div className="flex h-full min-h-0 w-full flex-col overflow-hidden border-r border-border bg-sidebar">
        <div className="flex shrink-0 flex-col gap-2 border-b border-border px-3 py-2.5">
          <div className="flex w-full items-center gap-2">
            <h2 className="text-[13px] font-semibold tracking-tight text-foreground">
              Conversations
            </h2>
            <span
              className={cn(
                "ml-auto inline-flex h-4 min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-semibold tabular-nums",
                (totalUnread ?? 0) > 0
                  ? "bg-sidebar-primary text-sidebar-primary-foreground"
                  : "bg-muted text-muted-foreground"
              )}
            >
              {Math.max(0, totalUnread ?? 0) > 99
                ? "99+"
                : String(Math.max(0, totalUnread ?? 0))}
            </span>
            {onRetry ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onRetry()}
                    className="h-7 w-7 rounded-full p-0"
                    aria-label="Refresh conversations"
                  >
                    <RefreshCw
                      className={cn("h-3.5 w-3.5", loading && "animate-spin")}
                    />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Refresh</TooltipContent>
              </Tooltip>
            ) : null}
            {devMode && devOnSimulateIncoming ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => devOnSimulateIncoming()}
                    className="h-7 gap-1 rounded-full border-dashed bg-amber-500/10 px-2 text-amber-700 hover:bg-amber-500/20"
                    aria-label="DEV: simulate incoming customer message"
                    title="DEV: Simulate Incoming Message"
                  >
                    <BugPlay className="h-3.5 w-3.5" />
                    <span className="text-[10.5px] font-semibold hidden sm:inline">
                      Sim Inbox
                    </span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-[220px] text-[11px]">
                  DEV ONLY · Simulate incoming customer message in the selected conversation
                </TooltipContent>
              </Tooltip>
            ) : null}
          </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search conversations..."
            className="h-8 pl-8 pr-7 text-[12px]"
            aria-label="Search conversations"
          />
          {search.trim() ? (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label="Clear search"
              title="Clear search"
            >
              <FilterX className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {FILTERS.map((f) => {
            const count =
              f.key === "all"
                ? counts.all
                : f.key === "unread"
                  ? counts.unread
                  : counts.mine
            const isActive = filter === f.key
            return (
              <Button
                key={f.key}
                type="button"
                variant={isActive ? "default" : "outline"}
                size="sm"
                onClick={() => setFilter(f.key)}
                className={cn(
                  "h-6 px-2 text-[10.5px]",
                  !isActive && "text-muted-foreground"
                )}
              >
                <span>{f.label}</span>
                <span
                  className={cn(
                    "ml-1 inline-flex h-3.5 min-w-[14px] items-center justify-center rounded-full px-1 text-[9px] tabular-nums",
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {count}
                </span>
              </Button>
            )
          })}
        </div>
      </div>
      {error ? (
        <div className="flex flex-1 items-center justify-center px-4 py-6">
          <div className="flex w-full max-w-xs flex-col items-center gap-3 rounded-md border border-destructive/40 bg-destructive/5 p-4 text-center">
            <div className="text-[12px] font-medium text-destructive">
              Unable to load conversations
            </div>
            <div className="text-[11px] text-muted-foreground line-clamp-2">{error}</div>
            {onRetry ? (
              <Button type="button" size="sm" variant="outline" onClick={onRetry}>
                Retry
              </Button>
            ) : null}
          </div>
        </div>
      ) : (
        <ScrollArea className="flex-1 min-h-0">
          {loading && visible.length === 0 ? (
            <div className="flex flex-col gap-1.5 p-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2.5 rounded-md px-1 py-2"
                >
                  <div className="h-9 w-9 shrink-0 rounded-full bg-muted animate-pulse" />
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="h-3 w-2/3 rounded bg-muted animate-pulse" />
                    <div className="h-2.5 w-full rounded bg-muted animate-pulse" />
                    <div className="h-3 w-1/3 rounded bg-muted animate-pulse" />
                  </div>
                </div>
              ))}
            </div>
          ) : visible.length === 0 ? (
            <EmptyConversationsState
              hasAny={conversations.length > 0}
              filter={filter}
              search={search}
            />
          ) : (
            <div className="flex flex-col">
              {visible.map((c) => (
                <ConversationRow
                  key={c.id}
                  conversation={c}
                  active={selectedId === c.id}
                  onClick={() => onSelect(c.id)}
                />
              ))}
            </div>
          )}
        </ScrollArea>
      )}
      <div className="shrink-0 border-t border-border/60 bg-sidebar/60 px-3 py-1.5 text-[10px] text-muted-foreground">
        <span className="tabular-nums">{visible.length}</span> conversations ·{" "}
        <span className="tabular-nums">
          {conversations.filter((c) => canReplyFreeform(c, now)).length}
        </span>{" "}
        open
      </div>
    </div>
    </TooltipProvider>
  )
}

function EmptyConversationsState({
  hasAny,
  filter,
  search,
}: {
  hasAny: boolean
  filter: ConversationFilterKey
  search: string
}) {
  let title = "No conversations"
  let subtitle = "Conversations will appear here when customers message you first."
  if (search.trim() && hasAny) {
    title = "No conversations match your search"
    subtitle = "Try another customer name, phone, or order number."
  } else if (filter === "unread" && hasAny) {
    title = "No unread conversations"
    subtitle = "You're all caught up. Great job!"
  } else if (filter === "mine" && hasAny) {
    title = "Nothing assigned to you yet"
    subtitle = "Assign conversations from the chat header to track them here."
  }
  return (
    <div className="flex flex-col items-center justify-center gap-1 px-5 py-10 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Search className="h-4 w-4" />
      </div>
      <div className="mt-2 text-[12px] font-medium text-foreground">{title}</div>
      <div className="text-[11px] text-muted-foreground max-w-[230px]">{subtitle}</div>
    </div>
  )
}

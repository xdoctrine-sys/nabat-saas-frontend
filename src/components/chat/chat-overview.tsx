import * as React from "react"
import {
  MessageSquare,
  Inbox,
  UserCheck,
  Clock,
  Wifi,
  TimerReset,
} from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import type { WhatsAppConversation } from "@/data/demo-whatsapp-chat"

interface ChatOverviewProps {
  conversations?: WhatsAppConversation[]
  meId?: string | null
  onPick?: (id: string) => void
}

type KpiTone = "default" | "unread" | "assigned" | "expiring"

const toneStyles: Record<KpiTone, string> = {
  default:
    "border-border bg-card text-card-foreground",
  unread:
    "border-sky-200/80 bg-sky-50 text-sky-800 dark:border-sky-900/40 dark:bg-sky-500/10 dark:text-sky-300",
  assigned:
    "border-violet-200/80 bg-violet-50 text-violet-800 dark:border-violet-900/40 dark:bg-violet-500/10 dark:text-violet-300",
  expiring:
    "border-amber-200/80 bg-amber-50 text-amber-800 dark:border-amber-900/40 dark:bg-amber-500/10 dark:text-amber-300",
}

const iconStyles: Record<KpiTone, string> = {
  default: "text-muted-foreground",
  unread: "text-sky-600 dark:text-sky-300",
  assigned: "text-violet-600 dark:text-violet-300",
  expiring: "text-amber-600 dark:text-amber-300",
}

function KpiCard({
  label,
  count,
  tone,
  icon: Icon,
}: {
  label: string
  count: number
  tone: KpiTone
  icon: React.ComponentType<{ className?: string }>
}) {
  return (
    <Card className={`border ${toneStyles[tone]} flex-1 min-w-0`}>
      <CardContent className="flex items-center gap-3 p-4">
        <div
          className={`flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/70 ring-1 ring-black/5 dark:bg-white/5 ${iconStyles[tone]}`}
        >
          <Icon className="size-4" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[11px] font-medium uppercase tracking-wide opacity-80">
            {label}
          </div>
          <div className="mt-0.5 text-xl font-semibold leading-none tabular-nums">
            {count}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

export function ChatOverview({
  conversations = [],
  meId = null,
}: ChatOverviewProps) {
  const stats = React.useMemo(() => {
    const now = new Date()
    const nowMs = now.getTime()
    let openConversations = 0
    let unread = 0
    let assignedToMe = 0
    let expiringSoon = 0
    for (const c of conversations) {
      if (c.status === "open") openConversations++
      unread += Math.max(0, c.unreadCount || 0)
      if (meId && c.assignedUserId === meId) assignedToMe++
      if (c.status === "open") {
        const remainingMs = (c.replyWindowExpiresAt?.getTime() ?? 0) - nowMs
        if (remainingMs >= 0 && remainingMs <= 2 * 60 * 60 * 1000) expiringSoon++
      }
    }
    return { openConversations, unread, assignedToMe, expiringSoon }
  }, [conversations, meId])

  const isDemoBackend =
    typeof import.meta !== "undefined" &&
    import.meta.env &&
    (import.meta.env.VITE_USE_BACKEND_API !== "true" ||
      import.meta.env.VITE_DEMO_AUTH === "true")

  return (
    <section className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-background">
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border/60 px-5 py-4 sm:px-6 sm:py-5">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4.5 w-4.5 text-sidebar-primary" />
            <h2 className="truncate text-[15px] font-semibold leading-tight text-foreground">
              Chat Overview
            </h2>
          </div>
          <div className="truncate text-[11.5px] leading-tight text-muted-foreground">
            WhatsApp conversations at a glance. Pick a customer from the
            Conversations list to start chatting.
          </div>
        </div>
      </div>

      <div className="flex flex-1 min-h-0 w-full flex-col gap-5 overflow-auto px-5 py-5 sm:px-6">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Open Conversations"
            count={stats.openConversations}
            tone="default"
            icon={Inbox}
          />
          <KpiCard
            label="Unread"
            count={stats.unread}
            tone="unread"
            icon={MessageSquare}
          />
          <KpiCard
            label="Assigned to Me"
            count={stats.assignedToMe}
            tone="assigned"
            icon={UserCheck}
          />
          <KpiCard
            label="Expiring Soon"
            count={stats.expiringSoon}
            tone="expiring"
            icon={Clock}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <Card className="border-border/80 bg-card text-card-foreground">
            <CardContent className="flex flex-col gap-3 p-4">
              <div className="flex items-center gap-2">
                <Wifi className="h-4 w-4 text-sidebar-primary" />
                <div className="text-[12px] font-semibold leading-tight">
                  WhatsApp Inbox
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground">
                  <span
                    className={`inline-block size-1.5 rounded-full ${
                      isDemoBackend
                        ? "bg-amber-500"
                        : "bg-emerald-500"
                    }`}
                    aria-hidden
                  />
                  {isDemoBackend ? "Demo mode" : "Connected"}
                </span>
                <span className="inline-flex items-center rounded-full border border-border bg-background px-2.5 py-1 text-[11px] text-muted-foreground">
                  {isDemoBackend
                    ? "Backend not connected yet"
                    : "Live backend"}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border/80 bg-card text-card-foreground">
            <CardContent className="flex flex-col gap-3 p-4">
              <div className="flex items-center gap-2">
                <TimerReset className="h-4 w-4 text-sidebar-primary" />
                <div className="text-[12px] font-semibold leading-tight">
                  Reply Window
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground">
                  24-hour customer service window enabled
                </span>
                <span className="text-[11px] text-muted-foreground">
                  When a customer messages, a new 24h free-text window opens.
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  )
}

export default ChatOverview

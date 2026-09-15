import * as React from "react"
import { cn } from "@/lib/utils"
import type { WhatsAppConversation } from "@/data/demo-whatsapp-chat"
import { canReplyFreeform } from "@/data/demo-whatsapp-chat"

interface ReplyWindowTimerProps {
  conversation: WhatsAppConversation
  className?: string
  compact?: boolean
}

interface RemainingParts {
  hours: number
  minutes: number
  seconds: number
  expired: boolean
  soon: boolean
  justNow: boolean
}

function computeRemaining(expiresAt: Date, now: Date): RemainingParts {
  const ms = Math.max(0, expiresAt.getTime() - now.getTime())
  const expired = expiresAt.getTime() <= now.getTime()
  const totalSeconds = Math.floor(ms / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds - hours * 3600) / 60)
  const seconds = totalSeconds - hours * 3600 - minutes * 60
  const soon = !expired && totalSeconds <= 60 * 90 // < 1h30
  const justNow = !expired && totalSeconds <= 60 * 30 // < 30 min
  return { hours, minutes, seconds, expired, soon, justNow }
}

function formatHMS(p: RemainingParts): string {
  if (p.expired) return "Expired"
  const hh = String(p.hours).padStart(2, "0")
  const mm = String(p.minutes).padStart(2, "0")
  const ss = String(p.seconds).padStart(2, "0")
  if (p.hours > 0) return `${hh}h ${mm}m`
  return `${mm}m ${ss}s`
}

export function ReplyWindowTimer({
  conversation,
  className,
  compact = false,
}: ReplyWindowTimerProps) {
  const [now, setNow] = React.useState(() => new Date())
  const expiresRef = React.useRef<number>(conversation.replyWindowExpiresAt.getTime())
  const closedRef = React.useRef<boolean>(conversation.status === "closed")
  React.useEffect(() => {
    expiresRef.current = conversation.replyWindowExpiresAt.getTime()
    closedRef.current = conversation.status === "closed"
  }, [conversation.id, conversation.replyWindowExpiresAt, conversation.status])

  React.useEffect(() => {
    let mounted = true
    const tick = () => {
      if (!mounted) return
      setNow(new Date())
    }
    const id = window.setInterval(tick, 1000)
    return () => {
      mounted = false
      window.clearInterval(id)
    }
  }, [conversation.id])

  const closed = conversation.status === "closed"
  const canReply = !closed && canReplyFreeform(conversation, now)
  const parts = React.useMemo(
    () => computeRemaining(new Date(conversation.replyWindowExpiresAt), now),
    [conversation.replyWindowExpiresAt, now]
  )

  if (closed) {
    return (
      <div
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-500/10 px-2 py-0.5",
          className
        )}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
        <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-300">
          Closed
        </span>
        {!compact ? (
          <span className="text-[10.5px] text-muted-foreground">
            Internal workflow only
          </span>
        ) : null}
      </div>
    )
  }

  if (!canReply) {
    return (
      <div
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-2 py-0.5",
          className
        )}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
        <span className="text-[10.5px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
          EXPIRED
        </span>
        {!compact ? (
          <span className="text-[10.5px] text-amber-700/80 dark:text-amber-300/80">
            Template required
          </span>
        ) : null}
      </div>
    )
  }

  const tone = parts.justNow
    ? "border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10"
    : parts.soon
      ? "border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10"
      : "border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10"
  const textTone = parts.justNow
    ? "text-rose-700 dark:text-rose-300"
    : parts.soon
      ? "text-amber-700 dark:text-amber-300"
      : "text-emerald-700 dark:text-emerald-300"
  const dotTone = parts.justNow
    ? "bg-rose-500"
    : parts.soon
      ? "bg-amber-500"
      : "bg-emerald-500"

  return (
    <div className={cn("inline-flex items-center gap-2", className)}>
      <div
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5",
          tone
        )}
      >
        <span className={cn("h-1.5 w-1.5 rounded-full", dotTone)} />
        <span
          className={cn(
            "text-[10.5px] font-semibold uppercase tracking-wide",
            textTone
          )}
        >
          OPEN
        </span>
      </div>
      {!compact ? (
        <span
          className={cn(
            "text-[10.5px] text-muted-foreground",
            parts.justNow && "text-rose-600 dark:text-rose-300"
          )}
        >
          You can reply
        </span>
      ) : null}
      <span
        className={cn(
          "inline-flex items-center rounded-sm bg-muted px-1.5 py-0 text-[10.5px] font-mono tabular-nums text-muted-foreground",
          parts.justNow && "!bg-rose-100 !text-rose-700 dark:!bg-rose-500/20 dark:!text-rose-200"
        )}
        title="24-hour free-reply countdown (demo UI only)"
      >
        {formatHMS(parts)}
      </span>
    </div>
  )
}

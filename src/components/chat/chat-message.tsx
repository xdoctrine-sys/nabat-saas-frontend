import * as React from "react"
import {
  Avatar,
  AvatarFallback,
} from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import {
  Check,
  CheckCheck,
  Clock,
  AlertTriangle,
  FileText,
  Image as ImageIcon,
  Package,
  AlertCircle,
} from "lucide-react"
import { cn } from "@/lib/utils"
import type { WhatsAppMessage } from "@/data/demo-whatsapp-chat"

interface ChatMessageRowProps {
  message: WhatsAppMessage
  showSender?: boolean
  currentStaffColor?: string
  currentStaffInitials?: string
}

function formatTime(d: Date | undefined | null): string {
  if (!d) return ""
  const hh = d.getHours() % 12 === 0 ? 12 : d.getHours() % 12
  const mm = d.getMinutes().toString().padStart(2, "0")
  const ap = d.getHours() >= 12 ? "PM" : "AM"
  return `${hh}:${mm} ${ap}`
}

function StatusGlyph({
  status,
  failed,
  sentAt: _sentAt,
}: {
  status: WhatsAppMessage["status"]
  failed: boolean
  sentAt?: Date | null
}) {
  if (failed) {
    return (
      <span
        className="inline-flex items-center gap-0.5 text-[10px] text-destructive"
        title={status === "failed" ? "Message failed to send" : ""}
      >
        <AlertTriangle className="h-3 w-3" />
        <span>Failed</span>
      </span>
    )
  }
  switch (status) {
    case "sending":
      return (
        <Clock className="h-3 w-3 animate-pulse text-muted-foreground" aria-label="Sending" />
      )
    case "sent":
      return <Check className="h-3 w-3 text-muted-foreground" aria-label="Sent" />
    case "delivered":
      return <CheckCheck className="h-3 w-3 text-muted-foreground" aria-label="Delivered" />
    case "read":
      return <CheckCheck className="h-3 w-3 text-sky-600 dark:text-sky-400" aria-label="Read" />
    default:
      return null
  }
}

function MediaBlock({ message }: { message: WhatsAppMessage }) {
  if (!message.media) return null
  const isImage = message.type === "image" || (message.media.type ?? "").startsWith("image/")
  const caption = message.media.caption ?? null
  if (isImage) {
    return (
      <div className="flex w-full flex-col gap-1">
        <div className="relative aspect-[4/3] w-full max-w-[260px] overflow-hidden rounded-md border border-black/5 bg-muted">
          {message.media.url ? (
            <img
              src={message.media.url}
              alt={caption ?? "Shared image"}
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-muted-foreground">
              <div className="flex flex-col items-center gap-1">
                <ImageIcon className="h-7 w-7 opacity-50" />
                <span className="text-[10.5px]">Photo</span>
              </div>
            </div>
          )}
        </div>
        {caption ? (
          <div className="text-[11.5px] opacity-90 whitespace-pre-wrap break-words">
            {caption}
          </div>
        ) : null}
      </div>
    )
  }
  // Document / audio / video fallback card
  const filename =
    message.media.filename ??
    (message.type === "audio"
      ? "Voice note"
      : message.type === "video"
        ? "Video"
        : "Document")
  const size = message.media.sizeBytes
  const sizeLabel =
    typeof size === "number"
      ? size >= 1_000_000
        ? `${(size / 1_000_000).toFixed(1)} MB`
        : `${Math.max(1, Math.floor(size / 1_024))} KB`
      : null
  return (
    <div className="inline-flex w-full max-w-[260px] items-start gap-2 rounded-md border bg-background/60 p-2">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-muted text-muted-foreground">
        {message.type === "audio" ? (
          <Package className="h-4 w-4" />
        ) : message.type === "video" ? (
          <ImageIcon className="h-4 w-4" />
        ) : (
          <FileText className="h-4 w-4" />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="truncate text-[11.5px] font-medium text-foreground">{filename}</div>
        <div className="text-[10px] text-muted-foreground">
          {[
            message.type === "audio"
              ? "Audio"
              : message.type === "video"
                ? "Video"
                : "Document",
            sizeLabel,
          ]
            .filter(Boolean)
            .join(" · ")}
        </div>
      </div>
    </div>
  )
}

export function ChatMessageRow({
  message,
  showSender,
  currentStaffColor,
  currentStaffInitials,
}: ChatMessageRowProps) {
  const isSystem = message.type === "system"
  if (isSystem) {
    return (
      <div className="flex justify-center py-1.5">
        <div className="flex items-center gap-1.5 rounded-full border border-border/60 bg-muted/40 px-2.5 py-0.5 text-[10.5px] text-muted-foreground">
          <AlertCircle className="h-3 w-3 opacity-70" />
          <span className="whitespace-pre-wrap break-words text-center">{message.text ?? "System event"}</span>
          <span className="text-[9.5px] opacity-70 tabular-nums">
            {formatTime(message.createdAt)}
          </span>
        </div>
      </div>
    )
  }

  const isOutgoing = message.direction === "outgoing"
  const failed = message.status === "failed"
  const isTemplate = message.type === "template"
  const senderName = message.sender?.name ?? null
  const senderInitials = message.sender?.initials ?? senderName?.slice(0, 2).toUpperCase() ?? "??"
  const avatarTone = isOutgoing
    ? currentStaffColor ?? "bg-slate-500"
    : "bg-sky-500"

  const bubbleClass = isOutgoing
    ? failed
      ? "border-destructive/40 bg-destructive/5 text-destructive-foreground"
      : "bg-sidebar-primary text-sidebar-primary-foreground"
    : "bg-card border border-border text-card-foreground"

  return (
    <div
      className={cn(
        "flex w-full gap-2",
        isOutgoing ? "justify-end" : "justify-start"
      )}
    >
      {!isOutgoing ? (
        <Avatar className="mt-1 h-7 w-7 shrink-0 rounded-full border">
          <AvatarFallback className={cn("text-[10px] font-semibold text-white", avatarTone)}>
            {senderInitials.slice(0, 2)}
          </AvatarFallback>
        </Avatar>
      ) : null}
      <div
        className={cn(
          "flex min-w-0 max-w-[82%] sm:max-w-[70%] flex-col",
          isOutgoing ? "items-end" : "items-start"
        )}
      >
        {!isOutgoing && showSender && senderName ? (
          <div className="mb-0.5 px-1 text-[10px] font-medium text-muted-foreground">
            {senderName}
          </div>
        ) : null}
        <div
          className={cn(
            "flex w-full flex-col gap-1 rounded-xl px-3 py-2 shadow-[0_1px_0_rgba(0,0,0,0.02)]",
            bubbleClass,
            isTemplate && !isOutgoing ? "bg-muted/60" : null
          )}
        >
          {isTemplate ? (
            <div className="mb-1.5 flex w-full flex-col gap-0.5 border-b border-current/10 pb-1.5">
              <div className="flex items-center gap-1.5">
                <Badge variant="outline" className="h-4 px-1.5 text-[9.5px]">
                  TEMPLATE
                </Badge>
                <span className="truncate text-[10.5px] font-medium opacity-90">
                  {message.template?.name ?? "Nabat template"}
                </span>
                {message.template?.language ? (
                  <span className="ml-auto shrink-0 text-[9.5px] uppercase tracking-wide opacity-70 tabular-nums">
                    {message.template.language}
                  </span>
                ) : null}
              </div>
              {message.template?.name && message.template.language ? (
                <div className="text-[9.5px] uppercase tracking-wider opacity-70 tabular-nums truncate">
                  {message.template.name} · {message.template.language}
                </div>
              ) : null}
            </div>
          ) : null}
          {message.media ? <MediaBlock message={message} /> : null}
          {message.text ? (
            <div
              className={cn(
                "whitespace-pre-wrap break-words text-[12.5px] leading-relaxed",
                isTemplate && "text-[12px] font-sans leading-relaxed opacity-100"
              )}
            >
              {message.text}
            </div>
          ) : null}
          <div
            className={cn(
              "flex items-center gap-1 self-end pt-0.5",
              isOutgoing ? "text-[10px] text-sidebar-primary-foreground/75" : "text-[10px] text-muted-foreground"
            )}
          >
            {failed ? (
              <span className="text-[10px] opacity-90 truncate max-w-[200px]" title={message.failureReason ?? undefined}>
                {message.failureReason ?? "Failed"}
              </span>
            ) : null}
            <span className="tabular-nums">{formatTime(message.createdAt)}</span>
            {isOutgoing ? (
              <StatusGlyph status={message.status} failed={failed} sentAt={message.sentAt} />
            ) : null}
          </div>
        </div>
      </div>
      {isOutgoing ? (
        <Avatar className="mt-1 h-7 w-7 shrink-0 rounded-full border">
          <AvatarFallback
            className={cn(
              "text-[10px] font-semibold text-white",
              currentStaffColor ?? "bg-slate-500"
            )}
          >
            {currentStaffInitials?.slice(0, 2) ?? "ME"}
          </AvatarFallback>
        </Avatar>
      ) : null}
    </div>
  )
}

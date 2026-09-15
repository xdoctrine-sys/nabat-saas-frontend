import * as React from "react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import {
  ExternalLink,
  UserRound,
  MoreHorizontal,
  UserPlus,
  XCircle,
  RotateCcw,
  Truck,
  MessageSquare,
  ChevronLeft,
  LayoutGrid,
  CheckCircle2,
  UserMinus,
  MailCheck,
  Loader2,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { ReplyWindowTimer } from "@/components/chat/reply-window-timer"
import type { WhatsAppConversation, WhatsAppStaffUser } from "@/data/demo-whatsapp-chat"
import { DEMO_STAFF_USERS } from "@/data/demo-whatsapp-chat"
import type { ChatConversationAction } from "@/pages/ChatPage"

interface ChatHeaderProps {
  conversation: WhatsAppConversation | null
  compact?: boolean
  onAction: (action: ChatConversationAction) => void
  onBack?: () => void
  onOverview?: () => void
  onOpenOrder?: (orderId: string) => void
  onOpenDelivery?: (deliveryId: string) => void
  me: WhatsAppStaffUser

  // --- STEP 4B: workflow state & permissions ---
  currentUserId: string | null
  canAssignOthers: boolean
  readPending?: boolean
  claimPending?: boolean
  assignPending?: boolean
  closePending?: boolean
  reopenPending?: boolean
  unassignPending?: boolean
}

interface AssignedDisplay {
  id: string
  name: string
  initials: string
  color: string
}

const ASSIGNED_COLOR_POOL = [
  "bg-emerald-500",
  "bg-sky-500",
  "bg-violet-500",
  "bg-amber-500",
  "bg-rose-500",
  "bg-indigo-500",
  "bg-teal-500",
  "bg-orange-500",
]

function hashColor(id: string): string {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0
  return ASSIGNED_COLOR_POOL[Math.abs(h) % ASSIGNED_COLOR_POOL.length]
}

/**
 * Safe display info for assigned user.
 * Primary: DEMO_STAFF_USERS local map (demo mode).
 * Secondary: conv.assignedUserName (API mode — supplied by backend serializer).
 * Tertiary: if assigned to current user, `me` fallback.
 * Final fallback: derive name/initials/color from assignedUserId string + id hash.
 * Never surfaces emails.
 */
function getAssignedDisplay(
  conv: WhatsAppConversation | null,
  currentUserId: string | null,
  currentMe: WhatsAppStaffUser
): AssignedDisplay | null {
  if (!conv || !conv.assignedUserId) return null
  const id = conv.assignedUserId
  const demo = DEMO_STAFF_USERS.find((u) => u.id === id)
  if (demo) {
    return { id: demo.id, name: demo.name, initials: demo.initials, color: demo.color }
  }
  // If backend supplied a human-readable name → prefer it over id
  const fromApiName =
    conv.assignedUserName != null && String(conv.assignedUserName).trim().length
      ? String(conv.assignedUserName).trim()
      : null
  if (fromApiName) {
    const words = fromApiName.split(/\s+/).filter(Boolean)
    const initials =
      words.length
        ? (words[0]?.[0] ?? "") + (words.length > 1 ? words[words.length - 1]?.[0] ?? "" : "")
        : fromApiName.slice(0, 2)
    return {
      id,
      name: fromApiName,
      initials: (initials || "ST").toUpperCase().slice(0, 2),
      color: hashColor(id),
    }
  }
  // If assigned to current user but demo list didn't contain it → use `me` fallback
  if (currentUserId && id === currentUserId) {
    return { id, name: currentMe.name, initials: currentMe.initials, color: currentMe.color || "bg-sky-500" }
  }
  // Generic fallback: name = String(id), initials from first 2 chars, hashed color (no emails exposed)
  const safeName = String(id)
  const safeInitials =
    (safeName.slice(0, 1).toUpperCase() + safeName.slice(-1).toUpperCase()) || "ST"
  return { id, name: safeName, initials: safeInitials.slice(0, 2), color: hashColor(id) }
}

const DELIVERY_VARIANT: Record<string, "outline" | "secondary" | "default"> = {
  "In Transit": "secondary",
  "Out for Delivery": "default",
  Delivered: "outline",
}

export function ChatHeader(props: ChatHeaderProps) {
  const {
    conversation,
    compact,
    onAction,
    onBack,
    onOverview,
    onOpenOrder,
    onOpenDelivery,
    me,
    currentUserId,
    canAssignOthers,
    readPending,
    claimPending,
    assignPending,
    closePending,
    reopenPending,
    unassignPending,
  } = props
  const assigned = getAssignedDisplay(conversation, currentUserId, me)
  const avatarTone = conversation?.customerAvatarTone ?? "bg-sky-500"
  const deliveryStatus = conversation?.linkedDeliveryStatus ?? null
  const deliveryVariant = deliveryStatus
    ? DELIVERY_VARIANT[deliveryStatus] ?? "outline"
    : "outline"

  const isAssignedToMe = !!currentUserId && conversation?.assignedUserId === currentUserId
  const isUnassigned = !conversation?.assignedUserId
  const isClosed = conversation?.status === "closed"

  if (!conversation) {
    return (
      <header className="flex shrink-0 items-center gap-2 border-b border-border/60 bg-background px-3 py-2">
        {onBack ? (
          <Button type="button" size="sm" variant="ghost" onClick={onBack} className="h-8 w-8 p-0">
            <ChevronLeft className="h-4 w-4" />
          </Button>
        ) : null}
        <div className="text-[12.5px] text-muted-foreground">
          Select a conversation to view messages and reply.
        </div>
      </header>
    )
  }

  return (
    <header className="flex shrink-0 flex-col gap-2 border-b border-border/60 bg-background/95 backdrop-blur px-3 py-2">
      <div className="flex w-full items-center gap-2">
        {onBack ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={onBack}
            className="h-8 w-8 p-0 lg:hidden"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
        ) : null}
        {onOverview ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={onOverview}
            className="hidden h-8 w-8 p-0 lg:inline-flex"
            title="Back to Chat Overview"
            aria-label="Back to Chat Overview"
          >
            <LayoutGrid className="h-4 w-4" />
          </Button>
        ) : null}
        <Avatar className="h-9 w-9 shrink-0 rounded-full border">
          <AvatarFallback className={cn("text-[11px] font-semibold text-white", avatarTone)}>
            {conversation.customerInitials.slice(0, 2)}
          </AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex w-full flex-wrap items-center gap-1.5">
            <span className="truncate text-[13.5px] font-semibold leading-tight text-foreground">
              {conversation.customerName}
            </span>
            <Badge
              variant="outline"
              className="h-4 px-1.5 text-[9.5px] font-mono text-muted-foreground"
            >
              {conversation.customerPhone}
            </Badge>
          </div>
          <div className="flex w-full flex-wrap items-center gap-1.5">
            <ReplyWindowTimer conversation={conversation} compact={compact} />
            {assigned ? (
              <div className="inline-flex items-center gap-1 rounded-md border border-emerald-200/70 dark:border-emerald-500/25 bg-emerald-50 dark:bg-emerald-500/10 px-1.5 py-0.5 text-[10.5px] text-emerald-700 dark:text-emerald-300">
                <span
                  className={cn(
                    "inline-flex h-3 w-3 items-center justify-center rounded-full text-[8px] font-semibold text-white",
                    assigned.color
                  )}
                >
                  {assigned.initials.slice(0, 2)}
                </span>
                <span className="truncate">
                  Assigned to{" "}
                  <span className="font-semibold">
                    {isAssignedToMe && assigned.id !== "staff-sarah" ? "Me" : assigned.name}
                  </span>
                </span>
              </div>
            ) : (
              <div className="inline-flex items-center gap-1 rounded-md border border-dashed border-muted-foreground/40 bg-background px-1.5 py-0.5 text-[10.5px] text-muted-foreground">
                <UserPlus className="h-3 w-3" />
                <span>Unassigned</span>
              </div>
            )}
          </div>
        </div>
        {/* --- Compact workflow action buttons (desktop only) --- */}
        <div className="ml-auto hidden shrink-0 items-center gap-1 pl-1 md:flex">
          {conversation.linkedOrderNumber ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                conversation.linkedOrderId && onOpenOrder?.(conversation.linkedOrderId)
              }
              disabled={!conversation.linkedOrderId}
              className="h-7 px-2 text-[11px]"
              title="View linked order"
            >
              <ExternalLink className="mr-1 h-3.5 w-3.5" />
              Order{" "}
              <span className="ml-0.5 font-mono font-semibold tabular-nums">
                {conversation.linkedOrderNumber}
              </span>
            </Button>
          ) : null}
          {/* Claim (primary for unassigned) */}
          {isUnassigned ? (
            <Button
              type="button"
              size="sm"
              variant="default"
              onClick={() => onAction({ type: "claim" })}
              disabled={claimPending}
              className="h-7 gap-1 px-2.5"
              title="Claim conversation for me"
            >
              {claimPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              <span className="text-[11.5px]">Claim</span>
            </Button>
          ) : null}
          {/* Assign (manager-only) */}
          {canAssignOthers ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onAction({ type: "reassign" })}
              disabled={assignPending}
              className="h-7 gap-1 px-2"
              title={assigned ? "Reassign conversation" : "Assign conversation"}
            >
              {assignPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <UserPlus className="h-3.5 w-3.5" />
              )}
              <span className="hidden text-[11.5px] sm:inline">
                {assigned ? "Reassign" : "Assign"}
              </span>
            </Button>
          ) : null}
          {/* Unassign myself OR manager unassign */}
          {assigned && (isAssignedToMe || canAssignOthers) ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                onAction({ type: isAssignedToMe ? "unassign-myself" : "unassign-myself" })
              }
              disabled={unassignPending}
              className="h-7 gap-1 px-2"
              title={isAssignedToMe ? "Unassign myself" : "Unassign staff (manager)"}
            >
              {unassignPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <UserMinus className="h-3.5 w-3.5" />
              )}
              <span className="hidden text-[11.5px] sm:inline">
                {isAssignedToMe ? "Unassign" : "Unassign"}
              </span>
            </Button>
          ) : null}
          {/* Mark read */}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => onAction({ type: "mark-read" })}
            disabled={readPending || conversation.unreadCount === 0}
            className="h-7 gap-1 px-2"
            title="Mark conversation read"
          >
            {readPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <MailCheck className="h-3.5 w-3.5" />
            )}
          </Button>
          {/* Close / Reopen */}
          {!isClosed ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onAction({ type: "close" })}
              disabled={closePending}
              className="h-7 gap-1 border-rose-200/70 px-2 text-rose-600 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-400 dark:hover:bg-rose-500/10"
              title="Close conversation (internal workflow)"
            >
              {closePending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <XCircle className="h-3.5 w-3.5" />
              )}
              <span className="hidden text-[11.5px] sm:inline">Close</span>
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onAction({ type: "reopen" })}
              disabled={reopenPending}
              className="h-7 gap-1 border-emerald-200/70 px-2 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-500/30 dark:text-emerald-400 dark:hover:bg-emerald-500/10"
              title="Reopen conversation"
            >
              {reopenPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RotateCcw className="h-3.5 w-3.5" />
              )}
              <span className="hidden text-[11.5px] sm:inline">Reopen</span>
            </Button>
          )}
          {/* Overflow menu (desktop, secondary actions) */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 w-7 p-0"
                aria-label="Conversation actions"
              >
                <MoreHorizontal className="h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[200px]">
              {onOverview ? (
                <DropdownMenuItem onClick={onOverview}>
                  <LayoutGrid className="mr-2 h-4 w-4" />
                  <span>Chat Overview</span>
                </DropdownMenuItem>
              ) : null}
              {onOverview ? <DropdownMenuSeparator /> : null}
              <DropdownMenuItem
                onClick={() => onAction({ type: "view-customer" })}
                disabled={!conversation.customerId}
              >
                <UserRound className="mr-2 h-4 w-4" />
                <span>View Customer</span>
              </DropdownMenuItem>
              {conversation.linkedOrderId ? (
                <DropdownMenuItem
                  onClick={() => onOpenOrder?.(conversation.linkedOrderId as string)}
                >
                  <MessageSquare className="mr-2 h-4 w-4" />
                  <span>View Order</span>
                </DropdownMenuItem>
              ) : null}
              {conversation.linkedDeliveryId ? (
                <DropdownMenuItem
                  onClick={() => onOpenDelivery?.(conversation.linkedDeliveryId as string)}
                  disabled={!conversation.linkedDeliveryId}
                >
                  <Truck className="mr-2 h-4 w-4" />
                  <span>View Delivery</span>
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuSeparator />
              {isUnassigned ? (
                <DropdownMenuItem
                  onClick={() => onAction({ type: "claim" })}
                  disabled={claimPending}
                >
                  {claimPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="mr-2 h-4 w-4 text-emerald-600" />
                  )}
                  <span>Claim conversation</span>
                </DropdownMenuItem>
              ) : null}
              {canAssignOthers ? (
                <DropdownMenuItem
                  onClick={() => onAction({ type: "reassign" })}
                  disabled={assignPending}
                >
                  <UserPlus className="mr-2 h-4 w-4" />
                  <span>{assigned ? "Reassign Conversation…" : "Assign Conversation…"}</span>
                </DropdownMenuItem>
              ) : null}
              {assigned && (isAssignedToMe || canAssignOthers) ? (
                <DropdownMenuItem
                  onClick={() => onAction({ type: "unassign-myself" })}
                  disabled={unassignPending}
                >
                  {unassignPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <UserMinus className="mr-2 h-4 w-4 text-amber-600" />
                  )}
                  <span>
                    {isAssignedToMe ? "Unassign myself" : "Unassign (manager)"}
                  </span>
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuSeparator />
              {conversation.unreadCount > 0 ? (
                <DropdownMenuItem
                  onClick={() => onAction({ type: "mark-read" })}
                  disabled={readPending}
                >
                  {readPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <MailCheck className="mr-2 h-4 w-4" />
                  )}
                  <span>Mark as read</span>
                </DropdownMenuItem>
              ) : null}
              {!isClosed ? (
                <DropdownMenuItem
                  onClick={() => onAction({ type: "close" })}
                  disabled={closePending}
                >
                  {closePending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <XCircle className="mr-2 h-4 w-4 text-rose-500" />
                  )}
                  <span>Close Conversation</span>
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  onClick={() => onAction({ type: "reopen" })}
                  disabled={reopenPending}
                >
                  {reopenPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <RotateCcw className="mr-2 h-4 w-4 text-emerald-500" />
                  )}
                  <span>Reopen Conversation</span>
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {/* --- Mobile: primary Claim + overflow (no other visible buttons) --- */}
        <div className="ml-auto flex shrink-0 items-center gap-1 pl-1 md:hidden">
          {isUnassigned ? (
            <Button
              type="button"
              size="sm"
              variant="default"
              onClick={() => onAction({ type: "claim" })}
              disabled={claimPending}
              className="h-7 gap-1 px-2.5"
            >
              {claimPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              <span className="text-[11px]">Claim</span>
            </Button>
          ) : null}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 w-8 p-0"
                aria-label="Conversation actions"
              >
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[200px]">
              {onOverview ? (
                <DropdownMenuItem onClick={onOverview}>
                  <LayoutGrid className="mr-2 h-4 w-4" />
                  <span>Chat Overview</span>
                </DropdownMenuItem>
              ) : null}
              {conversation.linkedOrderNumber ? (
                <DropdownMenuItem
                  onClick={() =>
                    conversation.linkedOrderId && onOpenOrder?.(conversation.linkedOrderId)
                  }
                >
                  <ExternalLink className="mr-2 h-4 w-4" />
                  <span className="truncate">
                    Order #{conversation.linkedOrderNumber}
                  </span>
                </DropdownMenuItem>
              ) : null}
              {conversation.linkedDeliveryId ? (
                <DropdownMenuItem
                  onClick={() => onOpenDelivery?.(conversation.linkedDeliveryId as string)}
                  disabled={!conversation.linkedDeliveryId}
                >
                  <Truck className="mr-2 h-4 w-4" />
                  <span>View Delivery</span>
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuSeparator />
              {canAssignOthers ? (
                <DropdownMenuItem
                  onClick={() => onAction({ type: "reassign" })}
                  disabled={assignPending}
                >
                  <UserPlus className="mr-2 h-4 w-4" />
                  <span>{assigned ? "Reassign…" : "Assign…"}</span>
                </DropdownMenuItem>
              ) : null}
              {assigned && (isAssignedToMe || canAssignOthers) ? (
                <DropdownMenuItem
                  onClick={() => onAction({ type: "unassign-myself" })}
                  disabled={unassignPending}
                >
                  <UserMinus className="mr-2 h-4 w-4" />
                  <span>
                    {isAssignedToMe ? "Unassign myself" : "Unassign (manager)"}
                  </span>
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuSeparator />
              {conversation.unreadCount > 0 ? (
                <DropdownMenuItem
                  onClick={() => onAction({ type: "mark-read" })}
                  disabled={readPending}
                >
                  <MailCheck className="mr-2 h-4 w-4" />
                  <span>Mark as read</span>
                </DropdownMenuItem>
              ) : null}
              {!isClosed ? (
                <DropdownMenuItem
                  onClick={() => onAction({ type: "close" })}
                  disabled={closePending}
                >
                  <XCircle className="mr-2 h-4 w-4 text-rose-500" />
                  <span>Close</span>
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  onClick={() => onAction({ type: "reopen" })}
                  disabled={reopenPending}
                >
                  <RotateCcw className="mr-2 h-4 w-4 text-emerald-500" />
                  <span>Reopen</span>
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {conversation.linkedOrderNumber || deliveryStatus ? (
        <div className="flex w-full flex-wrap items-center gap-1.5 border-t border-border/50 pt-1.5">
          {conversation.linkedOrderNumber ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/30 px-1.5 py-0.5 text-[10.5px] text-muted-foreground">
              Order{" "}
              <span className="font-semibold text-foreground tabular-nums">
                {conversation.linkedOrderNumber}
              </span>
            </span>
          ) : null}
          {deliveryStatus ? (
            <Badge variant={deliveryVariant as any} className="h-5 px-1.5 text-[10px]">
              <Truck className="mr-1 h-3 w-3" />
              Delivery: {deliveryStatus}
            </Badge>
          ) : null}
          {/* Claim shortcut visible inline also here (manager reassign shortcut) */}
          <div className="ml-auto flex items-center gap-1.5">
            {assigned && !isAssignedToMe && canAssignOthers === false ? (
              <button
                type="button"
                onClick={() => onAction({ type: "assign-me" })}
                disabled={claimPending}
                className="rounded-md border border-sky-200 dark:border-sky-500/30 bg-sky-50 dark:bg-sky-500/10 px-2 py-0.5 text-[10.5px] font-medium text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-500/20 disabled:opacity-60"
              >
                Assign to me
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <Input className="hidden" />
      )}
    </header>
  )
}


import * as React from "react"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"
import { Search, UserPlus, Users, Loader2, UserMinus } from "lucide-react"
import type { WhatsAppConversation, WhatsAppStaffUser } from "@/data/demo-whatsapp-chat"
import { DEMO_STAFF_USERS } from "@/data/demo-whatsapp-chat"
import type { ChatAssignableUser } from "@/services/api/whatsapp-chat"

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

interface ConversationAssignmentDialogProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  conversation: WhatsAppConversation | null
  me: WhatsAppStaffUser

  currentUserId: string | null
  canAssignOthers: boolean

  assignPending?: boolean

  assignableUsers: ChatAssignableUser[]
  assignableSearch: string
  assignableHasMore: boolean
  assignableCount: number
  assignableLoading?: boolean
  onAssignableSearchChange: (v: string) => void
  onAssignableLoadMore: () => void

  onAssign: (userId: string | null) => void
}

type AssignOption =
  | { id: "__unassigned__"; name: string; initials: string; color: string; userId: null }
  | {
      id: string
      name: string
      initials: string
      color: string
      userId: string
      isDemo?: boolean
    }

export function ConversationAssignmentDialog({
  open,
  onOpenChange,
  conversation,
  me,
  currentUserId,
  canAssignOthers,
  assignPending,
  assignableUsers,
  assignableSearch,
  assignableHasMore,
  assignableCount,
  assignableLoading,
  onAssignableSearchChange,
  onAssignableLoadMore,
  onAssign,
}: ConversationAssignmentDialogProps) {
  const [selected, setSelected] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!open) return
    setSelected(conversation?.assignedUserId ?? null)
  }, [open, conversation?.id, conversation?.assignedUserId])

  const options: AssignOption[] = React.useMemo(() => {
    const out: AssignOption[] = [
      {
        id: "__unassigned__",
        name: "Unassigned",
        initials: "∅",
        color: "bg-muted text-muted-foreground",
        userId: null,
      },
    ]

    const demoIds = new Set<string>()
    if (assignableUsers.length === 0) {
      for (const u of DEMO_STAFF_USERS) {
        demoIds.add(u.id)
        out.push({
          id: u.id,
          name: u.name,
          initials: u.initials,
          color: u.color + " text-white",
          userId: u.id,
          isDemo: true,
        })
      }
    } else {
      for (const u of assignableUsers) {
        out.push({
          id: u.id,
          name: u.displayName,
          initials: u.initials,
          color: hashColor(u.id) + " text-white",
          userId: u.id,
        })
      }
    }

    return out
  }, [assignableUsers])

  const hasBackendUsers = assignableUsers.length > 0
  const totalCount = hasBackendUsers ? assignableCount : DEMO_STAFF_USERS.length

  const disabled = assignPending === true

  return (
    <Dialog open={open} onOpenChange={(v) => (disabled ? null : onOpenChange(v))}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[15px]">
            <Users className="h-4 w-4 text-sidebar-primary" />
            Assign Conversation
          </DialogTitle>
        </DialogHeader>

        {canAssignOthers ? (
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={assignableSearch}
              onChange={(e) => onAssignableSearchChange(e.target.value)}
              placeholder="Search staff…"
              className="h-8 pl-8 pr-7 text-[12px]"
              aria-label="Search assignable staff"
              disabled={disabled}
            />
            {assignableLoading ? (
              <Loader2 className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-muted-foreground" />
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between px-0.5 pt-1">
            <div className="text-[10.5px] text-muted-foreground">
              <span className="tabular-nums">{totalCount}</span> staff available
            </div>
            {hasBackendUsers && assignableSearch.trim() ? (
              <div className="text-[10.5px] text-muted-foreground">
                Search: <span className="font-mono text-foreground">"{assignableSearch.trim()}"</span>
              </div>
            ) : null}
          </div>
        </div>

        <ScrollArea className="max-h-[320px] min-h-[180px] pr-1">
          <div className="flex flex-col gap-1.5 py-1">
            {options.map((opt) => {
              const active =
                (opt.id === "__unassigned__" && !selected) || selected === opt.id
              const isMe =
                opt.id !== "__unassigned__" &&
                !!currentUserId &&
                opt.userId === currentUserId
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    setSelected(opt.id === "__unassigned__" ? null : opt.userId)
                  }
                  disabled={disabled}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-md border px-3 py-2 text-left transition-colors disabled:opacity-60 disabled:pointer-events-none",
                    active
                      ? "border-sidebar-primary bg-sidebar-accent text-sidebar-accent-foreground"
                      : "border-border hover:bg-muted/40"
                  )}
                >
                  <span
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
                      opt.id === "__unassigned__"
                        ? "border border-dashed border-muted-foreground/40 text-muted-foreground bg-background"
                        : opt.color
                    )}
                  >
                    {opt.initials.slice(0, 2)}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[12.5px] font-medium">
                        {opt.id === "__unassigned__" ? "Unassigned" : opt.name}
                      </span>
                      {isMe ? (
                        <span className="rounded-sm bg-sky-100 dark:bg-sky-500/15 px-1 py-0 text-[9.5px] font-medium text-sky-700 dark:text-sky-300">
                          Me
                        </span>
                      ) : null}
                    </div>
                    <span className="text-[10.5px] text-muted-foreground truncate">
                      {opt.id === "__unassigned__"
                        ? "Any staff member can reply."
                        : "Staff"}
                    </span>
                  </div>
                  {active ? <UserPlus className="h-4 w-4 opacity-70 shrink-0" /> : null}
                </button>
              )
            })}

            {hasBackendUsers && assignableHasMore ? (
              <button
                type="button"
                onClick={onAssignableLoadMore}
                disabled={disabled || assignableLoading}
                className="flex w-full items-center justify-center gap-1.5 rounded-md border border-dashed px-3 py-2 text-[11.5px] text-muted-foreground hover:bg-muted/40 disabled:opacity-60"
              >
                {assignableLoading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Loading…
                  </>
                ) : (
                  <>Load more</>
                )}
              </button>
            ) : null}

            {options.length === 1 && hasBackendUsers && assignableLoading ? (
              <div className="flex items-center justify-center gap-2 rounded-md border px-3 py-4 text-[12px] text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Loading staff list…
              </div>
            ) : null}
          </div>
        </ScrollArea>

        <DialogFooter className="gap-2 flex-col sm:flex-row">
          <div className="flex w-full items-center justify-between gap-2 sm:w-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={disabled}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <div className="flex items-center gap-1.5 w-full sm:w-auto justify-end">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  const uid = currentUserId ?? me.id
                  setSelected(uid)
                  onAssign(uid)
                  onOpenChange(false)
                }}
                disabled={disabled}
              >
                <UserPlus className="mr-1 h-3.5 w-3.5" />
                Assign to Me
              </Button>
              {canAssignOthers ? (
                currentUserId && conversation?.assignedUserId === currentUserId ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSelected(null)
                      onAssign(null)
                      onOpenChange(false)
                    }}
                    disabled={disabled}
                  >
                    <UserMinus className="mr-1 h-3.5 w-3.5" />
                    Unassign
                  </Button>
                ) : null
              ) : null}
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  onAssign(selected)
                  onOpenChange(false)
                }}
                disabled={disabled || !canAssignOthers}
              >
                {assignPending ? (
                  <>
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    Saving…
                  </>
                ) : (
                  "Apply"
                )}
              </Button>
            </div>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

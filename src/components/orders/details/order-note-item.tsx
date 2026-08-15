import * as React from "react"
import { Pencil, Trash2 } from "lucide-react"
import type {
  OrderNote,
  CurrentUser,
} from "@/lib/order-note-permissions"
import {
  NOTE_TYPE_LABELS,
  STAFF_ROLE_LABELS,
  noteTypeBadgeVariant,
  canEditOrderNote,
  canDeleteOrderNote,
} from "@/lib/order-note-permissions"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { OrderNoteAttachments } from "@/components/orders/details/order-note-attachments"
import { cn } from "@/lib/utils"

export interface OrderNoteItemProps {
  note: OrderNote
  currentUser: CurrentUser | null
  onEdit?: (note: OrderNote) => void
  onDelete?: (note: OrderNote) => void
  className?: string
}

function formatNoteTime(d: Date): string {
  const today = new Date()
  const sameDay =
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate()
  const dayLabel = sameDay
    ? "Today"
    : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" })
  const hh = d.getHours() % 12 === 0 ? 12 : d.getHours() % 12
  const mm = d.getMinutes().toString().padStart(2, "0")
  const ap = d.getHours() >= 12 ? "PM" : "AM"
  return `${dayLabel} ${hh}:${mm} ${ap}`
}

export function OrderNoteItem({
  note,
  currentUser,
  onEdit,
  onDelete,
  className,
}: OrderNoteItemProps) {
  const editable = canEditOrderNote(note, currentUser)
  const deletable = canDeleteOrderNote(note, currentUser)
  const hasActions = (editable && !!onEdit) || (deletable && !!onDelete)
  const typeLabel = NOTE_TYPE_LABELS[note.type] ?? note.type

  return (
    <div className={cn("flex flex-col gap-2 py-3 first:pt-2 last:pb-1", className)}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={noteTypeBadgeVariant(note.type)} className="text-[10px] uppercase tracking-wider h-5 px-2">
          {typeLabel}
        </Badge>
        {note.targetRoles.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {note.targetRoles.map((r) => (
              <Badge
                key={r}
                variant="outline"
                className="h-5 px-1.5 text-[10px] font-normal text-sidebar-foreground/70"
              >
                {STAFF_ROLE_LABELS[r] ?? r}
              </Badge>
            ))}
          </div>
        )}
        {hasActions && (
          <div className="ml-auto flex items-center gap-1">
            {editable && onEdit && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={() => onEdit(note)}
                className="h-6 w-6 text-sidebar-foreground/50 hover:text-sidebar-foreground"
                aria-label="Edit note"
              >
                <Pencil className="h-3 w-3" />
              </Button>
            )}
            {deletable && onDelete && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={() => onDelete(note)}
                className="h-6 w-6 text-sidebar-foreground/50 hover:text-destructive"
                aria-label="Delete note"
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            )}
          </div>
        )}
      </div>

      {note.content && (
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-sidebar-foreground/90">
          {note.content}
        </p>
      )}

      {note.attachments.length > 0 && (
        <OrderNoteAttachments attachments={note.attachments} className="max-w-md" />
      )}

      <div className="flex items-center gap-2 text-[11px] text-sidebar-foreground/50">
        <span className="font-medium text-sidebar-foreground/70">{note.author.name}</span>
        <span className="h-1 w-1 rounded-full bg-sidebar-border" aria-hidden />
        <span className="tabular-nums">{formatNoteTime(note.updatedAt)}</span>
      </div>

      <Separator className="bg-sidebar-border/70" />
    </div>
  )
}

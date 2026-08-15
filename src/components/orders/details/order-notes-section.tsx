import * as React from "react"
import { StickyNote, Plus, Trash2 } from "lucide-react"
import type {
  OrderNote,
  CurrentUser,
} from "@/lib/order-note-permissions"
import { canViewOrderNote } from "@/lib/order-note-permissions"
import { Button } from "@/components/ui/button"
import { OrderNoteItem } from "@/components/orders/details/order-note-item"
import { OrderNoteDialog } from "@/components/orders/details/order-note-dialog"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

export interface OrderNotesSectionProps {
  notes: OrderNote[]
  orderId: string
  currentUser: CurrentUser | null
  editing?: boolean
  onAddNote?: (note: OrderNote) => void
  onEditNote?: (note: OrderNote) => void
  onDeleteNote?: (noteId: string) => void
  className?: string
}

export function OrderNotesSection({
  notes,
  orderId,
  currentUser,
  onAddNote,
  onEditNote,
  onDeleteNote,
  className,
}: OrderNotesSectionProps) {
  const [dialogMode, setDialogMode] = React.useState<"add" | "edit" | null>(null)
  const [editingNote, setEditingNote] = React.useState<OrderNote | null>(null)
  const [deletingNote, setDeletingNote] = React.useState<OrderNote | null>(null)

  const visibleNotes = React.useMemo(
    () =>
      notes
        .filter((n) => canViewOrderNote(n, currentUser))
        .sort(
          (a, b) =>
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        ),
    [notes, currentUser]
  )

  const handleAdd = () => setDialogMode("add")

  const openEdit = (note: OrderNote) => {
    setEditingNote(note)
    setDialogMode("edit")
  }

  const confirmDelete = (note: OrderNote) => {
    setDeletingNote(note)
  }

  const handleDialogSubmit = (note: OrderNote) => {
    if (dialogMode === "edit") {
      onEditNote?.(note)
    } else {
      onAddNote?.(note)
    }
    setDialogMode(null)
    setEditingNote(null)
  }

  return (
    <section className={cn("space-y-0 p-0 sm:p-0", className)}>
      <div className="flex items-center gap-2 border-y border-sidebar-border bg-sidebar-accent/70 px-4 py-3 sm:px-6">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-sidebar text-sidebar-foreground">
          <StickyNote className="h-3.5 w-3.5" />
        </div>
        <h3 className="text-sm font-semibold">Order Notes</h3>
        <span className="rounded-full bg-sidebar-accent px-2 py-0.5 text-[11px] text-sidebar-foreground/70 tabular-nums">
          {visibleNotes.length}
        </span>
        {onAddNote && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleAdd}
            className="ml-auto h-7 gap-1 px-2.5 text-[11px]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Note
          </Button>
        )}
      </div>
      <div className="px-4 py-1 sm:px-6">
        {visibleNotes.length === 0
          ? (
            <div className="flex items-center justify-between rounded-md border border-dashed border-sidebar-border my-2 px-3 py-4 text-xs text-sidebar-foreground/50">
              <div className="flex items-center gap-2">
                <StickyNote className="h-3.5 w-3.5" />
                No notes yet.
              </div>
            </div>
          )
          : (
            <div className="flex flex-col divide-y divide-sidebar-border/70">
              {visibleNotes.map((n) => (
                <OrderNoteItem
                  key={n.id}
                  note={n}
                  currentUser={currentUser}
                  onEdit={onEditNote ? openEdit : undefined}
                  onDelete={onDeleteNote ? confirmDelete : undefined}
                />
              ))}
            </div>
          )}
      </div>

      <OrderNoteDialog
        open={dialogMode !== null}
        onOpenChange={(v) => {
          if (!v) {
            setDialogMode(null)
            setEditingNote(null)
          }
        }}
        mode={dialogMode === "edit" ? "edit" : "add"}
        initialNote={editingNote}
        orderId={orderId}
        currentUser={currentUser}
        onSubmit={handleDialogSubmit}
      />

      <Dialog
        open={!!deletingNote}
        onOpenChange={(v) => !v && setDeletingNote(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trash2 className="h-4 w-4 text-destructive" />
              Delete Note
            </DialogTitle>
            <DialogDescription>
              This action cannot be undone. The note and its attached photos
              will be permanently removed from this order.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="sm:justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDeletingNote(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              onClick={() => {
                if (deletingNote) onDeleteNote?.(deletingNote.id)
                setDeletingNote(null)
              }}
            >
              Delete Note
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}

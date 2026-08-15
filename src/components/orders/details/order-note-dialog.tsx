import * as React from "react"
import { Plus, Image as ImageIcon } from "lucide-react"
import type {
  OrderNote,
  NoteType,
  StaffRole,
  NoteAttachment,
  CurrentUser,
  ActivityAuthor,
} from "@/lib/order-note-permissions"
import {
  NOTE_TYPE_OPTIONS,
  STAFF_ROLE_OPTIONS,
  NOTE_ATTACHMENTS_MAX,
} from "@/lib/order-note-permissions"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { OrderNoteAttachments } from "@/components/orders/details/order-note-attachments"
import { cn } from "@/lib/utils"

export interface OrderNoteDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: "add" | "edit"
  initialNote?: OrderNote | null
  orderId: string
  currentUser: CurrentUser | null
  onSubmit: (note: OrderNote) => void
}

type FormState = {
  type: NoteType
  targetRoles: Exclude<StaffRole, "all_staff" | "admin">[]
  content: string
  attachments: NoteAttachment[]
}

const uid = () =>
  `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`

function buildAttachmentsFromFiles(files: FileList | File[]): NoteAttachment[] {
  const arr = Array.from(files)
  return arr.map((f) => ({
    id: `att-${uid()}`,
    type: f.type.startsWith("image/") ? "image" : "document",
    url: URL.createObjectURL(f),
    name: f.name,
  }))
}

export function OrderNoteDialog({
  open,
  onOpenChange,
  mode,
  initialNote,
  orderId,
  currentUser,
  onSubmit,
}: OrderNoteDialogProps) {
  const fileInputRef = React.useRef<HTMLInputElement | null>(null)
  const localObjectUrls = React.useRef<string[]>([])

  const defaultState: FormState = React.useMemo(
    () => ({
      type: "delivery",
      targetRoles: [],
      content: "",
      attachments: [],
    }),
    []
  )

  const [form, setForm] = React.useState<FormState>(defaultState)

  React.useEffect(() => {
    if (!open) return
    if (mode === "edit" && initialNote) {
      setForm({
        type: initialNote.type,
        targetRoles: initialNote.targetRoles.filter(
          (r): r is Exclude<StaffRole, "all_staff" | "admin"> =>
            r !== "all_staff" && r !== "admin"
        ),
        content: initialNote.content,
        attachments: initialNote.attachments.map((a) => ({ ...a })),
      })
    } else {
      setForm(defaultState)
    }
    localObjectUrls.current = []
    return () => {
      // Revoke object URLs we created in this form lifecycle to avoid memory leaks
      while (localObjectUrls.current.length > 0) {
        const url = localObjectUrls.current.pop()
        if (url) {
          try {
            URL.revokeObjectURL(url)
          } catch {
            /* ignore */
          }
        }
      }
    }
  }, [open, mode, initialNote, defaultState])

  const setType = (v: string) =>
    setForm((f) => ({ ...f, type: v as NoteType }))

  const toggleRole = (role: Exclude<StaffRole, "all_staff" | "admin">) => {
    setForm((f) => ({
      ...f,
      targetRoles: f.targetRoles.includes(role)
        ? f.targetRoles.filter((r) => r !== role)
        : [...f.targetRoles, role],
    }))
  }

  const setContent = (v: string) => setForm((f) => ({ ...f, content: v }))

  const handleFilesPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return
    const remain = NOTE_ATTACHMENTS_MAX - form.attachments.length
    if (remain <= 0) {
      e.target.value = ""
      return
    }
    const picked = Array.from(files).slice(0, remain)
    const next = buildAttachmentsFromFiles(picked)
    for (const a of next) localObjectUrls.current.push(a.url)
    setForm((f) => ({ ...f, attachments: [...f.attachments, ...next] }))
    e.target.value = ""
  }

  const removeAttachment = (id: string) => {
    setForm((f) => {
      const found = f.attachments.find((a) => a.id === id)
      if (found && localObjectUrls.current.includes(found.url)) {
        try {
          URL.revokeObjectURL(found.url)
        } catch {
          /* ignore */
        }
        localObjectUrls.current = localObjectUrls.current.filter(
          (u) => u !== found.url
        )
      }
      return {
        ...f,
        attachments: f.attachments.filter((a) => a.id !== id),
      }
    })
  }

  const canSave =
    form.content.trim().length > 0 || form.attachments.length > 0

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSave || !currentUser) return

    const author: ActivityAuthor = {
      id: currentUser.id,
      name: currentUser.name,
      role: currentUser.role,
    }
    const now = new Date()
    if (mode === "edit" && initialNote) {
      const updated: OrderNote = {
        ...initialNote,
        type: form.type,
        targetRoles: form.targetRoles,
        content: form.content.trim(),
        attachments: form.attachments,
        updatedAt: now,
      }
      onSubmit(updated)
    } else {
      const created: OrderNote = {
        id: `note-${uid()}`,
        orderId,
        type: form.type,
        title: null,
        content: form.content.trim(),
        author,
        targetRoles: form.targetRoles,
        attachments: form.attachments,
        createdAt: now,
        updatedAt: now,
      }
      onSubmit(created)
    }
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {mode === "edit" ? "Edit Order Note" : "Add Order Note"}
          </DialogTitle>
          <DialogDescription>
            {mode === "edit"
              ? "Update the note details and attachments."
              : "Document context about this order and assign an audience."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="note-type">Note Type</Label>
              <Select value={form.type} onValueChange={setType}>
                <SelectTrigger id="note-type" className="w-full">
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  {NOTE_TYPE_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Visible / Assign to</Label>
              <div className="flex flex-wrap gap-2 rounded-md border border-border bg-background px-3 py-2">
                {STAFF_ROLE_OPTIONS.map((opt) => {
                  const active = form.targetRoles.includes(opt.value)
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => toggleRole(opt.value)}
                      className={cn(
                        "inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-[11px] transition",
                        active
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-background text-muted-foreground hover:border-primary/40"
                      )}
                    >
                      <span
                        aria-hidden
                        className={cn(
                          "inline-block h-1.5 w-1.5 rounded-full",
                          active ? "bg-primary" : "bg-muted-foreground/30"
                        )}
                      />
                      {opt.label}
                    </button>
                  )
                })}
                {form.targetRoles.length === 0 && (
                  <span className="text-[11px] text-muted-foreground">
                    No specific audience
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="note-content">Note</Label>
            <Textarea
              id="note-content"
              value={form.content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Add an order note..."
              rows={4}
              className="w-full resize-y"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Photos</Label>
              <span className="text-[11px] text-muted-foreground">
                {form.attachments.length} / {NOTE_ATTACHMENTS_MAX}
              </span>
            </div>
            <div className="space-y-3 rounded-md border border-border p-3">
              {form.attachments.length > 0 && (
                <OrderNoteAttachments
                  attachments={form.attachments}
                  editable
                  onRemove={removeAttachment}
                />
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={form.attachments.length >= NOTE_ATTACHMENTS_MAX}
                onClick={() => fileInputRef.current?.click()}
                className="gap-1.5"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Photos
                <ImageIcon className="h-3.5 w-3.5 opacity-70" />
              </Button>
              <Input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handleFilesPicked}
              />
              {form.attachments.length >= NOTE_ATTACHMENTS_MAX && (
                <div className="text-[11px] text-muted-foreground">
                  Maximum {NOTE_ATTACHMENTS_MAX} photos per note.
                </div>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!canSave}>
              {mode === "edit" ? "Save Changes" : "Add Note"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

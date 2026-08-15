import * as React from "react"
import { X, Image as ImageIcon } from "lucide-react"
import type { NoteAttachment } from "@/lib/order-note-permissions"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

export interface OrderNoteAttachmentsProps {
  attachments: NoteAttachment[]
  editable?: boolean
  onRemove?: (attachmentId: string) => void
  className?: string
}

export function OrderNoteAttachments({
  attachments,
  editable = false,
  onRemove,
  className,
}: OrderNoteAttachmentsProps) {
  const [preview, setPreview] = React.useState<NoteAttachment | null>(null)

  if (attachments.length === 0) return null

  return (
    <>
      <div
        className={cn(
          "grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2",
          className
        )}
      >
        {attachments.map((att) => (
          <div
            key={att.id}
            className="group relative aspect-square overflow-hidden rounded-md border border-sidebar-border bg-sidebar-accent/20"
          >
            {att.type === "image" ? (
              <button
                type="button"
                onClick={() => setPreview(att)}
                className="absolute inset-0 h-full w-full p-0"
              >
                <img
                  src={att.url}
                  alt={att.name}
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
              </button>
            ) : (
              <div className="flex h-full w-full items-center justify-center text-sidebar-foreground/40">
                <ImageIcon className="h-5 w-5" />
              </div>
            )}
            {editable && (
              <Button
                type="button"
                size="icon"
                variant="destructive"
                onClick={() => onRemove?.(att.id)}
                className="absolute right-0.5 top-0.5 h-5 w-5 rounded-full opacity-90 shadow-sm hover:opacity-100"
                aria-label={`Remove ${att.name}`}
              >
                <X className="h-3 w-3" />
              </Button>
            )}
          </div>
        ))}
      </div>

      <Dialog open={!!preview} onOpenChange={(v) => !v && setPreview(null)}>
        <DialogContent className="max-w-3xl border-none bg-transparent p-0 shadow-none">
          <DialogTitle className="sr-only">
            {preview?.name ?? "Image preview"}
          </DialogTitle>
          {preview?.type === "image" && (
            <img
              src={preview.url}
              alt={preview.name}
              className="max-h-[80vh] w-full rounded-lg border border-border object-contain bg-black/5"
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

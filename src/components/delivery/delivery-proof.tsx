import { useState, useRef } from "react"
import { X, Plus, Image as ImageIcon, Camera } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { DeliveryProofAttachment } from "@/lib/delivery-permissions"
import { DELIVERY_PROOF_MAX } from "@/lib/delivery-permissions"

export interface DeliveryProofProps {
  photos: DeliveryProofAttachment[]
  editable?: boolean
  onRemove?: (id: string) => void
  max?: number
  onAdd?: (files: File[]) => void
  className?: string
}

export function DeliveryProof({
  photos,
  editable = false,
  onRemove,
  max = DELIVERY_PROOF_MAX,
  onAdd,
  className,
}: DeliveryProofProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [previewPhoto, setPreviewPhoto] = useState<DeliveryProofAttachment | null>(null)
  const canAdd = editable && photos.length < max

  return (
    <>
      <div className={cn("space-y-3", className)}>
        {editable && (
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                const files = Array.from(e.target.files ?? [])
                if (files.length > 0 && onAdd) onAdd(files)
                if (fileInputRef.current) fileInputRef.current.value = ""
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={!canAdd}
              className="gap-1.5"
            >
              <Camera className="h-4 w-4" />
              Add Photos
            </Button>
            <span className="text-xs text-muted-foreground tabular-nums">
              {photos.length} / {max}
            </span>
          </div>
        )}

        {photos.length > 0 ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {photos.map((p) => (
              <div
                key={p.id}
                className="group relative aspect-square overflow-hidden rounded-lg border border-border bg-muted cursor-zoom-in"
                onClick={() => setPreviewPhoto(p)}
              >
                <img
                  src={p.url}
                  alt={p.name}
                  className="h-full w-full object-cover transition-transform group-hover:scale-[1.02]"
                />
                {editable && onRemove && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      onRemove(p.id)
                    }}
                    className="absolute right-1 top-1 inline-flex h-6 w-6 items-center justify-center rounded-full bg-background/80 text-foreground/80 shadow-sm backdrop-blur opacity-0 transition-opacity group-hover:opacity-100 hover:bg-background hover:text-destructive"
                    aria-label={`Remove ${p.name}`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
            {canAdd && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border bg-muted/40 text-muted-foreground transition-colors hover:border-primary/40 hover:bg-muted hover:text-foreground"
              >
                <Plus className="h-5 w-5" />
                <span className="text-xs font-medium">Add photo</span>
              </button>
            )}
          </div>
        ) : editable ? (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={!canAdd}
            className="flex w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted/30 py-10 text-muted-foreground transition-colors hover:border-primary/40 hover:bg-muted/60 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60"
          >
            <ImageIcon className="h-8 w-8" />
            <div className="text-center">
              <p className="text-sm font-medium">No delivery proof yet</p>
              <p className="text-xs text-muted-foreground">Click to add photos ({max} max)</p>
            </div>
          </button>
        ) : (
          <p className="text-xs text-muted-foreground">No photos attached.</p>
        )}
      </div>

      <Dialog open={!!previewPhoto} onOpenChange={(o) => !o && setPreviewPhoto(null)}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{previewPhoto?.name ?? "Delivery Proof"}</DialogTitle>
            <DialogDescription className="text-xs">
              {previewPhoto?.actorName && `Uploaded by ${previewPhoto.actorName} · `}
              {previewPhoto?.createdAt &&
                new Date(previewPhoto.createdAt).toLocaleString()}
            </DialogDescription>
          </DialogHeader>
          {previewPhoto && (
            <div className="overflow-hidden rounded-lg border border-border bg-muted">
              <img
                src={previewPhoto.url}
                alt={previewPhoto.name}
                className="mx-auto max-h-[70vh] w-auto object-contain"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

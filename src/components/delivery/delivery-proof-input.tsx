import { useState, useRef } from "react"
import { X, Plus, Camera, Image as ImageIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DELIVERY_PROOF_MAX,
  type DeliveryProofAttachment,
  type DeliveryCurrentUser,
  type OrderActivityEvent,
} from "@/lib/delivery-permissions"

export interface DeliveryProofInputProps {
  photos: DeliveryProofAttachment[]
  onAdd: (
    newPhotos: DeliveryProofAttachment[],
    pushWith: (
      data: Omit<OrderActivityEvent, "id" | "orderId" | "createdAt"> & { createdAt?: Date }
    ) => string
  ) => void
  onRemove: (id: string) => void
  currentUser: DeliveryCurrentUser
  max?: number
  compact?: boolean
  className?: string
}

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

export function DeliveryProofInput({
  photos,
  onAdd,
  onRemove,
  currentUser,
  max = DELIVERY_PROOF_MAX,
  compact = false,
  className,
}: DeliveryProofInputProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [previewPhoto, setPreviewPhoto] = useState<DeliveryProofAttachment | null>(null)
  const canAdd = photos.length < max

  const handleFiles = (files: File[]) => {
    if (files.length === 0) return
    const remaining = max - photos.length
    const toAdd = files.slice(0, Math.max(0, remaining))
    if (toAdd.length === 0) return
    const now = new Date()
    const newPhotos: DeliveryProofAttachment[] = toAdd.map((f) => ({
      id: `proof-${uid()}`,
      type: "image",
      url: URL.createObjectURL(f),
      name: f.name,
      createdAt: now,
      actorId: currentUser.id,
      actorName: currentUser.name,
    }))
    const actor = {
      id: currentUser.id,
      name: currentUser.name,
      type: "staff" as const,
      role: currentUser.role,
    }
    onAdd(newPhotos, (payload) => ({
      ...payload,
      actor: payload.actor ?? actor,
      createdAt: payload.createdAt ?? now,
    } as any))
  }

  return (
    <>
      <div className={`space-y-2 ${className ?? ""}`}>
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground px-0.5">
          <Camera className="h-3 w-3" />
          Proof of Delivery
          <span className="ml-auto text-[11px] font-normal normal-case tracking-normal text-muted-foreground tabular-nums">
            {photos.length}/{max}
          </span>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            const files = Array.from(e.target.files ?? [])
            if (files.length > 0) handleFiles(files)
            if (fileInputRef.current) fileInputRef.current.value = ""
          }}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => fileInputRef.current?.click()}
          disabled={!canAdd}
          className="w-full gap-1.5"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Photos
        </Button>

        {photos.length > 0 ? (
          <div className={compact ? "grid grid-cols-4 gap-1.5" : "grid grid-cols-2 gap-2 sm:grid-cols-4"}>
            {photos.slice(0, compact ? 4 : undefined).map((p) => (
              <div
                key={p.id}
                className="group relative aspect-square overflow-hidden rounded-md border border-border bg-muted cursor-zoom-in"
                onClick={() => setPreviewPhoto(p)}
              >
                <img src={p.url} alt={p.name} className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onRemove(p.id)
                  }}
                  className="absolute right-0.5 top-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-background/90 text-foreground/80 backdrop-blur opacity-0 transition-opacity group-hover:opacity-100 hover:text-destructive"
                  aria-label={`Remove ${p.name}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
            {compact && photos.length > 4 ? (
              <div className="flex aspect-square items-center justify-center rounded-md border border-dashed border-border bg-muted/40 text-[10px] font-medium text-muted-foreground">
                +{photos.length - 4}
              </div>
            ) : null}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={!canAdd}
            className="flex w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border bg-muted/30 py-4 text-muted-foreground transition-colors hover:border-primary/40 hover:bg-muted/60 hover:text-foreground disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <ImageIcon className="h-5 w-5" />
            <span className="text-[11px] font-medium">No proof yet</span>
            {canAdd && <span className="text-[10px] text-muted-foreground/80">Tap to add photos</span>}
          </button>
        )}
      </div>

      <Dialog open={!!previewPhoto} onOpenChange={(o) => !o && setPreviewPhoto(null)}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{previewPhoto?.name ?? "Delivery Proof"}</DialogTitle>
            <DialogDescription className="text-xs">
              {previewPhoto?.actorName && `Uploaded by ${previewPhoto.actorName} · `}
              {previewPhoto?.createdAt && new Date(previewPhoto.createdAt).toLocaleString()}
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

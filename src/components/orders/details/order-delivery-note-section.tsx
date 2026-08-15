import { StickyNote, Pencil } from "lucide-react"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"

export interface OrderDeliveryNoteSectionProps {
  deliveryNote?: string | null | undefined
  editing?: boolean
  onDeliveryNoteChange?: (v: string) => void
  className?: string
}

export function OrderDeliveryNoteSection({
  deliveryNote,
  editing,
  onDeliveryNoteChange,
  className,
}: OrderDeliveryNoteSectionProps) {
  const value = deliveryNote ?? ""
  const isEmpty = !value.trim()
  return (
    <section className={cn("space-y-0 p-0 sm:p-0", className)}>
      <div className="flex items-center gap-2 border-y border-sidebar-border bg-sidebar-accent/70 px-4 py-3 sm:px-6">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-sidebar text-sidebar-foreground">
          <StickyNote className="h-3.5 w-3.5" />
        </div>
        <h3 className="text-sm font-semibold">Delivery Note</h3>
      </div>
      <div className="p-4 sm:p-6">
        {editing ? (
          <div className="space-y-2">
            <Textarea
              value={value}
              onChange={(e) => onDeliveryNoteChange?.(e.target.value)}
              placeholder="Add special delivery instructions..."
              rows={3}
              className="w-full resize-y"
            />
            <div className="text-[11px] text-sidebar-foreground/50">
              Used by dispatch and delivery team.
            </div>
          </div>
        ) : isEmpty ? (
          <div className="flex items-center justify-between rounded-md border border-dashed border-sidebar-border px-3 py-2 text-xs text-sidebar-foreground/50">
            <div className="flex items-center gap-2">
              <Pencil className="h-3.5 w-3.5" />
              No delivery note.
            </div>
          </div>
        ) : (
          <div className="whitespace-pre-wrap rounded-md border border-sidebar-border bg-sidebar-accent/30 px-3 py-2 text-sm leading-relaxed">
            {value}
          </div>
        )}
      </div>
    </section>
  )
}

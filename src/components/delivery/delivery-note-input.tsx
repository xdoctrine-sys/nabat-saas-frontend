import { useState } from "react"
import { StickyNote, Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import type { DeliveryCurrentUser, OrderActivityEvent } from "@/lib/delivery-permissions"

export interface DeliveryNoteInputProps {
  onAdd: (
    text: string,
    pushWith: (
      data: Omit<OrderActivityEvent, "id" | "orderId" | "createdAt"> & { createdAt?: Date }
    ) => string
  ) => void
  currentUser: DeliveryCurrentUser
  placeholder?: string
  className?: string
}

export function DeliveryNoteInput({
  onAdd,
  currentUser,
  placeholder = "Add a delivery note...",
  className,
}: DeliveryNoteInputProps) {
  const [value, setValue] = useState("")
  const trimmed = value.trim()
  const disabled = trimmed.length === 0

  const handleSave = () => {
    if (!trimmed) return
    const text = trimmed
    const now = new Date()
    const actor = {
      id: currentUser.id,
      name: currentUser.name,
      type: "staff" as const,
      role: currentUser.role,
    }
    onAdd(text, (payload) => ({
      ...payload,
      actor: payload.actor ?? actor,
      createdAt: payload.createdAt ?? now,
    } as any))
    setValue("")
  }

  return (
    <div className={`space-y-2 ${className ?? ""}`}>
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground px-0.5">
        <StickyNote className="h-3 w-3" />
        Delivery Note
      </div>
      <Textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        rows={3}
        className="resize-none text-sm"
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleSave}
        disabled={disabled}
        className="w-full gap-1.5"
      >
        <Send className="h-3.5 w-3.5" />
        Add Note
      </Button>
    </div>
  )
}

import * as React from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Badge } from "@/components/ui/badge"
import { Loader2, CheckCircle2, FileText } from "lucide-react"
import { cn } from "@/lib/utils"
import type { WhatsAppApprovedTemplate, WhatsAppConversation } from "@/data/demo-whatsapp-chat"
import { fetchApprovedTemplates } from "@/services/api/whatsapp-chat"

interface TemplatePickerDialogProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  conversation: WhatsAppConversation | null
  onSendTemplate: (template: WhatsAppApprovedTemplate) => void
  mode?: "required" | "optional"
}

function renderPreview(t: WhatsAppApprovedTemplate): string {
  let body = t.previewBody
  const comp = Array.isArray(t.components) ? t.components.find((c) => c.type === "body") : undefined
  if (comp?.example?.length) {
    const samples = comp.example
    let idx = 0
    body = body.replace(/\{\{\d+\}\}/g, () => {
      const v = samples[idx] ?? `{{${idx + 1}}}`
      idx++
      return v
    })
  }
  return body
}

export function TemplatePickerDialog({
  open,
  onOpenChange,
  conversation,
  onSendTemplate,
  mode = "optional",
}: TemplatePickerDialogProps) {
  const [loading, setLoading] = React.useState(false)
  const [templates, setTemplates] = React.useState<WhatsAppApprovedTemplate[]>([])
  const [selectedId, setSelectedId] = React.useState<string | null>(null)
  const selected = templates.find((t) => t.id === selectedId) ?? null

  React.useEffect(() => {
    if (!open) return
    let cancelled = false
    setLoading(true)
    setSelectedId(null)
    ;(async () => {
      try {
        const list = await fetchApprovedTemplates()
        if (cancelled) return
        setTemplates(list)
        if (list[0]) setSelectedId(list[0].id)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [open, conversation?.id])

  const required = mode === "required"

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[15px]">
            <FileText className="h-4 w-4 text-sidebar-primary" />
            Choose WhatsApp Template
          </DialogTitle>
          <DialogDescription className="text-[11.5px]">
            {required
              ? "The 24-hour reply window is closed. Contact this customer using an APPROVED template only."
              : "Pick any APPROVED template to send a structured message. Pending / Rejected / Disabled templates are hidden."}
          </DialogDescription>
        </DialogHeader>
        {loading ? (
          <div className="flex items-center gap-2 p-4 text-[12px] text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading approved templates…
          </div>
        ) : templates.length === 0 ? (
          <div className="p-6 text-center text-[12px] text-muted-foreground">
            No approved templates available.
          </div>
        ) : (
          <div className="grid max-h-[50vh] grid-cols-1 gap-2 overflow-hidden md:grid-cols-[220px_1fr]">
            <ScrollArea className="max-h-[50vh] rounded-md border">
              <div className="flex flex-col">
                {templates.map((t) => {
                  const active = t.id === selectedId
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedId(t.id)}
                      className={cn(
                        "flex w-full flex-col items-start gap-0.5 border-b border-border/60 px-3 py-2 text-left transition-colors",
                        active
                          ? "bg-sidebar-accent text-sidebar-accent-foreground"
                          : "hover:bg-muted/60"
                      )}
                    >
                      <div className="flex w-full items-center gap-1.5">
                        <span className="truncate text-[12px] font-semibold">{t.name}</span>
                        <Badge
                          variant="outline"
                          className="ml-auto h-4 px-1 text-[9px] text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-500/10"
                        >
                          <CheckCircle2 className="mr-0.5 h-2.5 w-2.5" />
                          APPROVED
                        </Badge>
                      </div>
                      <div className="truncate text-[10.5px] text-muted-foreground">
                        {t.category} · {t.language}
                      </div>
                    </button>
                  )
                })}
              </div>
            </ScrollArea>
            <ScrollArea className="max-h-[50vh] rounded-md border bg-muted/30">
              {selected ? (
                <div className="flex flex-col gap-2 p-3">
                  <div className="flex flex-col gap-0.5">
                    <div className="text-[10.5px] uppercase tracking-wide text-muted-foreground">
                      Preview
                    </div>
                    <div className="text-[13px] font-semibold">
                      {selected.previewHeader ?? selected.name}
                    </div>
                  </div>
                  <div className="rounded-md border bg-card p-3 text-[12px] leading-relaxed whitespace-pre-wrap break-words shadow-sm">
                    {renderPreview(selected)}
                  </div>
                  <div className="flex flex-wrap gap-1 pt-1">
                    <Badge variant="secondary" className="text-[10px] h-4">
                      {selected.category}
                    </Badge>
                    <Badge variant="outline" className="text-[10px] h-4">
                      Language: {selected.language}
                    </Badge>
                  </div>
                </div>
              ) : (
                <div className="p-6 text-center text-[11.5px] text-muted-foreground">
                  Select a template to preview.
                </div>
              )}
            </ScrollArea>
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              if (!selected) return
              onSendTemplate(selected)
            }}
            disabled={!selected || loading}
          >
            <FileText className="mr-1.5 h-3.5 w-3.5" />
            Send Template
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

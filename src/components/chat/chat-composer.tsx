import * as React from "react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Badge } from "@/components/ui/badge"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import {
  Plus,
  Image as ImageIcon,
  FileText,
  Send,
  AlertTriangle,
  Loader2,
  MessageSquareText,
  X,
  ChevronRight,
  RotateCcw,
} from "lucide-react"
import { cn } from "@/lib/utils"
import type { WhatsAppConversation, WhatsAppConversationMedia } from "@/data/demo-whatsapp-chat"
import { canReplyFreeform, DEMO_APPROVED_TEMPLATES } from "@/data/demo-whatsapp-chat"
import type { WhatsAppApprovedTemplate } from "@/data/demo-whatsapp-chat"

interface ChatComposerProps {
  conversation: WhatsAppConversation | null
  busy: boolean
  attachPreview?: WhatsAppConversationMedia[]
  onClearAttach?: (idx?: number) => void
  onAttachLocalFile?: (kind: "image" | "document", media: WhatsAppConversationMedia) => void
  onSendText: (text: string, attach?: WhatsAppConversationMedia[]) => Promise<boolean> | boolean
  onOpenTemplatePicker: () => void
  templateLockedPreview?: WhatsAppApprovedTemplate | null
  templateVariables?: string[]
  onTemplateVariablesChange?: (next: string[]) => void
  onSendLockedTemplate?: () => void
  onClearLockedTemplate?: () => void
  allowAttachments?: boolean
}

const MAX_LEN = 4096
const THRESHOLD_SHOW_COUNTER = 3500
const ROW_MIN_PX = 20 // ~ 1 line
const ROW_MAX_PX = 110 // ~ 5 lines

function pickFakeAttach(
  kind: "image" | "document"
): WhatsAppConversationMedia {
  if (kind === "image") {
    const idx = Math.floor(Math.random() * 1000)
    return {
      url: "",
      type: "image/jpeg",
      filename: `plant-photo-${idx}.jpg`,
      caption: `Attached image ${idx} (demo)`,
    }
  }
  return {
    filename: `document-${Math.floor(Math.random() * 1000)}.pdf`,
    type: "application/pdf",
    sizeBytes: 80_000 + Math.floor(Math.random() * 600_000),
    caption: "Attached document (demo)",
  }
}

function renderTemplateWithVars(template: WhatsAppApprovedTemplate, vars: string[] = []) {
  let idx = 0
  return template.previewBody.replace(/\{\{\d+\}\}/g, () => {
    const v = vars[idx] ?? `{{${idx + 1}}}`
    idx++
    return v
  })
}

function detectVariableCount(text: string): number {
  return (text.match(/\{\{\d+\}\}/g) ?? []).length
}

export function ChatComposer({
  conversation,
  busy,
  attachPreview = [],
  onClearAttach,
  onAttachLocalFile,
  onSendText,
  onOpenTemplatePicker,
  templateLockedPreview,
  templateVariables,
  onTemplateVariablesChange,
  onSendLockedTemplate,
  onClearLockedTemplate,
  allowAttachments = true,
}: ChatComposerProps) {
  const [text, setText] = React.useState("")
  const ref = React.useRef<HTMLTextAreaElement | null>(null)

  const [now, setNow] = React.useState(() => new Date())
  React.useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 15_000)
    return () => window.clearInterval(t)
  }, [])

  React.useEffect(() => {
    setText("")
    if (ref.current) {
      ref.current.style.height = "auto"
    }
    // When conversation id changes, clear local transient state ONLY.
    // (attachments / template state are reset by ChatPage separately).
  }, [conversation?.id])

  const disabled = !conversation || busy
  const freeform =
    !!conversation &&
    conversation.status !== "closed" &&
    canReplyFreeform(conversation, now)
  const expired = !!conversation && conversation.status !== "closed" && !freeform
  const closed = conversation?.status === "closed"

  function autoGrow(el: HTMLTextAreaElement | null) {
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${String(
      Math.max(ROW_MIN_PX, Math.min(ROW_MAX_PX, el.scrollHeight))
    )}px`
  }

  React.useEffect(() => {
    if (ref.current) autoGrow(ref.current)
  }, [text])

  async function sendNow() {
    const trimmed = text.trim()
    if (!conversation) return
    if (disabled) return
    if (templateLockedPreview) {
      onSendLockedTemplate?.()
      return
    }
    if (!freeform) return
    if (trimmed.length === 0 && (!attachPreview || attachPreview.length === 0)) return
    const accepted = await onSendText(trimmed, attachPreview ?? [])
    if (accepted === true) {
      setText("")
      onClearAttach?.()
      if (ref.current) ref.current.style.height = "auto"
    }
  }

  function handleSendTemplateFromComposer() {
    if (templateLockedPreview) onSendLockedTemplate?.()
  }

  function addAttach(kind: "image" | "document") {
    if (!allowAttachments) return
    const media = pickFakeAttach(kind)
    onAttachLocalFile?.(kind, media)
  }

  const hasAttach = Array.isArray(attachPreview) && attachPreview.length > 0
  const hasTemplate = !!templateLockedPreview
  const showCounter = text.length >= THRESHOLD_SHOW_COUNTER

  // reference preserved for future runtime counts; intentionally no-op here.
  void (templateLockedPreview
    ? detectVariableCount(templateLockedPreview.previewBody)
    : 0)

  return (
    <div className="shrink-0 border-t border-border/60 bg-background/95 backdrop-blur px-3 py-2.5">
      {!conversation ? (
        <div className="flex h-16 items-center justify-center rounded-xl border border-dashed border-border/80 text-[11.5px] text-muted-foreground">
          Select a conversation to start replying.
        </div>
      ) : closed ? (
        <div className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-border bg-muted/30 px-3 py-3 text-center">
          <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-foreground/80">
            <AlertTriangle className="h-3.5 w-3.5 text-muted-foreground" />
            Conversation closed (internal workflow).
          </span>
          <span className="max-w-[460px] text-[11.5px] text-muted-foreground">
            Staff closed this ticket. Internal status can be changed from the More menu if customer follow-up is required.
          </span>
        </div>
      ) : expired ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-start gap-2 rounded-xl border border-amber-200/80 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 px-3 py-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <div className="text-[12px] font-semibold text-amber-800 dark:text-amber-200">
                Reply window expired
              </div>
              <div className="text-[11px] text-amber-700/80 dark:text-amber-200/80">
                Approved template required — free-text disabled until customer responds again.
              </div>
            </div>
          </div>

          {!hasTemplate ? (
            <div className="flex items-center gap-2 rounded-xl border border-border bg-background px-2.5 py-2">
              <MessageSquareText className="h-4 w-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1 text-[11.5px] text-muted-foreground truncate">
                {DEMO_APPROVED_TEMPLATES.length} approved templates available
              </div>
              <Button
                type="button"
                variant="default"
                size="sm"
                className="h-8 px-2.5 text-[11.5px] shrink-0"
                onClick={onOpenTemplatePicker}
                disabled={disabled}
              >
                <MessageSquareText className="mr-1.5 h-3.5 w-3.5" />
                Choose Template
              </Button>
            </div>
          ) : (
            <TemplateComposerBlock
              template={templateLockedPreview!}
              variables={templateVariables}
              onVariablesChange={onTemplateVariablesChange}
              busy={busy}
              onChange={() => {
                onOpenTemplatePicker()
              }}
              onClear={() => onClearLockedTemplate?.()}
              onSend={handleSendTemplateFromComposer}
            />
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          {hasTemplate ? (
            <TemplateComposerBlock
              template={templateLockedPreview!}
              variables={templateVariables}
              onVariablesChange={onTemplateVariablesChange}
              busy={busy}
              onChange={() => {
                onOpenTemplatePicker()
              }}
              onClear={() => onClearLockedTemplate?.()}
              onSend={handleSendTemplateFromComposer}
              compact
            />
          ) : null}

          {hasAttach ? (
            <div className="flex flex-col gap-1.5 px-0.5">
              {!allowAttachments ? (
                <div className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] text-amber-800 dark:border-amber-900/40 dark:bg-amber-900/20 dark:text-amber-200">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span className="font-medium">
                    Preview only — attachments are not sent with this message
                  </span>
                </div>
              ) : null}
              <div className="flex flex-wrap items-center gap-1.5">
                {attachPreview.map((att, i) => {
                  const isImage = (att.type ?? "").startsWith("image")
                  return (
                    <div
                      key={i}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2 py-1",
                        "max-w-[260px]"
                      )}
                    >
                      {isImage ? (
                        <ImageIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      ) : (
                        <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      )}
                      <span className="truncate text-[11px] text-muted-foreground min-w-0 flex-1">
                        {att.filename ?? att.caption ?? "Attachment"}
                      </span>
                      <button
                        type="button"
                        aria-label="Remove attachment"
                        className="shrink-0 inline-flex h-5 w-5 items-center justify-center rounded-full hover:bg-background/70 text-muted-foreground hover:text-destructive"
                        onClick={() => onClearAttach?.(i)}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
          ) : null}

          <div className="flex items-end gap-1.5 rounded-xl border border-border bg-background px-1.5 py-1.5 focus-within:border-ring/60 focus-within:ring-2 focus-within:ring-ring/20 transition-colors">
            <div className="flex shrink-0 items-end gap-1 pl-0.5 pb-0.5">
              <TooltipProvider delayDuration={80}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 shrink-0"
                          disabled={disabled || !allowAttachments}
                          aria-label={allowAttachments ? "Attach" : "Media upload coming soon"}
                          title={allowAttachments ? "Attach" : "Media upload not available yet — preview only"}
                        >
                          <Plus className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" side="top" className="w-[220px]">
                        <DropdownMenuItem onClick={() => addAttach("image")} disabled={!allowAttachments}>
                          <ImageIcon className="mr-2 h-4 w-4" />
                          <div className="flex flex-col">
                            <span>Image {allowAttachments ? "(demo)" : "(preview only)"}</span>
                            {!allowAttachments && (
                              <span className="text-[10px] text-muted-foreground">Upload not connected yet</span>
                            )}
                          </div>
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => addAttach("document")} disabled={!allowAttachments}>
                          <FileText className="mr-2 h-4 w-4" />
                          <div className="flex flex-col">
                            <span>Document {allowAttachments ? "(demo)" : "(preview only)"}</span>
                            {!allowAttachments && (
                              <span className="text-[10px] text-muted-foreground">Upload not connected yet</span>
                            )}
                          </div>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TooltipTrigger>
                  <TooltipContent side="top">
                    {allowAttachments ? "Attach media" : "Media upload coming soon"}
                  </TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 shrink-0 gap-1.5 px-2.5 text-[11.5px] hidden sm:inline-flex"
                      onClick={onOpenTemplatePicker}
                      disabled={disabled}
                      aria-label="Use approved template"
                      title="Insert approved template"
                    >
                      <MessageSquareText className="h-4 w-4" />
                      Template
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top">Use approved template</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0 sm:hidden"
                      onClick={onOpenTemplatePicker}
                      disabled={disabled}
                      aria-label="Template"
                      title="Template"
                    >
                      <MessageSquareText className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top">Template</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>

            <div className="relative flex min-w-0 flex-1 items-end pb-0.5">
              <Textarea
                ref={ref}
                value={text}
                onChange={(e) => {
                  const next = e.target.value.slice(0, MAX_LEN)
                  setText(next)
                  autoGrow(e.currentTarget)
                }}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing
                  ) {
                    const trimmed = text.trim()
                    const canSend =
                      !disabled &&
                      (trimmed.length > 0 || hasAttach || !!templateLockedPreview)
                    if (!canSend) return
                    e.preventDefault()
                    sendNow()
                  }
                }}
                disabled={disabled}
                placeholder={
                  templateLockedPreview
                    ? "Optional note above template…"
                    : "Type your message…"
                }
                className={cn(
                  "min-h-[32px] max-h-[132px] resize-none border-0 bg-transparent py-1 pl-0 pr-12 text-[12.5px] leading-5",
                  "focus-visible:ring-0 focus-visible:ring-offset-0 shadow-none rounded-none px-1",
                  "placeholder:text-muted-foreground/70"
                )}
                style={{ height: ROW_MIN_PX }}
              />
              {showCounter ? (
                <span
                  className={cn(
                    "pointer-events-none absolute bottom-1.5 right-2 text-[9.5px] tabular-nums",
                    text.length > MAX_LEN * 0.95
                      ? "text-destructive"
                      : "text-muted-foreground"
                  )}
                >
                  {text.length}/{MAX_LEN}
                </span>
              ) : null}
            </div>

            <div className="shrink-0 pr-1 pb-0.5">
              <Button
                type="button"
                size="sm"
                className={cn(
                  "h-8 gap-1.5 px-2.5 text-[11.5px] shrink-0",
                  "disabled:opacity-60"
                )}
                onClick={sendNow}
                disabled={
                  disabled ||
                  (text.trim().length === 0 && !hasAttach && !templateLockedPreview)
                }
                aria-label="Send message"
              >
                {busy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <>
                    <span className="hidden sm:inline">Send</span>
                    <Send className="h-3.5 w-3.5" />
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

interface TemplateComposerBlockProps {
  template: WhatsAppApprovedTemplate
  variables: string[]
  onVariablesChange?: (next: string[]) => void
  busy: boolean
  compact?: boolean
  onChange: () => void
  onClear: () => void
  onSend: () => void
}

function TemplateComposerBlock({
  template,
  variables,
  onVariablesChange,
  busy,
  compact,
  onChange,
  onClear,
  onSend,
}: TemplateComposerBlockProps) {
  const placeholders = template.previewBody.match(/\{\{\d+\}\}/g) ?? []
  const placeholderCount = placeholders.length
  const bodyExample =
    template.components?.find((c) => c.type === "body")?.example ?? []

  const varCount = Math.max(variables.length, placeholderCount)

  const safeVars = variables.slice()
  while (safeVars.length < placeholderCount) {
    safeVars.push(bodyExample[safeVars.length] ?? "")
  }

  function updateVar(i: number, value: string) {
    const next = safeVars.slice()
    next[i] = value
    onVariablesChange?.(next)
  }

  const rendered = renderTemplateWithVars(template, safeVars)

  const variableLabels =
    template.name === "delivery_update"
      ? ["Driver Name", "Order Number", "ETA"]
      : template.name === "order_ready"
        ? ["Customer Name", "Order Number"]
        : template.name === "order_delivered"
          ? ["Order Number"]
          : Array.from({ length: placeholderCount }, (_, i) => `Variable ${i + 1}`)

  return (
    <div
      className={cn(
        "flex flex-col gap-2 rounded-xl border",
        compact
          ? "border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/30 dark:bg-emerald-500/5 px-2.5 py-2"
          : "border-border bg-background px-3 py-2.5"
      )}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Badge
          variant="outline"
          className={cn(
            "h-5 px-1.5 text-[9.5px]",
            "border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/60 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          )}
        >
          <MessageSquareText className="mr-0.5 h-2.5 w-2.5" />
          TEMPLATE
        </Badge>
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <div className="truncate text-[12px] font-semibold min-w-0">
            {template.previewHeader ?? template.name}
          </div>
          <span className="hidden sm:inline text-[10.5px] text-muted-foreground tabular-nums shrink-0">
            {template.category} · {template.language}
          </span>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground"
          aria-label="Clear template"
          title="Clear template"
          onClick={onClear}
          disabled={busy}
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>

      {placeholderCount > 0 ? (
        <div
          className={cn(
            "grid gap-1.5",
            placeholderCount === 1
              ? "grid-cols-1"
              : placeholderCount === 2
                ? "grid-cols-1 sm:grid-cols-2"
                : "grid-cols-1 sm:grid-cols-3"
          )}
        >
          {Array.from({ length: placeholderCount }).map((_, i) => (
            <div key={i} className="flex min-w-0 flex-col gap-0.5">
              <label className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground pl-0.5">
                {variableLabels[i] ?? `Variable ${i + 1}`}
              </label>
              <Input
                value={safeVars[i] ?? ""}
                onChange={(e) => updateVar(i, e.target.value)}
                disabled={busy}
                className="h-8 px-2 text-[11.5px]"
                placeholder={`{{${i + 1}}}`}
              />
            </div>
          ))}
          {/* keep varCount referenced to avoid type warning for unused */}
          {varCount > 0 ? null : null}
        </div>
      ) : null}

      <div className="rounded-lg border border-black/5 bg-card dark:bg-background px-3 py-2 text-[12px] leading-relaxed whitespace-pre-wrap break-words">
        {rendered}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 px-2 text-[11.5px]"
          onClick={onChange}
          disabled={busy}
        >
          <RotateCcw className="mr-1 h-3 w-3" />
          Change
        </Button>
        <Button
          type="button"
          size="sm"
          className="h-7 px-2 text-[11.5px] gap-1"
          onClick={onSend}
          disabled={busy}
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <>
              <span>Send Template</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </>
          )}
        </Button>
      </div>
    </div>
  )
}

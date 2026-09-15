import * as React from "react"
import { ChatHeader } from "@/components/chat/chat-header"
import { ChatMessageList } from "@/components/chat/chat-message-list"
import { ChatComposer } from "@/components/chat/chat-composer"
import type {
  WhatsAppApprovedTemplate,
  WhatsAppConversation,
  WhatsAppConversationMedia,
  WhatsAppMessage,
  WhatsAppStaffUser,
} from "@/data/demo-whatsapp-chat"
import type { ChatConversationAction } from "@/pages/ChatPage"

interface ChatWorkspaceProps {
  conversation: WhatsAppConversation | null
  messages: WhatsAppMessage[]
  messagesLoading?: boolean
  sendingBusy?: boolean

  attachPreview?: WhatsAppConversationMedia[]
  onClearAttach?: (idx?: number) => void
  onAttachLocalFile?: (kind: "image" | "document", media: WhatsAppConversationMedia) => void
  onSendText: (text: string, attach?: WhatsAppConversationMedia[]) => Promise<boolean> | boolean
  allowAttachments?: boolean

  templateDialogOpen: boolean
  onTemplateDialogChange: (v: boolean) => void
  onSendTemplate: (t: WhatsAppApprovedTemplate) => void
  templateLockedPreview?: WhatsAppApprovedTemplate | null
  templateVariables?: string[]
  onTemplateVariablesChange?: (next: string[]) => void
  onSendLockedTemplate?: () => void
  onClearLockedTemplate?: () => void

  onAction: (action: ChatConversationAction) => void
  onBackMobile?: () => void
  onOverview?: () => void
  onOpenOrder?: (orderId: string) => void
  onOpenDelivery?: (deliveryId: string) => void
  me: WhatsAppStaffUser

  // --- STEP 4B: workflow state & permissions ---
  currentUserId: string | null
  canAssignOthers: boolean
  readPending?: boolean
  claimPending?: boolean
  assignPending?: boolean
  closePending?: boolean
  reopenPending?: boolean
  unassignPending?: boolean
}

export function ChatWorkspace({
  conversation,
  messages,
  messagesLoading,
  sendingBusy,
  attachPreview,
  onClearAttach,
  onAttachLocalFile,
  onSendText,
  allowAttachments = true,
  templateDialogOpen: _templateDialogOpen,
  onTemplateDialogChange,
  onSendTemplate: _onSendTemplate,
  templateLockedPreview,
  templateVariables,
  onTemplateVariablesChange,
  onSendLockedTemplate,
  onClearLockedTemplate,
  onAction,
  onBackMobile,
  onOverview,
  onOpenOrder,
  onOpenDelivery,
  me,
  currentUserId,
  canAssignOthers,
  readPending,
  claimPending,
  assignPending,
  closePending,
  reopenPending,
  unassignPending,
}: ChatWorkspaceProps) {
  return (
    <section className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-background">
      <ChatHeader
        conversation={conversation}
        onAction={onAction}
        onBack={onBackMobile}
        onOverview={onOverview}
        onOpenOrder={onOpenOrder}
        onOpenDelivery={onOpenDelivery}
        me={me}
        currentUserId={currentUserId}
        canAssignOthers={canAssignOthers}
        readPending={readPending}
        claimPending={claimPending}
        assignPending={assignPending}
        closePending={closePending}
        reopenPending={reopenPending}
        unassignPending={unassignPending}
      />
      <div className="flex flex-1 min-h-0 w-full flex-col overflow-hidden">
        <ChatMessageList
          conversation={conversation}
          messages={messages}
          loading={messagesLoading}
        />
      </div>
      <ChatComposer
        conversation={conversation}
        busy={!!sendingBusy}
        attachPreview={attachPreview}
        onClearAttach={onClearAttach}
        onAttachLocalFile={onAttachLocalFile}
        onSendText={onSendText}
        allowAttachments={allowAttachments}
        onOpenTemplatePicker={() => onTemplateDialogChange(true)}
        templateLockedPreview={templateLockedPreview}
        templateVariables={templateVariables}
        onTemplateVariablesChange={onTemplateVariablesChange}
        onSendLockedTemplate={onSendLockedTemplate}
        onClearLockedTemplate={onClearLockedTemplate}
      />
    </section>
  )
}

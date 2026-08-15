import * as React from "react"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"
import { ScrollArea } from "@/components/ui/scroll-area"
import { FileText, Smartphone, Bell, MessageSquareText } from "lucide-react"
import { cn } from "@/lib/utils"
import { useIsMobile } from "@/hooks/use-mobile"
import { InvoiceTemplateSettings } from "@/components/settings/invoice-template-settings"
import { PwaSettings } from "@/components/settings/pwa-settings"
import { NotificationSettings } from "@/components/settings/notification-settings"
import { WhatsAppBusinessSettings } from "@/components/settings/whatsapp-business-settings"
import { useSearchParams } from "react-router-dom"

export type SettingsTabId = "invoice" | "pwa" | "notifications" | "whatsapp"

export function SettingsPage() {
  const isMobile = useIsMobile()
  const [searchParams, setSearchParams] = useSearchParams()
  const [tab, setTab] = React.useState<SettingsTabId>(() => {
    const fromUrl = searchParams.get("tab") as SettingsTabId | null
    if (fromUrl === "pwa" || fromUrl === "notifications" || fromUrl === "whatsapp") return fromUrl
    return "invoice"
  })
  React.useEffect(() => {
    const current = searchParams.get("tab")
    if (!current || (current !== "invoice" && current !== "pwa" && current !== "notifications" && current !== "whatsapp")) {
      setSearchParams({ tab })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  React.useEffect(() => {
    const current = searchParams.get("tab") as SettingsTabId | null
    if (current === "invoice" || current === "pwa" || current === "notifications" || current === "whatsapp") {
      if (current !== tab) setTab(current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  const setTabSafe = (next: SettingsTabId) => {
    setTab(next)
    setSearchParams({ tab: next })
  }

  const tabs: Array<{
    id: SettingsTabId
    label: string
    icon: React.ComponentType<{ className?: string }>
    hint: string
  }> = [
    {
      id: "invoice",
      label: "Invoice Template",
      icon: FileText,
      hint: "Company info, logo, PDF display options, thermal / A4",
    },
    {
      id: "pwa",
      label: "PWA",
      icon: Smartphone,
      hint: "Installable app, manifest, service worker, updates",
    },
    {
      id: "notifications",
      label: "Notifications & Keys",
      icon: Bell,
      hint: "Browser notifications, FCM public config, server secrets",
    },
    {
      id: "whatsapp",
      label: "WhatsApp Business",
      icon: MessageSquareText,
      hint: "Meta Cloud API, templates, automations, webhooks",
    },
  ]

  if (isMobile) {
    return (
      <div className="flex h-full min-h-0 w-full flex-col gap-3 px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
            <FileText className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold leading-tight">Settings</div>
            <div className="truncate text-[11px] text-muted-foreground">
              Configure Nabat SaaS frontend behaviour.
            </div>
          </div>
        </div>
        <Tabs value={tab} onValueChange={(v) => setTabSafe(v as SettingsTabId)} className="flex h-full min-h-0 w-full flex-1 flex-col">
          <TabsList className="grid w-full grid-cols-4">
            {tabs.map((t) => (
              <TabsTrigger key={t.id} value={t.id} className="text-xs">
                <t.icon className="mr-1 h-3.5 w-3.5" />
                <span className="truncate">{t.label}</span>
              </TabsTrigger>
            ))}
          </TabsList>
          <ScrollArea className="mt-2 h-full min-h-0 w-full flex-1 overflow-hidden">
            <div className="flex flex-col gap-4 pb-6">
              <TabsContent value="invoice" className="mt-0">
                <InvoiceTemplateSettings />
              </TabsContent>
              <TabsContent value="pwa" className="mt-0">
                <PwaSettings />
              </TabsContent>
              <TabsContent value="notifications" className="mt-0">
                <NotificationSettings />
              </TabsContent>
              <TabsContent value="whatsapp" className="mt-0">
                <WhatsAppBusinessSettings />
              </TabsContent>
            </div>
          </ScrollArea>
        </Tabs>
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 w-full flex-col px-5 py-4">
      <div className="mb-4 flex items-start gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
          <FileText className="h-4.5 w-4.5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-base font-semibold leading-tight">Settings</div>
          <div className="mt-0.5 text-[12px] text-muted-foreground">
            Configure Invoice, PWA, Notifications and WhatsApp Business. Demo frontend storage. Backend integration (Django) will replace these stores later.
          </div>
        </div>
      </div>
      <Tabs
        value={tab}
        onValueChange={(v) => setTabSafe(v as SettingsTabId)}
        orientation="vertical"
        className="grid h-full min-h-0 w-full flex-1 grid-cols-[230px_minmax(0,1fr)] gap-0 overflow-hidden border border-border rounded-md bg-background"
      >
        <div className="flex h-full min-h-0 flex-col border-r border-border bg-sidebar">
          <ScrollArea className="h-full min-h-0">
            <TabsList className="flex h-auto flex-col items-stretch gap-0.5 bg-transparent p-2">
              {tabs.map((t) => (
                <TabsTrigger
                  key={t.id}
                  value={t.id}
                  data-orientation="vertical"
                  className={cn(
                    "flex flex-row items-start justify-start gap-2 rounded-md px-2.5 py-2 text-left text-[13px] data-[state=active]:bg-sidebar-accent data-[state=active]:text-sidebar-accent-foreground data-[state=active]:shadow-none"
                  )}
                >
                  <t.icon className="mt-0.5 h-4 w-4 shrink-0 opacity-80" />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-medium">{t.label}</span>
                    <span className="truncate text-[10.5px] font-normal text-muted-foreground opacity-90">
                      {t.hint}
                    </span>
                  </div>
                </TabsTrigger>
              ))}
            </TabsList>
          </ScrollArea>
        </div>
        <div className="flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden bg-background">
          <ScrollArea className="h-full min-h-0 w-full flex-1">
            <div className="h-full w-full">
              <TabsContent value="invoice" className="mt-0 h-full px-5 py-4">
                <InvoiceTemplateSettings />
              </TabsContent>
              <TabsContent value="pwa" className="mt-0 h-full px-5 py-4">
                <PwaSettings />
              </TabsContent>
              <TabsContent value="notifications" className="mt-0 h-full px-5 py-4">
                <NotificationSettings />
              </TabsContent>
              <TabsContent value="whatsapp" className="mt-0 h-full px-5 py-4">
                <WhatsAppBusinessSettings />
              </TabsContent>
            </div>
          </ScrollArea>
        </div>
      </Tabs>
    </div>
  )
}

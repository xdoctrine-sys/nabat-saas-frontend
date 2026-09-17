import * as React from "react"
import {
  Command,
  Home,
  ShoppingCart,
  Package,
  Truck,
  Users,
  Settings as SettingsIcon,
  MessagesSquare,
} from "lucide-react"

import { NavUser } from "@/components/nav-user"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"
import { useAuth } from "@/hooks/AuthContext"
import { useLocation, useNavigate } from "react-router-dom"
import { RecentOrdersSidebar } from "@/components/orders/recent-orders"
import { DeliveriesSidebar } from "@/components/delivery/deliveries-sidebar"
import { ConversationsSidebar as ChatConversationsSidebar } from "@/components/chat/conversations-sidebar"
import {
  fetchChatConversations,
} from "@/services/api/whatsapp-chat"
import type { WhatsAppConversation } from "@/data/demo-whatsapp-chat"

export interface NavItem {
  title: string
  url: string
  icon: React.ComponentType<{ className?: string }>
  disabled?: boolean
}

const navItems: NavItem[] = [
  { title: "Home", url: "/", icon: Home },
  { title: "Orders", url: "/orders", icon: ShoppingCart },
  { title: "Preparation", url: "/preparation", icon: Package },
  { title: "Delivery", url: "/delivery", icon: Truck },
  { title: "Chat", url: "/chat", icon: MessagesSquare },
  { title: "Customers", url: "#", icon: Users, disabled: true },
  { title: "Settings", url: "/settings", icon: SettingsIcon },
]

interface AppSidebarProps extends React.ComponentProps<typeof Sidebar> {
  showSecondarySidebar?: boolean
}

export function AppSidebar({ showSecondarySidebar = true, ...props }: AppSidebarProps) {
  const { setOpen } = useSidebar()
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [conversationsState, setConversationsState] = React.useState<WhatsAppConversation[]>([])

  const chatSelectedId = React.useMemo<string | null>(() => {
    const m = location.pathname.match(/^\/chat\/([^?#/]+)/)
    if (!m) return null
    try {
      return decodeURIComponent(m[1])
    } catch {
      return m[1] ?? null
    }
  }, [location.pathname])

  React.useEffect(() => {
    let cancelled = false
    let timer: number | null = null
    const load = async () => {
      try {
        const res = await fetchChatConversations()
        if (cancelled) return
        setConversationsState(res.conversations)
      } catch {
        if (!cancelled) setConversationsState([])
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [])

  const handleClick = (item: NavItem) => {
    if (item.disabled) return
    navigate(item.url)
    if (window.innerWidth < 768) {
      setOpen(false)
    }
  }

  const chatTotalUnread = React.useMemo(() => {
    return conversationsState.reduce(
      (acc, c) => acc + Math.max(0, Number.isFinite(c.unreadCount) ? (c.unreadCount as number) : 0),
      0
    )
  }, [conversationsState])

  return (
    <Sidebar
      collapsible="icon"
      className="overflow-hidden [&>[data-sidebar=sidebar]]:flex-row"
      {...props}
    >
      <Sidebar
        collapsible="none"
        className="!w-[calc(var(--sidebar-width-icon)_+_1px)] border-r"
      >
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" asChild className="md:h-8 md:p-0">
                <div>
                  <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                    <Command className="size-4" />
                  </div>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-semibold">Nabat</span>
                    <span className="truncate text-xs">SaaS</span>
                  </div>
                </div>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent className="px-1.5 md:px-0">
              <SidebarMenu>
                {navItems.map((item) => {
                  const isChat = item.url === "/chat"
                  const badge = isChat && chatTotalUnread > 0 ? chatTotalUnread : null
                  return (
                    <SidebarMenuItem key={item.title}>
                      <SidebarMenuButton
                        tooltip={{ children: item.title, hidden: false }}
                        onClick={() => handleClick(item)}
                        isActive={!item.disabled && (
                          item.url === "/settings"
                            ? location.pathname.startsWith(item.url)
                            : item.url === "/chat"
                              ? location.pathname.startsWith(item.url)
                              : location.pathname === item.url
                        )}
                        disabled={item.disabled}
                        className="px-2.5 md:px-2 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <span className="relative">
                          <item.icon />
                          {badge ? (
                            <span className="pointer-events-none absolute -right-1.5 -top-1 inline-flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-rose-500 px-0.5 text-[9px] font-semibold text-white tabular-nums shadow-sm ring-1 ring-sidebar">
                              {badge > 99 ? "99+" : badge}
                            </span>
                          ) : null}
                        </span>
                        <span>{item.title}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter>
          {user && <NavUser user={user} />}
        </SidebarFooter>
      </Sidebar>

      {showSecondarySidebar ? (
        <Sidebar collapsible="none" className={
          "hidden flex-1 md:flex transition-[width,opacity] duration-150 ease-linear " +
          (location.pathname.startsWith("/chat")
            ? "min-w-[300px] md:min-w-[320px] !w-auto"
            : "!w-auto")
        }>
          {location.pathname.startsWith("/chat") ? (
            <ChatConversationsSidebar
              conversations={conversationsState}
              loading={false}
              error={null}
              selectedId={chatSelectedId}
              onSelect={(id) => navigate(`/chat/${encodeURIComponent(id)}`)}
              onRetry={() => {
                void (async () => {
                  try {
                    const res = await fetchChatConversations()
                    setConversationsState(res.conversations)
                  } catch {
                    void 0
                  }
                })()
              }}
              totalUnread={chatTotalUnread}
            />
          ) : location.pathname.startsWith("/delivery") ? (
            <DeliveriesSidebar />
          ) : (
            <RecentOrdersSidebar />
          )}
        </Sidebar>
      ) : null}
    </Sidebar>
  )
}

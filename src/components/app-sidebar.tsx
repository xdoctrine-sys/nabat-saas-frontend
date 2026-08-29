import * as React from "react"
import {
  Command,
  Home,
  ShoppingCart,
  Package,
  Truck,
  Users,
  Settings as SettingsIcon,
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

  const handleClick = (item: NavItem) => {
    if (item.disabled) return
    navigate(item.url)
    if (window.innerWidth < 768) {
      setOpen(false)
    }
  }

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
                {navItems.map((item) => (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      tooltip={{ children: item.title, hidden: false }}
                      onClick={() => handleClick(item)}
                      isActive={!item.disabled && (
                        item.url === "/settings"
                          ? location.pathname.startsWith(item.url)
                          : location.pathname === item.url
                      )}
                      disabled={item.disabled}
                      className="px-2.5 md:px-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <item.icon />
                      <span>{item.title}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter>
          {user && <NavUser user={user} />}
        </SidebarFooter>
      </Sidebar>

      {showSecondarySidebar ? (
        <Sidebar collapsible="none" className="hidden flex-1 md:flex !w-auto transition-[width,opacity] duration-150 ease-linear">
          {location.pathname.startsWith("/delivery") ? (
            <DeliveriesSidebar />
          ) : (
            <RecentOrdersSidebar />
          )}
        </Sidebar>
      ) : null}
    </Sidebar>
  )
}

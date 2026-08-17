"use client"

import * as React from "react"
import {
  ChevronsUpDown,
  Download,
  LogOut,
  Settings,
  User,
  CheckCircle2,
  AlertCircle,
  Globe,
} from "lucide-react"

import {
  Avatar,
  AvatarFallback,
} from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { useAuth } from "@/hooks/AuthContext"
import { useNavigate } from "react-router-dom"
import { usePwaInstall } from "@/hooks/use-pwa-install"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

export interface NavUserProps {
  user: {
    name: string
    email: string
    avatar?: string
  }
}

function getHostname(): string {
  if (typeof location !== "undefined" && typeof location.hostname === "string") {
    return location.hostname
  }
  return "localhost"
}

export function NavUser({ user }: NavUserProps) {
  const { isMobile } = useSidebar()
  const { logout } = useAuth()
  const navigate = useNavigate()
  const pwa = usePwaInstall()

  const initials = user.name
    .split(" ")
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase()

  const [hostname] = React.useState<string>(() => getHostname())

  const onLogout = () => {
    logout()
    navigate("/login", { replace: true })
  }

  const onOpenSettings = (e?: Event) => {
    void e
    navigate("/settings", { replace: false })
  }

  const statusBadge = (() => {
    if (pwa.isStandalone) return { label: "Installed", tone: "emerald" as const }
    if (pwa.serviceWorkerReady) return { label: "PWA Ready", tone: "emerald" as const }
    if (pwa.serviceWorkerState === "not-installed" || pwa.serviceWorkerState === "unsupported") {
      return { label: "Unavailable", tone: "amber" as const }
    }
    return { label: "Pending…", tone: "amber" as const }
  })()
  const statusTone = statusBadge.tone

  const canActuallyInstall = pwa.installPromptAvailable && !pwa.isStandalone

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground md:h-8 md:p-0"
            >
              <Avatar className="h-8 w-8 rounded-lg">
                <AvatarFallback className="rounded-lg">{initials}</AvatarFallback>
              </Avatar>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold">{user.name}</span>
                <span className="truncate text-xs">{user.email}</span>
              </div>
              <ChevronsUpDown className="ml-auto size-4" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-[--radix-dropdown-menu-trigger-width] min-w-72 rounded-lg p-0"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            <div className="flex flex-col gap-2.5 border-b border-border/70 bg-gradient-to-b from-sidebar-accent/50 to-transparent p-3">
              <div className="flex items-center gap-2 px-0.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-md border border-sidebar-border bg-background text-[11px font-semibold text-primary">
                  N
                </div>
                <div className="grid flex-1 min-w-0">
                  <div className="truncate text-[13px] font-semibold leading-tight text-foreground">
                    Nabat SaaS
                  </div>
                  <div className="truncate text-[11px] text-muted-foreground">
                    App version v{pwa.appVersion}
                  </div>
                </div>
                <Badge
                  variant="outline"
                  className={cn(
                    "h-5 gap-1 px-1.5 text-[10px] font-medium",
                    statusTone === "emerald"
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                      : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400"
                  )}>
                  {statusTone === "emerald" ? (
                    <CheckCircle2 className="h-2.5 w-2.5" />
                  ) : (
                    <AlertCircle className="h-2.5 w-2.5" />
                  )}
                  {statusBadge.label}
                </Badge>
              </div>
              <div className="flex items-center gap-1.5 px-0.5 text-[10.5px] text-muted-foreground">
                <Globe className="h-3 w-3" />
                <span className="truncate">{hostname}</span>
                <span className="text-sidebar-border/80 mx-1">·</span>
                <span>SW: {pwa.serviceWorkerState}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!canActuallyInstall}
                      onClick={() => void pwa.installApp()}
                      className="h-8 gap-1 text-[11px]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {pwa.isStandalone ? "Installed" : "Install App"}
                    </Button>
                  </TooltipTrigger>
                  {!canActuallyInstall ? (
                    <TooltipContent side="bottom" className="max-w-56 text-[10.5px]">
                      {pwa.isStandalone
                        ? "App is already running in standalone mode."
                        : pwa.serviceWorkerState === "unsupported"
                          ? "Service worker is not supported in this browser."
                          : "Install prompt not provided by browser. You can install the app via the browser menu."}
                    </TooltipContent>
                  ) : null}
                </Tooltip>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onSelect={onOpenSettings}
                  onClick={(e) => {
                    e.preventDefault()
                    navigate("/settings")
                  }}
                  className="h-8 gap-1 text-[11px]"
                >
                  <Settings className="h-3.5 w-3.5" />
                  Settings
                </Button>
              </div>
            </div>

            <DropdownMenuLabel className="p-0 pt-2 pb-1 font-normal">
              <div className="flex items-center gap-2 px-2 py-1 text-left text-sm">
                <Avatar className="h-8 w-8 rounded-lg">
                  <AvatarFallback className="rounded-lg">{initials}</AvatarFallback>
                </Avatar>
                <div className="grid flex-1 min-w-0 text-left text-sm leading-tight">
                  <span className="truncate font-semibold">{user.name}</span>
                  <span className="truncate text-xs">{user.email}</span>
                </div>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem>
              <User />
              Profile
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={(e) => { e.preventDefault(); navigate("/settings") }}>
              <Settings />
              Settings
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <div className="flex flex-col gap-0.5 px-2 py-1.5 text-[10.5px] text-muted-foreground">
              <div className="flex items-center justify-between">
                <span>Version</span>
                <span className="font-medium text-foreground">v{pwa.appVersion}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>PWA</span>
                <span className="font-medium text-foreground">{statusBadge.label}</span>
              </div>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onLogout}>
              <LogOut />
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

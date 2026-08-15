import { AppSidebar } from "@/components/app-sidebar"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
} from "@/components/ui/breadcrumb"
import { Separator } from "@/components/ui/separator"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { X, Download, WifiOff } from "lucide-react"
import { usePwa } from "@/providers/PwaProvider"
import { useLocation } from "react-router-dom"

export function AppLayout({ children }: { children: ReactNode }) {
  const { updatePrompt, offlineReady, dismiss } = usePwa()
  const location = useLocation()
  const showUpdateBanner = updatePrompt.state === "prompt"
  const showOfflineBanner = offlineReady && !showUpdateBanner
  const showSecondarySidebar =
    location.pathname.startsWith("/orders") ||
    location.pathname.startsWith("/delivery")
  const sidebarWidth = showSecondarySidebar ? "337px" : undefined

  return (
    <SidebarProvider
      className="h-screen w-full overflow-hidden"
      style={
        sidebarWidth
          ? ({
              "--sidebar-width": sidebarWidth,
              "--sidebar-width-icon": "49px",
            } as React.CSSProperties)
          : ({
              "--sidebar-width": "49px",
              "--sidebar-width-icon": "49px",
            } as React.CSSProperties)
      }
    >
      <AppSidebar showSecondarySidebar={showSecondarySidebar} />
      <SidebarInset className="h-screen overflow-hidden">
        <header className="flex h-16 shrink-0 items-center gap-2 border-b px-4">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-2 h-4" />
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbPage>
                  {location.pathname.startsWith("/settings")
                    ? "Settings"
                    : location.pathname.startsWith("/delivery")
                      ? "Delivery"
                      : location.pathname.startsWith("/orders")
                        ? "Orders"
                        : "Home"}
                </BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        </header>
        {showUpdateBanner && (
          <div className="flex items-center gap-3 border-b border-amber-200/60 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-700/40 dark:bg-amber-500/10 dark:text-amber-200">
            <Download className="h-4 w-4 shrink-0" />
            <span className="truncate">
              A new version of Nabat SaaS is available.
            </span>
            <span className="ml-auto flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="default"
                className="h-7 bg-amber-600 px-2.5 text-[11px] text-white hover:bg-amber-700"
                onClick={() => {
                  if (updatePrompt.state === "prompt") updatePrompt.apply()
                }}
              >
                Update
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-[11px] hover:bg-amber-100 dark:hover:bg-amber-500/20"
                onClick={dismiss}
                aria-label="Dismiss update notice"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </span>
          </div>
        )}
        {showOfflineBanner && (
          <div className="flex items-center gap-3 border-b border-emerald-200/60 bg-emerald-50 px-4 py-2 text-[11px] text-emerald-900 dark:border-emerald-700/40 dark:bg-emerald-500/10 dark:text-emerald-200">
            <WifiOff className="h-3.5 w-3.5 shrink-0" />
            <span>
              Nabat SaaS cache is ready. The app can run offline.
            </span>
          </div>
        )}
        <main className="flex flex-1 flex-col gap-4 p-4 overflow-y-auto md:gap-6 md:p-6">
          {children}
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}

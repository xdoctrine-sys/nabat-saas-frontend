import {
  Clock,
  Users,
  Navigation,
  MapPin,
  CheckCircle2,
} from "lucide-react"
import type { Delivery } from "@/lib/delivery-permissions"
import { cn } from "@/lib/utils"

export interface DeliveryProgressProps {
  delivery: Delivery
  className?: string
}

const STEPS = [
  { key: "ready", label: "Ready", icon: Clock, check: (d: Delivery) => !!d.readyAt },
  { key: "assigned", label: "Assigned", icon: Users, check: (d: Delivery) => !!d.assignedAt },
  { key: "in_transit", label: "In Transit", icon: Navigation, check: (d: Delivery) => !!d.startedAt },
  { key: "arrived", label: "Arrived", icon: MapPin, check: (d: Delivery) => !!d.arrivedAt },
  { key: "delivered", label: "Delivered", icon: CheckCircle2, check: (d: Delivery) => d.status === "delivered" },
] as const

export function DeliveryProgress({ delivery, className }: DeliveryProgressProps) {
  return (
    <div className={cn("flex items-center w-full gap-1", className)}>
      {STEPS.map((step, i) => {
        const Icon = step.icon
        const done = step.check(delivery)
        const isLast = i === STEPS.length - 1
        return (
          <div key={step.key} className="flex items-center flex-1 last:flex-none">
            <div
              className={cn(
                "flex flex-col items-center gap-0.5 min-w-0 flex-shrink-0",
                done ? "text-foreground" : "text-muted-foreground/60"
              )}
              title={step.label}
            >
              <span
                className={cn(
                  "flex h-6 w-6 items-center justify-center rounded-full border text-[10px]",
                  done
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-muted-foreground/60"
                )}
              >
                <Icon className="h-3 w-3" />
              </span>
              <span className="text-[10px] font-medium leading-tight hidden sm:block">
                {step.label}
              </span>
            </div>
            {!isLast && (
              <div className="flex-1 h-[2px] mx-1 rounded bg-border overflow-hidden min-w-[12px]">
                <div
                  className={cn(
                    "h-full transition-all",
                    done ? "bg-primary w-full" : "w-0"
                  )}
                />
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

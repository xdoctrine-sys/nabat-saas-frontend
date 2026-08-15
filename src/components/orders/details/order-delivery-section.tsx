import { MapPin, Compass } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { DeliveryAddress } from "@/services/demo-orders-create"

export interface OrderDeliverySectionProps {
  address: DeliveryAddress
  editing?: boolean
  onZoneChange?: (v: string) => void
  onStreetChange?: (v: string) => void
  onBuildingChange?: (v: string) => void
  onViewLocation?: () => void
  onChangeLocation?: () => void
  className?: string
}

export function OrderDeliverySection({
  address,
  editing,
  onZoneChange,
  onStreetChange,
  onBuildingChange,
  onViewLocation,
  onChangeLocation,
  className,
}: OrderDeliverySectionProps) {
  const hasLocation =
    !!address.location?.locationLabel ||
    (address.location?.latitude != null && address.location?.longitude != null)
  return (
    <section className={cn("space-y-0 p-0 sm:p-0", className)}>
      <div className="flex items-center gap-2 border-y border-sidebar-border bg-sidebar-accent/70 px-4 py-3 sm:px-6">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-sidebar text-sidebar-foreground">
          <Compass className="h-3.5 w-3.5" />
        </div>
        <h3 className="text-sm font-semibold">Delivery Address</h3>
      </div>
      <div className="p-4 sm:p-6">
        {editing ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="zone" className="text-xs text-sidebar-foreground/60">
                Zone / Area
              </Label>
              <Input
                id="zone"
                value={address.zone ?? ""}
                onChange={(e) => onZoneChange?.(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="street" className="text-xs text-sidebar-foreground/60">
                Street
              </Label>
              <Input
                id="street"
                value={address.street ?? ""}
                onChange={(e) => onStreetChange?.(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bld" className="text-xs text-sidebar-foreground/60">
                Building Number
              </Label>
              <Input
                id="bld"
                value={address.buildingNumber ?? ""}
                onChange={(e) => onBuildingChange?.(e.target.value)}
              />
            </div>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <div className="text-xs text-sidebar-foreground/60">Zone</div>
              <div className="mt-0.5 text-sm font-medium">
                {address.zone ?? "—"}
              </div>
            </div>
            <div>
              <div className="text-xs text-sidebar-foreground/60">Street</div>
              <div className="mt-0.5 text-sm font-medium">
                {address.street ?? "—"}
              </div>
            </div>
            <div>
              <div className="text-xs text-sidebar-foreground/60">Building Number</div>
              <div className="mt-0.5 text-sm font-medium">
                {address.buildingNumber ?? "—"}
              </div>
            </div>
          </div>
        )}
        <div className="mt-3">
          {editing ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onChangeLocation}
              className="h-8 px-2.5 text-xs"
            >
              <MapPin className="mr-1.5 h-3.5 w-3.5" />
              Change Location
            </Button>
          ) : hasLocation ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onViewLocation}
              className="h-8 px-2 text-xs text-primary"
            >
              <MapPin className="mr-1.5 h-3.5 w-3.5" />
              View Location
            </Button>
          ) : null}
        </div>
      </div>
    </section>
  )
}

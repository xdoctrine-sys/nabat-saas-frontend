import { MapPin, Phone, MessageCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { DemoOrderDetail } from "@/data/demo-order-details"
import type { Delivery } from "@/lib/delivery-permissions"
import {
  buildLocationUrl,
  buildTelUri,
  buildWhatsAppCustomerUri,
} from "@/lib/delivery-permissions"

export interface DeliveryQuickActionsProps {
  detail: DemoOrderDetail | null
  delivery: Delivery
  className?: string
  size?: "sm" | "lg"
}

export function DeliveryQuickActions({
  detail,
  delivery,
  className,
  size = "sm",
}: DeliveryQuickActionsProps) {
  const phone = detail?.mobileNumber || detail?.customerPhone
  const locationUrl = buildLocationUrl({
    latitude: delivery.latitude,
    longitude: delivery.longitude,
    zone: delivery.zone,
    street: delivery.street,
    buildingNumber: delivery.buildingNumber,
  })
  const telUri = buildTelUri({ phone })
  const waUri = buildWhatsAppCustomerUri({ phone })

  const btnSize = size === "lg" ? "lg" : "sm"
  const btnGap = size === "lg" ? "gap-2" : "gap-1.5"

  return (
    <div className={`grid grid-cols-3 gap-2 ${className ?? ""}`}>
      <Button
        type="button"
        variant="outline"
        size={btnSize}
        onClick={() => (telUri ? (window.location.href = telUri) : undefined)}
        disabled={!phone}
        className={`min-h-10 h-auto py-2.5 flex-col gap-0.5 ${btnGap}`}
      >
        <Phone className="h-4 w-4" />
        <span className="text-[11px] font-medium">Call</span>
      </Button>
      <Button
        type="button"
        variant="outline"
        size={btnSize}
        onClick={() => (waUri ? window.open(waUri, "_blank", "noopener,noreferrer") : undefined)}
        disabled={!phone}
        className={`min-h-10 h-auto py-2.5 flex-col gap-0.5 ${btnGap}`}
      >
        <MessageCircle className="h-4 w-4" />
        <span className="text-[11px] font-medium">WhatsApp</span>
      </Button>
      <Button
        type="button"
        variant="outline"
        size={btnSize}
        onClick={() => window.open(locationUrl, "_blank", "noopener,noreferrer")}
        className={`min-h-10 h-auto py-2.5 flex-col gap-0.5 ${btnGap}`}
      >
        <MapPin className="h-4 w-4" />
        <span className="text-[11px] font-medium">Maps</span>
      </Button>
    </div>
  )
}

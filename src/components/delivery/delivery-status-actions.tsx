import {
  Truck,
  Navigation,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  MapPin,
  Phone,
  MessageCircle,
  ArrowRight,
  Users,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import type { DemoOrderDetail } from "@/data/demo-order-details"
import type { Delivery, DeliveryCurrentUser, Driver } from "@/lib/delivery-permissions"
import {
  canTakeDelivery,
  canAssignDriver,
  canStartDelivery,
  canMarkArrived,
  canCompleteDelivery,
  canFailDelivery,
  canRescheduleDelivery,
  buildLocationUrl,
  buildTelUri,
  buildWhatsAppCustomerUri,
} from "@/lib/delivery-permissions"

export interface DeliveryStatusActionsProps {
  detail: DemoOrderDetail
  delivery: Delivery
  currentUser: DeliveryCurrentUser
  drivers: Driver[]
  onTake?: () => void
  onAssignRequest?: () => void
  onStart?: () => void
  onArrive?: () => void
  onOpenComplete?: () => void
  onOpenFail?: () => void
  onOpenReschedule?: () => void
  onOpenLocation?: () => void
  onCallCustomer?: () => void
  onWhatsAppCustomer?: () => void
}

export function DeliveryStatusActions({
  detail,
  delivery,
  currentUser,
  onTake,
  onAssignRequest,
  onStart,
  onArrive,
  onOpenComplete,
  onOpenFail,
  onOpenReschedule,
  onOpenLocation,
  onCallCustomer,
  onWhatsAppCustomer,
}: DeliveryStatusActionsProps) {
  const phone = detail.mobileNumber || detail.customerPhone
  const locationUrl = buildLocationUrl({
    latitude: delivery.latitude,
    longitude: delivery.longitude,
    zone: delivery.zone,
    street: delivery.street,
    buildingNumber: delivery.buildingNumber,
  })
  const telUri = buildTelUri({ phone })
  const waUri = buildWhatsAppCustomerUri({ phone })

  const handleLocation = () => {
    if (onOpenLocation) {
      onOpenLocation()
    } else {
      window.open(locationUrl, "_blank", "noopener,noreferrer")
    }
  }

  const handleCall = () => {
    if (onCallCustomer) {
      onCallCustomer()
    } else if (telUri) {
      window.location.href = telUri
    }
  }

  const handleWhatsApp = () => {
    if (onWhatsAppCustomer) {
      onWhatsAppCustomer()
    } else if (waUri) {
      window.open(waUri, "_blank", "noopener,noreferrer")
    }
  }

  return (
    <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-stretch">
      {canTakeDelivery(delivery, currentUser) && onTake && (
        <Button
          type="button"
          size="lg"
          onClick={onTake}
          className="min-h-10 md:flex-1 md:min-w-[180px] gap-2"
        >
          <Truck className="h-4 w-4" />
          Take Delivery
        </Button>
      )}

      {canAssignDriver(delivery, currentUser) && onAssignRequest && (
        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={onAssignRequest}
          className="min-h-10 md:min-w-[180px] gap-2"
        >
          <Users className="h-4 w-4" />
          Assign Driver
        </Button>
      )}

      {canStartDelivery(delivery, currentUser) && onStart && (
        <Button
          type="button"
          size="lg"
          onClick={onStart}
          className="min-h-10 md:flex-1 md:min-w-[180px] gap-2"
        >
          <Navigation className="h-4 w-4" />
          Start Delivery
        </Button>
      )}

      {canMarkArrived(delivery, currentUser) && onArrive && (
        <Button
          type="button"
          variant="secondary"
          size="lg"
          onClick={onArrive}
          className="min-h-10 md:flex-1 md:min-w-[180px] gap-2"
        >
          <MapPin className="h-4 w-4" />
          Mark Arrived
        </Button>
      )}

      {canCompleteDelivery(delivery, currentUser) && onOpenComplete && (
        <Button
          type="button"
          size="lg"
          onClick={onOpenComplete}
          className="min-h-10 md:flex-1 md:min-w-[180px] gap-2"
        >
          <CheckCircle2 className="h-4 w-4" />
          Complete Delivery
        </Button>
      )}

      {canFailDelivery(delivery, currentUser) && onOpenFail && (
        <Button
          type="button"
          variant="destructive"
          size="lg"
          onClick={onOpenFail}
          className="min-h-10 md:min-w-[160px] gap-2"
        >
          <AlertTriangle className="h-4 w-4" />
          Fail
        </Button>
      )}

      {canRescheduleDelivery(delivery, currentUser) && onOpenReschedule && (
        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={onOpenReschedule}
          className="min-h-10 md:min-w-[160px] gap-2"
        >
          <Calendar className="h-4 w-4" />
          Reschedule
        </Button>
      )}

      <div className="flex flex-1 flex-wrap items-stretch gap-2 md:justify-end">
        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={handleLocation}
          className="min-h-10 gap-2"
        >
          <MapPin className="h-4 w-4" />
          Location
          <ArrowRight className="h-3.5 w-3.5 opacity-60" />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={handleCall}
          className="min-h-10 gap-2"
          disabled={!phone}
        >
          <Phone className="h-4 w-4" />
          Call
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={handleWhatsApp}
          className="min-h-10 gap-2"
          disabled={!phone}
        >
          <MessageCircle className="h-4 w-4" />
          WhatsApp
        </Button>
      </div>
    </div>
  )
}

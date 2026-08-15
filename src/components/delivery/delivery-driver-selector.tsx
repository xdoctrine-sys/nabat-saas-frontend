import { useState } from "react"
import { Truck } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import type { Driver } from "@/lib/delivery-permissions"

export interface DeliveryDriverSelectorProps {
  open: boolean
  onOpenChange: (b: boolean) => void
  drivers: Driver[]
  currentDriverId?: string | null
  onAssign: (driverId: string) => void
  orderNumber: string
}

export function DeliveryDriverSelector({
  open,
  onOpenChange,
  drivers,
  currentDriverId,
  onAssign,
  orderNumber,
}: DeliveryDriverSelectorProps) {
  const [selected, setSelected] = useState<string>(currentDriverId ?? "")

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Truck className="h-5 w-5" />
            Assign Driver
          </DialogTitle>
          <DialogDescription>
            Assign a driver to order <span className="font-mono font-medium text-foreground">{orderNumber}</span>.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="driver-select">Driver</Label>
            <Select
              value={selected}
              onValueChange={setSelected}
            >
              <SelectTrigger id="driver-select">
                <SelectValue placeholder="Select a driver…" />
              </SelectTrigger>
              <SelectContent>
                {drivers.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{d.name}</span>
                      {d.phone && (
                        <span className="text-xs text-muted-foreground">· {d.phone}</span>
                      )}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!selected}
            onClick={() => {
              onAssign(selected)
              onOpenChange(false)
            }}
          >
            Assign
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

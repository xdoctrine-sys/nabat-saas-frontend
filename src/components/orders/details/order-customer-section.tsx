import { User, Phone } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

export interface OrderCustomerSectionProps {
  customerName: string
  mobileNumber: string
  editing?: boolean
  onCustomerNameChange?: (v: string) => void
  onMobileChange?: (v: string) => void
  className?: string
}

export function OrderCustomerSection({
  customerName,
  mobileNumber,
  editing,
  onCustomerNameChange,
  onMobileChange,
  className,
}: OrderCustomerSectionProps) {
  return (
    <section className={cn("space-y-0 p-0 sm:p-0", className)}>
      <div className="flex items-center gap-2 border-y border-sidebar-border bg-sidebar-accent/70 px-4 py-3 sm:px-6">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-sidebar text-sidebar-foreground">
          <User className="h-3.5 w-3.5" />
        </div>
        <h3 className="text-sm font-semibold">Customer</h3>
      </div>
      <div className="p-4 sm:p-6">
        {editing ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cust-name" className="text-xs text-sidebar-foreground/60">
                Customer Name
              </Label>
              <Input
                id="cust-name"
                value={customerName}
                onChange={(e) => onCustomerNameChange?.(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cust-mobile" className="text-xs text-sidebar-foreground/60">
                Mobile Number
              </Label>
              <Input
                id="cust-mobile"
                value={mobileNumber}
                onChange={(e) => onMobileChange?.(e.target.value)}
              />
            </div>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <div className="text-xs text-sidebar-foreground/60">Customer Name</div>
              <div className="mt-0.5 flex items-center gap-2 text-sm font-medium">
                <User className="h-3.5 w-3.5 text-sidebar-foreground/60" />
                {customerName}
              </div>
            </div>
            <div>
              <div className="text-xs text-sidebar-foreground/60">Mobile Number</div>
              <div className="mt-0.5 flex items-center gap-2 text-sm font-medium">
                <Phone className="h-3.5 w-3.5 text-sidebar-foreground/60" />
                {mobileNumber}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

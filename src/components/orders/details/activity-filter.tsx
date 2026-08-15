import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  ACTIVITY_FILTER_CATEGORIES,
  type ActivityFilterCategory,
} from "@/data/demo-order-details"
import { Filter } from "lucide-react"

export interface ActivityFilterProps {
  value: ActivityFilterCategory
  onChange: (v: ActivityFilterCategory) => void
  className?: string
}

export function ActivityFilter({ value, onChange, className }: ActivityFilterProps) {
  return (
    <div className={className}>
      <Select
        value={value}
        onValueChange={(v) => onChange(v as ActivityFilterCategory)}
      >
        <SelectTrigger className="h-9 w-full pl-3 text-xs sm:w-[180px]">
          <Filter className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
          <SelectValue />
        </SelectTrigger>
        <SelectContent
          position="popper"
          className="z-[100] bg-white text-neutral-900 dark:bg-neutral-900 dark:text-neutral-100"
        >
          {ACTIVITY_FILTER_CATEGORIES.map((c) => (
            <SelectItem key={c.value} value={c.value} className="text-xs">
              {c.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

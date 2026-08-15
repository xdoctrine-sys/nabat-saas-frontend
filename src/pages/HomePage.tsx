import {
  Card,
  CardContent,
} from "@/components/ui/card"
import {
  Badge
} from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import {
  Package,
  Clock,
  CheckCircle2,
  DollarSign,
  ShoppingBag,
  Calendar,
  XCircle,
  Truck,
  TrendingUp,
  TrendingDown,
  BarChart3,
  PieChart,
  DollarSign as RevenueIcon,
  ShoppingCart as ProductsIcon,
  ArrowUpRight,
  ArrowDownRight,
  Minus
} from "lucide-react"
import { cn } from "@/lib/utils"

type Trend = "up" | "down" | "flat"

interface StatCardProps {
  label: string
  value: string
  hint: string
  trend?: Trend
  trendLabel?: string
  icon: React.ComponentType<{ className?: string }>
  iconClass?: string
  accent?: "emerald" | "amber" | "blue" | "rose"
}

function StatCard({
  label,
  value,
  hint,
  trend,
  trendLabel,
  icon: Icon,
  iconClass,
  accent = "emerald",
}: StatCardProps) {
  const accentRing = {
    emerald: "ring-emerald-500/10",
    amber: "ring-amber-500/10",
    blue: "ring-blue-500/10",
    rose: "ring-rose-500/10",
  }[accent]
  const accentBg = {
    emerald: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400",
    amber: "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400",
    blue: "bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400",
    rose: "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400",
  }[accent]

  const TrendIcon = trend === "up" ? ArrowUpRight : trend === "down" ? ArrowDownRight : Minus
  const trendClass =
    trend === "up"
      ? "text-emerald-600 dark:text-emerald-400"
      : trend === "down"
        ? "text-rose-600 dark:text-rose-400"
        : "text-muted-foreground"

  return (
    <Card className="border-border/70 bg-card shadow-none">
      <CardContent className="p-4 md:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              {label}
            </p>
            <div className="mt-1.5 flex items-baseline gap-2">
              <div className="text-2xl font-semibold tracking-tight">
                {value}
              </div>
              {trend && trendLabel ? (
                <span className={cn("inline-flex items-center gap-0.5 text-[11px] font-medium", trendClass)}>
                  <TrendIcon className="h-3 w-3" />
                  {trendLabel}
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>
          </div>
          <div
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-md ring-1 ring-inset",
              accentBg,
              accentRing,
              iconClass,
            )}
          >
            <Icon className="h-[18px] w-[18px]" />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

interface ChartSlotProps {
  title: string
  description: string
  icon: React.ComponentType<{ className?: string }>
}

function ChartSlot({ title, description, icon: Icon }: ChartSlotProps) {
  return (
    <Card className="flex min-h-[220px] flex-col border-border/70 bg-card shadow-none">
      <div className="flex items-center justify-between px-4 pt-4 pb-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-sidebar text-sidebar-foreground/80 ring-1 ring-border">
            <Icon className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold leading-tight">{title}</h3>
            <p className="text-[11px] text-muted-foreground">{description}</p>
          </div>
        </div>
        <Badge variant="outline" className="text-[10.5px] font-normal">
          Préparé
        </Badge>
      </div>
      <Separator />
      <div className="flex flex-1 items-center justify-center p-4">
        <div className="grid w-full place-items-center gap-2 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
            <BarChart3 className="h-5 w-5 text-muted-foreground" />
          </div>
          <p className="text-xs text-muted-foreground">
            Données graphiques — intégration prochainement
          </p>
          <p className="text-[11px] text-muted-foreground/70">
            Placeholder structurel, pas de librairie de charts connectée.
          </p>
        </div>
      </div>
    </Card>
  )
}

const PRIMARY_STATS: StatCardProps[] = [
  {
    label: "Orders Today",
    value: "12",
    hint: "+3 vs yesterday",
    trend: "up",
    trendLabel: "+25%",
    icon: Package,
    accent: "emerald",
  },
  {
    label: "Pending",
    value: "4",
    hint: "Awaiting processing",
    trend: "flat",
    trendLabel: "stable",
    icon: Clock,
    accent: "amber",
  },
  {
    label: "Delivered Today",
    value: "8",
    hint: "All delivered before ETA",
    trend: "up",
    trendLabel: "+1",
    icon: CheckCircle2,
    accent: "emerald",
  },
  {
    label: "Revenue Today",
    value: "1,840 MAD",
    hint: "8 orders completed",
    trend: "up",
    trendLabel: "+12.4%",
    icon: DollarSign,
    accent: "blue",
  },
]

const SECONDARY_STATS: StatCardProps[] = [
  {
    label: "Average Order Value",
    value: "230 MAD",
    hint: "Last 7 days",
    trend: "up",
    trendLabel: "+4.1%",
    icon: ShoppingBag,
    accent: "blue",
  },
  {
    label: "Orders This Week",
    value: "68",
    hint: "Monday — now",
    trend: "up",
    trendLabel: "+9 vs last week",
    icon: Calendar,
    accent: "emerald",
  },
  {
    label: "Cancelled Orders",
    value: "2",
    hint: "This week",
    trend: "down",
    trendLabel: "-3",
    icon: XCircle,
    accent: "rose",
  },
  {
    label: "Active Deliveries",
    value: "5",
    hint: "Out for delivery now",
    trend: "up",
    trendLabel: "+2",
    icon: Truck,
    accent: "amber",
  },
]

export function HomePage({ compact = false }: { compact?: boolean }) {
  return (
    <div className={cn("flex min-h-0 w-full flex-col gap-5", compact ? "p-3 sm:p-4" : "")}>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h1 className={cn("font-semibold tracking-tight text-foreground", compact ? "text-lg" : "text-2xl")}>
              {compact ? "Overview" : "Dashboard"}
            </h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Vue de l&apos;activité Nabat en temps réel — données démo.
            </p>
          </div>
          <div className="hidden items-center gap-2 sm:flex">
            <Badge variant="outline" className="gap-1.5 text-[11px] font-normal text-muted-foreground">
              <TrendingUp className="h-3 w-3 text-emerald-500" />
              Semaine en hausse
            </Badge>
            <Badge variant="outline" className="gap-1.5 text-[11px] font-normal text-muted-foreground">
              <TrendingDown className="h-3 w-3 text-rose-500" />
              Annulations en baisse
            </Badge>
          </div>
        </div>
      </div>

      <div className="grid gap-3 grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
        {PRIMARY_STATS.map((s) => (
          <StatCard key={s.label} {...s} />
        ))}
      </div>

      <div className="grid gap-3 grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
        {SECONDARY_STATS.map((s) => (
          <StatCard key={s.label} {...s} />
        ))}
      </div>

      <div className="mt-1 flex items-center gap-3">
        <h2 className="text-sm font-semibold tracking-tight">Analyse détaillée</h2>
        <div className="h-px flex-1 bg-border" />
      </div>

      <div className="grid gap-3 grid-cols-1 lg:grid-cols-2">
        <ChartSlot
          title="Sales Overview"
          description="Chiffre d&apos;affaires journalier sur 14 jours"
          icon={BarChart3}
        />
        <ChartSlot
          title="Orders by Status"
          description="Répartition des statuts de commande"
          icon={PieChart}
        />
        <ChartSlot
          title="Revenue"
          description="Évolution mensuelle vs objectif"
          icon={RevenueIcon}
        />
        <ChartSlot
          title="Top Products"
          description="Produits les plus commandés"
          icon={ProductsIcon}
        />
      </div>
    </div>
  )
}

export default HomePage

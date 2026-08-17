import * as React from "react"
import { PosView } from "./step-products"
import { CreateOrderHeader } from "./wizard-header"
import type { OrderDraft } from "@/lib/order-wizard"
import { emptyOrderDraft } from "@/lib/order-wizard"
import type { CreatedOrder } from "@/services/demo-orders-create"
import type { CreateOrderBackendResult } from "@/services/api/orders"
import {
  DEFAULT_PRODUCT_GRID_COLS,
  useProductGridColumns,
  type ProductGridColumns,
} from "../shared/product-grid-column-control"

export interface CreateOrderWizardProps {
  onClose: () => void
  onOrderCreated?: (
    order: CreatedOrder,
    backend?: CreateOrderBackendResult
  ) => void
}

export function CreateOrderWizard({ onClose, onOrderCreated }: CreateOrderWizardProps) {
  const [orderDraft, setOrderDraft] =
    React.useState<OrderDraft>(emptyOrderDraft)
  const [productQuery, setProductQuery] = React.useState("")
  const [
    gridColumns,
    setGridColumns,
  ] = useProductGridColumns() as unknown as [
    ProductGridColumns,
    (c: ProductGridColumns) => void,
    ProductGridColumns,
  ]
  void DEFAULT_PRODUCT_GRID_COLS

  const updateDraft = React.useCallback(
    (updater: (prev: OrderDraft) => OrderDraft) => {
      setOrderDraft((prev) => updater(prev))
    },
    []
  )

  return (
    <div className="flex h-full w-full min-h-0 flex-col overflow-hidden bg-background text-foreground" style={{ height: "100dvh", maxHeight: "100dvh" }}>
      <CreateOrderHeader
        onClose={onClose}
        query={productQuery}
        onQueryChange={setProductQuery}
        gridColumns={gridColumns}
        onGridColumnsChange={setGridColumns}
      />
      <div className="flex flex-1 min-h-0 flex-col overflow-hidden bg-background">
        <PosView
          draft={orderDraft}
          onUpdateDraft={updateDraft}
          onClose={onClose}
          query={productQuery}
          onQueryChange={setProductQuery}
          gridColumns={gridColumns}
          onGridColumnsChange={setGridColumns}
          onOrderCreated={onOrderCreated}
        />
      </div>
    </div>
  )
}

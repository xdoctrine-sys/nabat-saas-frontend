export interface ApiPaginated<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

export type ApiUserRole = "all_staff" | "sales" | "warehouse" | "driver" | "manager" | "admin"

export interface ApiCurrentUserRaw {
  id?: number
  results?: ApiCurrentUserRaw[]
  count?: number
  username?: string
  email?: string
  first_name?: string | null
  last_name?: string | null
  is_staff?: boolean
  is_superuser?: boolean
  can_access_orderdesk?: string | boolean
  groups?: string | unknown[]
  permissions?: string | unknown[]
}

export interface ApiCurrentUser {
  id: number | null
  username: string
  email: string
  firstName: string | null
  lastName: string | null
  fullName: string
  isStaff: boolean
  isSuperuser: boolean
  role: ApiUserRole
}

export type ApiOrderStatus =
  | "new_order"
  | "pending"
  | "processing"
  | "preparing"
  | "shipping"
  | "delivered"
  | "cancelled"
  | "refunded"

export interface ApiOrderItemRaw {
  id?: string | number
  product_id?: string | number
  productId?: string | number
  product_name?: string
  productName?: string
  product_image?: string | null
  unit_price?: string | number
  unitPrice?: string | number
  price?: string | number
  quantity?: string | number
  qty?: string | number
  subtotal?: string | number
  lineTotal?: string | number
  line_total?: string | number
  image?: string | null
  addons?: ApiOrderAddonRaw[]
}

export interface ApiOrderAddonRaw {
  id?: string | number
  product_id?: string | number
  productId?: string | number
  product_name?: string
  productName?: string
  price?: string | number
  unit_price?: string | number
  quantity?: string | number
  image?: string | null
}

export interface ApiTimelineEventRaw {
  id?: string | number
  type?: string
  event_type?: string
  title?: string
  message?: string
  description?: string
  actor?: string
  actor_name?: string
  metadata?: Record<string, unknown> | null
  created_at?: string
  createdAt?: string
  attachment?: unknown | null
}

export interface ApiAttachmentRaw {
  id?: string | number
  type?: "image" | "document"
  kind?: string
  url?: string
  name?: string
  mimeType?: string
  sizeBytes?: number
  created_at?: string
}


export type PaymentMethod = "cash" | "fawran" | "transfer" | "card" | "link"

export interface ApiPaymentProof {
  name: string
  contentType: string
  size: number
  downloadUrl: string
}

export interface ApiPaymentVerifier {
  id: string | number
  name: string
}

export interface ApiCreatedBy {
  id: string | number
  name: string
}

export interface ApiOrderPaymentVerification {
  id: string | number
  status: string
  paymentMethod: PaymentMethod
  amountReceived: string | number
  currency: string
  reference: string | null
  note: string | null
  proof: ApiPaymentProof | null
  verifiedBy: ApiPaymentVerifier | null
  verifiedAt: string | null
  createdAt: string
}

export interface ApiOrderSummary {
  id: number
  orderNumber: string
  customerName: string
  customerPhone: string | null
  status: ApiOrderStatus
  paymentStatus?: string | null
  paymentVerified?: boolean | null
  paymentVerifiedAt?: string | null
  paymentVerifiedBy?: ApiPaymentVerifier | null
  createdBy?: ApiCreatedBy | null
  itemsCount: string | number
  totalAmount: string | number
  deliveryFee?: string | number | null
  grandTotal?: string | number | null
  created_at: string
  updated_at?: string | null
  lastActivity?: string | null
  hasIssue?: string | boolean | null
}

export interface ApiOrderDetailRaw {
  id: number
  orderNumber?: string
  order_number?: string
  reference?: string
  customer?: string | Record<string, unknown> | null
  customerName?: string
  customer_name?: string
  customerPhone?: string
  customer_phone?: string
  mobileNumber?: string
  mobile_number?: string
  email?: string | null
  address?: string | Record<string, unknown> | null
  address_zone?: string | null
  address_street?: string | null
  address_building?: string | null
  zone?: string | null
  street?: string | null
  buildingNumber?: string | null
  building_number?: string | null
  location?: { latitude?: number; longitude?: number; label?: string } | string | null
  latitude?: number | null
  longitude?: number | null
  lat?: number | null
  lng?: number | null
  source?: string
  status?: string
  paymentStatus?: string
  payment_status?: string
  paymentVerified?: boolean | null
  paymentVerification?: ApiOrderPaymentVerification | null
  createdBy?: ApiCreatedBy | null
  totals?: string | Record<string, unknown> | null
  subtotal?: string | number
  subtotal_amount?: string | number
  discountPercentage?: string | number
  discount_percentage?: string | number
  discountAmount?: string | number
  discount_amount?: string | number
  deliveryFee?: string | number
  delivery_fee?: string | number
  tax?: string | number
  tax_amount?: string | number
  grandTotal?: string | number
  grand_total?: string | number
  items?: string | unknown[]
  lines?: unknown[]
  order_items?: unknown[]
  timeline?: string | unknown[]
  activity?: unknown[]
  events?: unknown[]
  attachments?: string | unknown[]
  delivery?: string | Record<string, unknown> | null
  createdAt?: string
  created_at?: string
  updatedAt?: string
  updated_at?: string
  order_notes?: unknown[]
  notes?: unknown[]
}

export interface ApiStaffProduct {
  id: number
  name_ar: string | null
  name_en: string | null
  name?: string
  price: string
  sale_price: string | null
  category: string
  category_id?: string | number | null
  category_name?: string | null
  categoryName?: string | null
  image: string
  image_webp?: string
  stock: number
  is_active: boolean
  sku?: string | null
  description?: string | null
  created_at?: string
}

export interface ApiProductAddon {
  id: number
  name: string
  price: string
  image: string
  stock: number
  is_active: boolean
}

import type { CartLineAddon } from "@/lib/order-wizard"
import { addonFromProduct } from "@/lib/order-wizard"
import type { DemoProduct, ProductCategory } from "@/data/demo-products"
import { DEMO_PRODUCTS } from "@/data/demo-products"
import {
  apiFetch,
  USE_BACKEND_API,
  fallbackWarn,
  isPaginated,
  API_BASE_URL,
} from "./client"
import type { ApiProductAddon, ApiStaffProduct } from "./types"

export function textFromLocalized(
  value: unknown,
  fallback: string = "Unnamed"
): string {
  if (value == null) return fallback
  if (typeof value === "string") {
    const s = value.trim()
    return s ? s : fallback
  }
  if (typeof value !== "object") {
    const s = String(value).trim()
    return s ? s : fallback
  }
  const o = value as Record<string, unknown>
  if (typeof window !== "undefined" && navigator.language?.startsWith("ar")) {
    const ar =
      o.name_ar ?? o.ar ?? o.nameAr ?? o.ar_name ?? o["الاسم"] ?? o.label_ar
    if (ar != null && typeof ar === "string" && ar.trim()) return ar.trim()
  }
  const candidatesEn = [
    o.name_en,
    o.en,
    o.nameEn,
    o.en_name,
    o.name,
    o.label,
    o.label_en,
    o.title_en,
    o.title,
    o.slug,
  ]
  for (const c of candidatesEn) {
    if (c == null) continue
    if (typeof c !== "string") continue
    const s = c.trim()
    if (s) return s
  }
  const candidatesAr = [
    o.name_ar,
    o.ar,
    o.nameAr,
    o.ar_name,
    o.label_ar,
    o.title_ar,
  ]
  for (const c of candidatesAr) {
    if (c == null) continue
    if (typeof c !== "string") continue
    const s = c.trim()
    if (s) return s
  }
  const anyStr = Object.values(o).find(
    (v): v is string => typeof v === "string" && !!v.trim()
  )
  return anyStr ? anyStr.trim() : fallback
}

function pickAddonOrProductName(p: ApiStaffProduct | ApiProductAddon | Record<string, unknown>, fallbackPrefix: string = "Item"): string {
  const any = p as any
  const fallback = `${fallbackPrefix} ${any.id ?? ""}`.trim()
  return textFromLocalized(any.name ?? any.name_en ?? any.name_ar ?? any.product_name ?? any.productName, fallback)
}

export interface BackendFetchError {
  message: string
  status?: number
  cause?: unknown
}

export interface BackendProductsResult {
  kind: "backend" | "demo"
  products: DemoProduct[]
  error?: BackendFetchError | null
  /** Unique raw category values observed in the backend products (if backend). */
  rawCategories: Array<{ key: string; label: string; count: number }>
  /** Pagination info when loading from backend. */
  pagination?: {
    page: number
    pageSize: number
    count: number | null
    hasNext: boolean
  } | null
}

function pickProductName(p: ApiStaffProduct): string {
  return pickAddonOrProductName(p, "Product")
}

function pickImageUrl(p: ApiStaffProduct | ApiProductAddon | Record<string, unknown>): string {
  const any = p as any
  const candidates: unknown[] = [
    any.image_webp,
    any.webp,
    any.image,
    any.thumbnail,
    any.cover_image,
    any.main_image,
    any.cover,
    any.photo,
    any.img,
    any.image_url,
    any.imageUrl,
    any.photo_url,
  ]
  for (const c of candidates) {
    if (!c) continue
    const s = String(c).trim()
    if (!s) continue
    return s
  }
  return ""
}

function pickProductPrice(p: ApiStaffProduct | ApiProductAddon | Record<string, unknown>): number {
  const any = p as any
  const tryList: unknown[] = [any.sale_price, any.price, any.final_price, any.unit_price, any.unitPrice]
  for (const v of tryList) {
    if (v == null || v === "") continue
    const n = Number(v)
    if (Number.isFinite(n) && n >= 0) return n
  }
  return 0
}

function extractRawCategoryValue(p: ApiStaffProduct): { key: string; label: string } | null {
  const any = p as any
  const candidates: unknown[] = [
    any.category_name,
    any.categoryName,
    any.category_en,
    any.category_ar,
    any.type,
  ]
  if (typeof any.category === "object" && any.category !== null) {
    const catLocalized = textFromLocalized(any.category, "")
    if (catLocalized) candidates.push(catLocalized)
    candidates.push(
      any.category.name,
      any.category.label,
      any.category.title,
      any.category.name_en,
      any.category.name_ar,
      any.category.slug,
      any.category.id != null ? String(any.category.id) : null
    )
  } else if (typeof any.category === "string" && any.category.trim()) {
    candidates.push(any.category)
  } else if (
    any.category != null &&
    typeof any.category !== "object" &&
    String(any.category).trim()
  ) {
    candidates.push(String(any.category))
  }
  for (const raw of candidates) {
    if (raw == null) continue
    const s = String(raw).trim()
    if (!s) continue
    return { key: s, label: s }
  }
  return null
}

function normalizeCategory(cat: string | null | undefined): ProductCategory {
  if (!cat) return "plant"
  const low = cat.toLowerCase()
  if (/pot/.test(low)) return "pot"
  if (/bundle|combo|pack|set|with_pot|plantpot|plant_with_pot/.test(low)) return "plant_with_pot"
  if (/accessor|addon|add-on|food|wrap|greeting|stone|deco/.test(low)) return "pot"
  return "plant"
}

function buildRawCategoryBuckets(products: ApiStaffProduct[]): BackendProductsResult["rawCategories"] {
  const acc = new Map<string, { key: string; label: string; count: number }>()
  for (const p of products) {
    const info = extractRawCategoryValue(p)
    if (!info) continue
    const hit = acc.get(info.key)
    if (hit) {
      hit.count += 1
    } else {
      acc.set(info.key, { key: info.key, label: info.label, count: 1 })
    }
  }
  return Array.from(acc.values()).sort((a, b) => b.count - a.count)
}

export function mapApiProductToProductOption(api: ApiStaffProduct): DemoProduct {
  const name = pickProductName(api)
  const price = pickProductPrice(api)
  const imageSource = pickImageUrl(api)
  const rawCatInfo = extractRawCategoryValue(api)
  const rawCategoryKey =
    rawCatInfo?.key ??
    (typeof (api as any).category === "string" && (api as any).category
      ? String((api as any).category)
      : null)
  const category = normalizeCategory(rawCategoryKey)
  return {
    id: `p-api-${api.id}`,
    name,
    category,
    price,
    imagePrompt: imageSource,
    backendCategory: rawCategoryKey ?? null,
  }
}

export function mapApiAddonToCartLineAddon(api: ApiProductAddon): CartLineAddon {
  const id = String((api as any).id ?? "")
  const safeName = pickAddonOrProductName(api, "Add-on")
  const safePrice = pickProductPrice(api)
  const imageSource = pickImageUrl(api)
  if (!id || !safeName) {
    console.warn("[AddonSelector] invalid addon skipped", api)
  }
  const productLike: DemoProduct = {
    id: id ? `addon-api-${id}` : `addon-local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: safeName,
    category: "pot",
    price: safePrice,
    imagePrompt: imageSource,
  }
  return addonFromProduct(productLike, 1)
}

const PRODUCT_CATEGORIES_FROM_DEMO: BackendProductsResult["rawCategories"] = [
  { key: "plant", label: "Plants Only", count: DEMO_PRODUCTS.filter(p => p.category === "plant").length },
  { key: "pot", label: "Pots", count: DEMO_PRODUCTS.filter(p => p.category === "pot").length },
  { key: "plant_with_pot", label: "Plants with Pots", count: DEMO_PRODUCTS.filter(p => p.category === "plant_with_pot").length },
]

export async function fetchProducts(
  params: { search?: string; page?: number; page_size?: number } = {},
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void
): Promise<BackendProductsResult> {
  const page = params.page ?? 1
  const pageSize = params.page_size ?? 20
  if (!USE_BACKEND_API) {
    return {
      kind: "demo",
      products: DEMO_PRODUCTS.slice(),
      error: null,
      rawCategories: PRODUCT_CATEGORIES_FROM_DEMO,
      pagination: {
        page,
        pageSize,
        count: DEMO_PRODUCTS.length,
        hasNext: false,
      },
    }
  }
  try {
    const query: Record<string, string | number> = {}
    if (params.search) query.search = params.search
    query.page = page
    query.page_size = pageSize
    const resp = await apiFetch<unknown>("/products/", {
      method: "GET",
      query,
    })
    let results: ApiStaffProduct[] = []
    let count: number | null = null
    let nextPresent = false
    if (isPaginated<ApiStaffProduct>(resp)) {
      results = resp.results
      count = typeof (resp as any).count === "number" ? (resp as any).count : null
      nextPresent = !!(resp as any).next || !!(resp as any).hasNext || !!(resp as any).has_more
    } else if (Array.isArray(resp)) {
      results = resp as ApiStaffProduct[]
      count = results.length
    } else if (resp && typeof resp === "object" && Array.isArray((resp as any).data)) {
      results = (resp as any).data
      if (typeof (resp as any).count === "number") count = (resp as any).count
      nextPresent = !!(resp as any).next || !!(resp as any).hasNext || !!(resp as any).has_more
    }
    if (!results.length) {
      return {
        kind: "backend",
        products: [],
        error: null,
        rawCategories: [],
        pagination: { page, pageSize, count: count ?? 0, hasNext: false },
      }
    }
    const rawCategories = buildRawCategoryBuckets(results)
    const mapped = results
      .filter((p) => p.is_active !== false)
      .map(mapApiProductToProductOption)
    let hasNext: boolean
    if (count != null) {
      hasNext = page * pageSize < count
    } else if (nextPresent) {
      hasNext = true
    } else {
      hasNext = mapped.length === pageSize
    }
    return {
      kind: "backend",
      products: mapped,
      error: null,
      rawCategories,
      pagination: { page, pageSize, count, hasNext },
    }
  } catch (err) {
    const errObj: BackendFetchError = {
      message: err instanceof Error ? err.message : String(err),
      status: (err as any)?.status,
      cause: err,
    }
    throw errObj
    void notify
  }
}

export interface RichAddon {
  id: string
  backendId: string
  name: string
  price: number
  imagePrompt: string
  category: ProductCategory
  backendCategory: string | null
  backendCategoryLabel: string | null
}

export interface FetchAddonsPageResult {
  addons: RichAddon[]
  count: number | null
  page: number
  pageSize: number
  hasNext: boolean
}

function extractAddonCategory(a: ApiProductAddon): { key: string | null; label: string | null } {
  const any = a as any
  const candidatesKey: unknown[] = []
  const candidatesLabel: unknown[] = []
  if (typeof any.category === "object" && any.category !== null) {
    const catObj = any.category as Record<string, unknown>
    const slugOrId =
      catObj.slug != null && String(catObj.slug).trim()
        ? String(catObj.slug)
        : catObj.id != null
          ? String(catObj.id)
          : null
    if (slugOrId) candidatesKey.push(slugOrId)
    candidatesLabel.push(
      catObj.name_en,
      catObj.name_ar,
      catObj.name,
      catObj.label,
      catObj.title
    )
  } else if (typeof any.category === "string" && any.category.trim()) {
    candidatesKey.push(any.category)
    candidatesLabel.push(any.category)
  } else if (
    any.category != null &&
    typeof any.category !== "object" &&
    String(any.category).trim()
  ) {
    candidatesKey.push(String(any.category))
    candidatesLabel.push(String(any.category))
  }
  if (any.categoryName != null) {
    candidatesKey.push(any.categoryName)
    candidatesLabel.push(any.categoryName)
  }
  if (any.type != null) {
    candidatesKey.push(any.type)
    candidatesLabel.push(any.type)
  }
  let key: string | null = null
  for (const raw of candidatesKey) {
    if (raw == null) continue
    const s = String(raw).trim()
    if (s) {
      key = s
      break
    }
  }
  let label: string | null = null
  for (const raw of candidatesLabel) {
    if (raw == null) continue
    const s = textFromLocalized(raw, "").trim()
    if (s) {
      label = s
      break
    }
  }
  return { key, label }
}

function normalizeRichAddonCategory(key: string | null): ProductCategory {
  if (!key) return "pot"
  const low = key.toLowerCase()
  if (/plant|tree|seed|herb|flower|sapling|palm|cactus/.test(low)) return "plant"
  if (/pot|planter|vase|urn|container/.test(low)) return "pot"
  if (/bundle|combo|pack|set|with_pot|plantpot|plant_with_pot|kit|gift/.test(low)) return "plant_with_pot"
  if (/accessor|addon|add-on|stone|deco|food|wrap|greeting|soil|fertil/.test(low)) return "pot"
  return "pot"
}

function mapApiAddonToRichAddon(api: ApiProductAddon, pageIndex: number, inPageIdx: number): RichAddon | null {
  const any = api as any
  const backendId = String(any.id ?? "").trim()
  if (!backendId) {
    console.warn("[AddonSelector] invalid addon without id skipped", api)
    return null
  }
  const safeName = pickAddonOrProductName(api, "Add-on")
  const safePrice = pickProductPrice(api)
  const imageSource = pickImageUrl(api)
  const cat = extractAddonCategory(api)
  return {
    id: `addon-api-${backendId}`,
    backendId,
    name: safeName,
    price: safePrice,
    imagePrompt: imageSource,
    category: normalizeRichAddonCategory(cat.key),
    backendCategory: cat.key,
    backendCategoryLabel: cat.label || cat.key,
  }
}

export async function fetchProductAddons(
  productId: string | number,
  params: { page?: number; page_size?: number } = {},
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void
): Promise<CartLineAddon[]> {
  if (!USE_BACKEND_API) {
    return []
  }
  try {
    const pid = typeof productId === "string" && /^p-api-\d+$/.test(productId)
      ? productId.replace(/^p-api-/, "")
      : String(productId)
    const query: Record<string, string | number> = {}
    if (params.page) query.page = params.page
    if (params.page_size) query.page_size = params.page_size
    const resp = await apiFetch<unknown>(`/products/${encodeURIComponent(pid)}/addons/`, {
      method: "GET",
      query,
    })
    let results: ApiProductAddon[] = []
    if (isPaginated<ApiProductAddon>(resp)) {
      results = resp.results
    } else if (Array.isArray(resp)) {
      results = resp as ApiProductAddon[]
    } else if (resp && typeof resp === "object" && Array.isArray((resp as any).data)) {
      results = (resp as any).data
    }
    if (!results.length) return []
    return results
      .filter((a) => a.is_active !== false)
      .map(mapApiAddonToCartLineAddon)
  } catch (err) {
    console.warn(`[api:addons] GET /api/products/${productId}/addons/ failed`, err)
    return []
  }
}

export async function fetchProductAddonsRich(
  productId: string | number,
  params: { page?: number; page_size?: number } = {},
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void
): Promise<FetchAddonsPageResult> {
  const page = params.page ?? 1
  const pageSize = params.page_size ?? 20
  const empty: FetchAddonsPageResult = { addons: [], count: 0, page, pageSize, hasNext: false }
  if (!USE_BACKEND_API) {
    return { ...empty, count: null }
  }
  try {
    const pid = typeof productId === "string" && /^p-api-\d+$/.test(productId)
      ? productId.replace(/^p-api-/, "")
      : String(productId)
    const query: Record<string, string | number> = {}
    query.page = page
    query.page_size = pageSize
    const resp = await apiFetch<unknown>(`/products/${encodeURIComponent(pid)}/addons/`, {
      method: "GET",
      query,
    })
    let results: ApiProductAddon[] = []
    let count: number | null = null
    let nextPresent = false
    if (isPaginated<ApiProductAddon>(resp)) {
      results = resp.results
      count = typeof (resp as any).count === "number" ? (resp as any).count : null
      nextPresent = !!(resp as any).next || !!(resp as any).hasNext || !!(resp as any).has_more
    } else if (Array.isArray(resp)) {
      results = resp as ApiProductAddon[]
      count = results.length
    } else if (resp && typeof resp === "object" && Array.isArray((resp as any).data)) {
      results = (resp as any).data
      if (typeof (resp as any).count === "number") count = (resp as any).count
      nextPresent = !!(resp as any).next || !!(resp as any).hasNext || !!(resp as any).has_more
    }
    const active = results.filter((a) => a.is_active !== false)
    let hasNext: boolean
    if (count != null) {
      hasNext = (page * pageSize) < count
    } else if (nextPresent) {
      hasNext = true
    } else {
      hasNext = active.length === pageSize
    }
    const addons: RichAddon[] = []
    for (let i = 0; i < active.length; i++) {
      const r = mapApiAddonToRichAddon(active[i], page, i)
      if (r) addons.push(r)
    }
    return { addons, count, page, pageSize, hasNext }
  } catch (err) {
    console.warn(`[api:addons-rich] GET /api/products/${productId}/addons/?page=${page}&page_size=${pageSize} failed`, err)
    throw err
  }
  void notify
}

void API_BASE_URL
void fallbackWarn


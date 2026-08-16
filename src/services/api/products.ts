import type { CartLineAddon } from "@/lib/order-wizard"
import { addonFromProduct } from "@/lib/order-wizard"
import type { DemoProduct, ProductCategory } from "@/data/demo-products"
import { DEMO_PRODUCTS } from "@/data/demo-products"
import {
  apiFetch,
  USE_BACKEND_API,
  fallbackWarn,
  isPaginated,
} from "./client"
import type { ApiProductAddon, ApiStaffProduct } from "./types"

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
}

function pickProductName(p: ApiStaffProduct): string {
  if (typeof window !== "undefined" && navigator.language?.startsWith("ar")) {
    return p.name_ar ?? p.name_en ?? p.name ?? `Product ${p.id}`
  }
  return p.name_en ?? p.name ?? p.name_ar ?? `Product ${p.id}`
}

function extractRawCategoryValue(p: ApiStaffProduct): { key: string; label: string } | null {
  const raw: unknown =
    (p as any).category_name ??
    (p as any).categoryName ??
    (typeof (p as any).category === "object"
      ? (p as any).category?.name ?? (p as any).category?.label ?? null
      : null) ??
    (typeof p.category === "string" && p.category ? p.category : null)
  if (raw == null) return null
  const s = String(raw).trim()
  if (!s) return null
  return { key: s, label: s }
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
  const price = Number(api.price) || 0
  const imageSource = api.image_webp || api.image || ""
  const rawCatInfo = extractRawCategoryValue(api)
  const rawCategoryKey =
    rawCatInfo?.key ??
    (typeof api.category === "string" && api.category ? api.category : null)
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
  const productLike: DemoProduct = {
    id: `addon-api-${api.id}`,
    name: api.name,
    category: "pot",
    price: Number(api.price) || 0,
    imagePrompt: api.image || "",
  }
  return addonFromProduct(productLike)
}

export async function fetchProducts(
  params: { search?: string; page?: number; page_size?: number } = {},
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void
): Promise<BackendProductsResult> {
  if (!USE_BACKEND_API) {
    return {
      kind: "demo",
      products: DEMO_PRODUCTS.slice(),
      error: null,
      rawCategories: PRODUCT_CATEGORIES_FROM_DEMO,
    }
  }
  try {
    const query: Record<string, string | number> = {}
    if (params.search) query.search = params.search
    if (params.page) query.page = params.page
    if (params.page_size) query.page_size = params.page_size
    const resp = await apiFetch<unknown>("/products/", {
      method: "GET",
      query,
    })
    let results: ApiStaffProduct[] = []
    if (isPaginated<ApiStaffProduct>(resp)) {
      results = resp.results
    } else if (Array.isArray(resp)) {
      results = resp as ApiStaffProduct[]
    } else if (resp && typeof resp === "object" && Array.isArray((resp as any).data)) {
      results = (resp as any).data
    }
    if (!results.length) {
      return {
        kind: "backend",
        products: [],
        error: null,
        rawCategories: [],
      }
    }
    const rawCategories = buildRawCategoryBuckets(results)
    const mapped = results
      .filter((p) => p.is_active !== false)
      .map(mapApiProductToProductOption)
    return {
      kind: "backend",
      products: mapped,
      error: null,
      rawCategories,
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

const PRODUCT_CATEGORIES_FROM_DEMO: BackendProductsResult["rawCategories"] = [
  { key: "plant", label: "Plants Only", count: DEMO_PRODUCTS.filter(p => p.category === "plant").length },
  { key: "pot", label: "Pots", count: DEMO_PRODUCTS.filter(p => p.category === "pot").length },
  { key: "plant_with_pot", label: "Plants with Pots", count: DEMO_PRODUCTS.filter(p => p.category === "plant_with_pot").length },
]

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

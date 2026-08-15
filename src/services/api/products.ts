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

function pickProductName(p: ApiStaffProduct): string {
  if (typeof window !== "undefined" && navigator.language?.startsWith("ar")) {
    return p.name_ar ?? p.name_en ?? p.name ?? `Product ${p.id}`
  }
  return p.name_en ?? p.name ?? p.name_ar ?? `Product ${p.id}`
}

function normalizeCategory(cat: string | null | undefined): ProductCategory {
  if (!cat) return "plant"
  const low = cat.toLowerCase()
  if (/pot/.test(low)) return "pot"
  if (/bundle|combo|pack|set|with_pot|plantpot|plant_with_pot/.test(low)) return "plant_with_pot"
  if (/accessor|addon|add-on|food|wrap|greeting|stone|deco/.test(low)) return "pot"
  return "plant"
}

export function mapApiProductToProductOption(api: ApiStaffProduct): DemoProduct {
  const name = pickProductName(api)
  const price = Number(api.price) || 0
  const imageSource = api.image_webp || api.image || ""
  const category = normalizeCategory(api.category)
  return {
    id: `p-api-${api.id}`,
    name,
    category,
    price,
    imagePrompt: imageSource,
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
): Promise<DemoProduct[]> {
  if (!USE_BACKEND_API) return DEMO_PRODUCTS.slice()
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
      return DEMO_PRODUCTS.slice()
    }
    const mapped = results
      .filter((p) => p.is_active !== false)
      .map(mapApiProductToProductOption)
    if (mapped.length === 0) return DEMO_PRODUCTS.slice()
    return mapped
  } catch (err) {
    return fallbackWarn("GET /api/products/", DEMO_PRODUCTS.slice(), err, notify)
  }
}

export async function fetchProductAddons(
  productId: string | number,
  params: { page?: number; page_size?: number } = {},
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void
): Promise<CartLineAddon[]> {
  if (!USE_BACKEND_API) {
    const demoProd = DEMO_PRODUCTS.find((p) => p.id === productId || String(p.id) === String(productId))
    const category: ProductCategory | null = demoProd?.category ?? null
    const fallback = DEMO_PRODUCTS.filter((p) => {
      if (demoProd && p.id === demoProd.id) return false
      if (!category) return p.category === "pot"
      if (category === "plant") return p.category === "pot"
      if (category === "pot") return p.category === "plant"
      return false
    }).slice(0, 20)
    return fallback.map(addonFromProduct)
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
    if (!results.length) {
      const demoProd = DEMO_PRODUCTS.find(
        (p) => p.id === productId || String(p.id) === String(productId) || String(`p-api-${p.id}`) === String(productId)
      )
      const category = demoProd?.category
      const fallback = DEMO_PRODUCTS.filter((p) => {
        if (demoProd && p.id === demoProd.id) return false
        if (!category) return p.category === "pot"
        if (category === "plant") return p.category === "pot"
        if (category === "pot") return p.category === "plant"
        return false
      }).slice(0, 20)
      return fallback.map(addonFromProduct)
    }
    return results
      .filter((a) => a.is_active !== false)
      .map(mapApiAddonToCartLineAddon)
  } catch (err) {
    const demoProd = DEMO_PRODUCTS.find(
      (p) => p.id === productId || String(p.id) === String(productId)
    )
    const category = demoProd?.category
    const fallback = DEMO_PRODUCTS.filter((p) => {
      if (demoProd && p.id === demoProd.id) return false
      if (!category) return p.category === "pot"
      if (category === "plant") return p.category === "pot"
      if (category === "pot") return p.category === "plant"
      return false
    }).slice(0, 20)
    return fallbackWarn(`GET /api/products/${productId}/addons/`, fallback.map(addonFromProduct), err, notify)
  }
}

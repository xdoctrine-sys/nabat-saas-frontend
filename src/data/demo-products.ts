export type ProductCategory = "plant" | "pot" | "plant_with_pot"

export interface DemoProduct {
  id: string
  name: string
  category: ProductCategory
  price: number
  imagePrompt: string
  backendCategory?: string | null
}

export const PRODUCT_CATEGORIES: Array<{
  value: "all" | ProductCategory
  label: string
  description: string
}> = [
  { value: "plant", label: "Plants Only", description: "Plants without pots" },
  { value: "pot", label: "Pots", description: "Pots only" },
  {
    value: "plant_with_pot",
    label: "Plants with Pots",
    description: "Composed plant + pot",
  },
]

const img = (prompt: string): string =>
  `https://coresg-normal.trae.ai/api/ide/v1/text_to_image?prompt=${encodeURIComponent(prompt)}&image_size=square_hd`

function resolveImageUrl(raw: string): string {
  const trimmed = (raw || "").trim()
  if (!trimmed) return ""
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  if (/^data:image\//i.test(trimmed)) return trimmed
  if (/^blob:\/\//i.test(trimmed)) return trimmed
  const env = (typeof import.meta !== "undefined" && (import.meta as any)?.env) || null
  const base = env
    ? String((import.meta as any).env?.VITE_API_BASE_URL || env.VITE_API_BASE_URL || "").replace(/\/$/, "")
    : ""
  if (!base) return ""
  return trimmed.startsWith("/") ? `${base}${trimmed}` : `${base}/${trimmed}`
}

export const imageForProduct = (p: { imagePrompt: string }): string => {
  const src = p?.imagePrompt ?? ""
  const resolved = resolveImageUrl(src)
  if (resolved) return resolved
  return img(src || "clean minimal plant product e-commerce catalog square placeholder")
}
export const DEMO_PRODUCTS: DemoProduct[] = [
  // Plants Only
  {
    id: "p-monstera",
    name: "Monstera",
    category: "plant",
    price: 85,
    imagePrompt:
      "Monstera deliciosa plant clean studio shot white background e-commerce catalog square product photo",
  },
  {
    id: "p-snake",
    name: "Snake Plant",
    category: "plant",
    price: 65,
    imagePrompt:
      "Snake plant sansevieria clean studio shot white background product square photo",
  },
  {
    id: "p-fiddle",
    name: "Fiddle Leaf Fig",
    category: "plant",
    price: 150,
    imagePrompt:
      "Fiddle leaf fig tree clean studio shot white background product square photo",
  },
  {
    id: "p-areca",
    name: "Areca Palm",
    category: "plant",
    price: 110,
    imagePrompt:
      "Areca palm plant clean studio shot white background product square photo",
  },
  {
    id: "p-peace",
    name: "Peace Lily",
    category: "plant",
    price: 75,
    imagePrompt:
      "Peace lily spathiphyllum clean studio shot white background product square photo",
  },
  {
    id: "p-zz",
    name: "ZZ Plant",
    category: "plant",
    price: 70,
    imagePrompt:
      "ZZ zamioculcas plant clean studio shot white background product square photo",
  },
  {
    id: "p-pothos",
    name: "Golden Pothos",
    category: "plant",
    price: 55,
    imagePrompt:
      "Golden pothos epipremnum clean studio shot white background product square photo",
  },
  {
    id: "p-succulent",
    name: "Succulent Mix",
    category: "plant",
    price: 40,
    imagePrompt:
      "Succulent plants mix clean studio shot white background product square photo",
  },

  // Pots
  {
    id: "pot-ceramic-white",
    name: "Ceramic White Pot",
    category: "pot",
    price: 60,
    imagePrompt:
      "White ceramic plant pot clean studio shot white background square product photo",
  },
  {
    id: "pot-ceramic-black",
    name: "Ceramic Black Pot",
    category: "pot",
    price: 65,
    imagePrompt:
      "Black ceramic plant pot clean studio shot white background square product photo",
  },
  {
    id: "pot-terracotta",
    name: "Terracotta Pot",
    category: "pot",
    price: 45,
    imagePrompt:
      "Terracotta clay plant pot clean studio shot white background square product photo",
  },
  {
    id: "pot-grey",
    name: "Modern Grey Pot",
    category: "pot",
    price: 55,
    imagePrompt:
      "Modern grey concrete plant pot clean studio shot white background square product photo",
  },
  {
    id: "pot-tall-white",
    name: "Tall White Pot",
    category: "pot",
    price: 80,
    imagePrompt:
      "Tall white cylindrical plant pot clean studio shot white background square product photo",
  },
  {
    id: "pot-beige",
    name: "Round Beige Pot",
    category: "pot",
    price: 50,
    imagePrompt:
      "Round beige stone plant pot clean studio shot white background square product photo",
  },
  {
    id: "pot-green",
    name: "Sage Green Pot",
    category: "pot",
    price: 55,
    imagePrompt:
      "Sage green ceramic plant pot clean studio shot white background square product photo",
  },
  {
    id: "pot-copper",
    name: "Copper Metallic Pot",
    category: "pot",
    price: 90,
    imagePrompt:
      "Copper metallic plant pot clean studio shot white background square product photo",
  },

  // Generic add-ons (Django will handle compatibility later)
  {
    id: "acc-plant-food",
    name: "Plant Food",
    category: "pot",
    price: 25,
    imagePrompt:
      "Organic plant food fertilizer bottle clean studio shot white background square product photo",
  },
  {
    id: "acc-gift-wrap",
    name: "Gift Wrapping",
    category: "pot",
    price: 15,
    imagePrompt:
      "Luxury gift wrapping service with ribbon and tag clean studio shot square product photo",
  },
  {
    id: "acc-greeting-card",
    name: "Greeting Card",
    category: "pot",
    price: 12,
    imagePrompt:
      "Elegant greeting card with envelope clean studio shot white background square product photo",
  },
  {
    id: "acc-deco-stones",
    name: "Decorative Stones",
    category: "pot",
    price: 18,
    imagePrompt:
      "Decorative colored pebbles stones for plant pot top dressing clean studio shot square product photo",
  },

  // Plants with Pots
  {
    id: "c-monstera-white",
    name: "Monstera + White Pot",
    category: "plant_with_pot",
    price: 140,
    imagePrompt:
      "Monstera in white ceramic pot composition clean studio shot square product photo",
  },
  {
    id: "c-snake-grey",
    name: "Snake Plant + Grey Pot",
    category: "plant_with_pot",
    price: 120,
    imagePrompt:
      "Snake plant in grey modern pot composition clean studio shot square product photo",
  },
  {
    id: "c-peace-ceramic",
    name: "Peace Lily + Ceramic Pot",
    category: "plant_with_pot",
    price: 135,
    imagePrompt:
      "Peace lily in ceramic pot composition clean studio shot square product photo",
  },
  {
    id: "c-areca-terracotta",
    name: "Areca Palm + Terracotta",
    category: "plant_with_pot",
    price: 155,
    imagePrompt:
      "Areca palm in terracotta pot composition clean studio shot square product photo",
  },
  {
    id: "c-zz-black",
    name: "ZZ Plant + Black Pot",
    category: "plant_with_pot",
    price: 130,
    imagePrompt:
      "ZZ plant in black ceramic pot composition clean studio shot square product photo",
  },
  {
    id: "c-succulent-beige",
    name: "Succulent + Beige Pot",
    category: "plant_with_pot",
    price: 85,
    imagePrompt:
      "Succulent in beige pot composition clean studio shot square product photo",
  },
  {
    id: "c-fiddle-tall",
    name: "Fiddle Leaf + Tall White",
    category: "plant_with_pot",
    price: 225,
    imagePrompt:
      "Fiddle leaf fig tree in tall white pot composition clean studio shot square product photo",
  },
  {
    id: "c-pothos-green",
    name: "Golden Pothos + Sage Green",
    category: "plant_with_pot",
    price: 105,
    imagePrompt:
      "Golden pothos in sage green pot composition clean studio shot square product photo",
  },
]

export const formatQAR = (n: number): string => {
  const rounded = Math.round(n * 100) / 100
  return `QAR ${rounded.toFixed(2)}`
}

export const imageForProduct = (p: { imagePrompt: string }): string =>
  img(p.imagePrompt)

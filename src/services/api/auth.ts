import type { DemoUser } from "@/lib/demo-auth"
import { DEMO_CREDENTIALS } from "@/lib/demo-auth"
import { apiFetch, USE_BACKEND_API, fallbackWarn } from "./client"
import type { ApiCurrentUser, ApiCurrentUserRaw, ApiUserRole } from "./types"

const DEFAULT_DEMO_USER: DemoUser = {
  name: "Staff User",
  email: DEMO_CREDENTIALS.email,
}

export type ApiAuthResult = {
  kind: "none" | "backend" | "demo"
  user: DemoUser | null
  raw: ApiCurrentUser | null
}

function resolveRole(raw: ApiCurrentUserRaw): ApiUserRole {
  const g = raw.groups
  const p = raw.permissions
  const groupStr: string = typeof g === "string" ? g.toLowerCase() : ""
  const _permStr: string = typeof p === "string" ? p.toLowerCase() : ""
  void _permStr
  if (raw.is_superuser) return "admin"
  if (/(admin|superuser)/.test(groupStr)) return "admin"
  if (/(manager)/.test(groupStr)) return "manager"
  if (/(driver)/.test(groupStr)) return "driver"
  if (/(warehouse)/.test(groupStr)) return "warehouse"
  if (/(sales)/.test(groupStr)) return "sales"
  if (raw.is_staff) return "all_staff"
  return "all_staff"
}

function normalizeUser(raw: ApiCurrentUserRaw | ApiCurrentUserRaw[] | null | undefined): ApiCurrentUser | null {
  if (!raw) return null
  const arr: ApiCurrentUserRaw[] = Array.isArray(raw)
    ? raw
    : Array.isArray((raw as any).results)
      ? (raw as any).results as ApiCurrentUserRaw[]
      : [raw]
  const first = arr.find((u) => !!u && (u.username || u.email)) ?? arr[0]
  if (!first) return null
  const firstName = first.first_name ?? null
  const lastName = first.last_name ?? null
  const parts: string[] = []
  if (firstName) parts.push(firstName)
  if (lastName) parts.push(lastName)
  const fullName = parts.length > 0
    ? parts.join(" ").trim()
    : (first.username ?? "Staff User")
  return {
    id: typeof first.id === "number" ? first.id : null,
    username: first.username ?? "",
    email: first.email ?? "",
    firstName,
    lastName,
    fullName,
    isStaff: !!first.is_staff,
    isSuperuser: !!first.is_superuser,
    role: resolveRole(first),
  }
}

export async function fetchMe(
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void
): Promise<ApiAuthResult> {
  if (!USE_BACKEND_API) {
    return { kind: "demo", user: DEFAULT_DEMO_USER, raw: null }
  }
  try {
    const raw = await apiFetch<ApiCurrentUserRaw | ApiCurrentUserRaw[]>("/auth/me/", {
      method: "GET",
      query: { page: 1 },
    })
    const normalized = normalizeUser(raw)
    if (!normalized || !normalized.username) {
      return fallbackWarn("auth/me", { kind: "demo", user: DEFAULT_DEMO_USER, raw: normalized }, new Error("empty user"), notify)
    }
    const demo: DemoUser = {
      name: normalized.fullName || normalized.username || "Staff User",
      email: normalized.email || DEFAULT_DEMO_USER.email,
    }
    return { kind: "backend", user: demo, raw: normalized }
  } catch (err) {
    const status = err instanceof (globalThis as any).ApiError
      ? (err as any).status
      : (err as any)?.status
    if (status === 401 || status === 403) {
      return { kind: "none", user: null, raw: null }
    }
    return fallbackWarn("auth/me", { kind: "demo", user: DEFAULT_DEMO_USER, raw: null }, err, notify)
  }
}

export function mapApiRoleToStaffRole(apiRole: ApiUserRole | undefined): string {
  return apiRole ?? "all_staff"
}

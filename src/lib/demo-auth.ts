export interface DemoUser {
  name: string
  email: string
}

export const DEMO_CREDENTIALS = {
  email: "staff@nabat.demo",
  password: "demo123",
} as const

export const STORAGE_KEY = "nabat_demo_auth"

export function getDemoCredentials() {
  return DEMO_CREDENTIALS
}

export type NotificationCategory =
  | "new_order"
  | "order_updated"
  | "order_cancelled"
  | "payment"
  | "delivery"
  | "system_alert"

export type NotificationSound = "default" | "soft" | "none"

export interface NotificationSettings {
  enabled: boolean
  enableNativeNotifications: boolean
  enablePushNotifications: boolean
  enableSound: boolean

  categories: Record<NotificationCategory, boolean>

  sound: NotificationSound
}

export interface FcmPublicWebConfig {
  apiKey: string
  authDomain: string
  projectId: string
  storageBucket: string
  messagingSenderId: string
  appId: string
  vapidPublicKey: string
}

export interface ServerSecretStatus {
  configured: boolean
  label: string
  hint: string
}

export interface ServerSecretStatuses {
  firebaseAdmin: ServerSecretStatus
  fcmServer: ServerSecretStatus
  privateKeys: ServerSecretStatus
  serviceAccountJson: ServerSecretStatus
}

const SETTINGS_KEY = "nabat.settings.notifications.v1"
const FCM_PUBLIC_KEY = "nabat.settings.fcm-public.v1"

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  enabled: true,
  enableNativeNotifications: true,
  enablePushNotifications: false,
  enableSound: true,
  categories: {
    new_order: true,
    order_updated: true,
    order_cancelled: true,
    payment: true,
    delivery: true,
    system_alert: true,
  },
  sound: "default",
}

export const DEFAULT_FCM_PUBLIC_CONFIG: FcmPublicWebConfig = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: "",
  vapidPublicKey: "",
}

export const DEFAULT_SERVER_SECRET_STATUSES: ServerSecretStatuses = {
  firebaseAdmin: {
    configured: false,
    label: "Firebase Admin credentials",
    hint: "Configured only via backend environment variables.",
  },
  fcmServer: {
    configured: false,
    label: "FCM server credentials",
    hint: "Used server-side only to send push notifications.",
  },
  privateKeys: {
    configured: false,
    label: "Private keys",
    hint: "Signing and service-to-service keys.",
  },
  serviceAccountJson: {
    configured: false,
    label: "Service Account JSON",
    hint: "Never exposed to the browser.",
  },
}

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== "object") return fallback
    return { ...fallback, ...(parsed as Partial<T>) } as T
  } catch {
    return fallback
  }
}

export function getNotificationSettings(): NotificationSettings {
  if (typeof window === "undefined") return structuredCloneSafe(DEFAULT_NOTIFICATION_SETTINGS)
  const raw = window.localStorage.getItem(SETTINGS_KEY)
  return safeParse<NotificationSettings>(raw, structuredCloneSafe(DEFAULT_NOTIFICATION_SETTINGS))
}

export function updateNotificationSettings(
  patch: Partial<NotificationSettings>
): NotificationSettings {
  const next: NotificationSettings = {
    ...getNotificationSettings(),
    ...patch,
    categories: {
      ...getNotificationSettings().categories,
      ...(patch.categories ?? {}),
    },
  }
  if (typeof window !== "undefined") {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(next))
  }
  return next
}

export function resetNotificationSettings(): NotificationSettings {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(SETTINGS_KEY)
  }
  return structuredCloneSafe(DEFAULT_NOTIFICATION_SETTINGS)
}

export function getFcmPublicConfig(): FcmPublicWebConfig {
  if (typeof window === "undefined") return { ...DEFAULT_FCM_PUBLIC_CONFIG }
  const raw = window.localStorage.getItem(FCM_PUBLIC_KEY)
  return safeParse<FcmPublicWebConfig>(raw, { ...DEFAULT_FCM_PUBLIC_CONFIG })
}

export function updateFcmPublicConfig(
  patch: Partial<FcmPublicWebConfig>
): FcmPublicWebConfig {
  const next: FcmPublicWebConfig = { ...getFcmPublicConfig(), ...patch }
  if (typeof window !== "undefined") {
    window.localStorage.setItem(FCM_PUBLIC_KEY, JSON.stringify(next))
  }
  return next
}

export function resetFcmPublicConfig(): FcmPublicWebConfig {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(FCM_PUBLIC_KEY)
  }
  return { ...DEFAULT_FCM_PUBLIC_CONFIG }
}

export function structuredCloneSafe<T>(obj: T): T {
  if (typeof structuredClone === "function") return structuredClone(obj)
  return JSON.parse(JSON.stringify(obj)) as T
}

export type BrowserNotificationPermission =
  | "Default"
  | "Granted"
  | "Denied"
  | "Unsupported"

export function readBrowserNotificationPermission(): BrowserNotificationPermission {
  if (typeof window === "undefined") return "Unsupported"
  if (!("Notification" in window)) return "Unsupported"
  switch (Notification.permission) {
    case "granted":
      return "Granted"
    case "denied":
      return "Denied"
    default:
      return "Default"
  }
}

export async function requestNotificationPermission(): Promise<BrowserNotificationPermission> {
  if (typeof window === "undefined" || !("Notification" in window)) return "Unsupported"
  try {
    const res = await Notification.requestPermission()
    return res === "granted"
      ? "Granted"
      : res === "denied"
        ? "Denied"
        : "Default"
  } catch {
    return readBrowserNotificationPermission()
  }
}

const DEMO_SOUNDS: Record<Exclude<NotificationSound, "none">, { freq: number; duration: number }> = {
  default: { freq: 880, duration: 0.14 },
  soft: { freq: 600, duration: 0.24 },
}

export async function playDemoNotificationSound(
  sound: NotificationSound
): Promise<void> {
  if (sound === "none") return
  if (typeof window === "undefined" || typeof AudioContext !== "function") return
  try {
    const ctx = new AudioContext()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    const cfg = DEMO_SOUNDS[sound]
    osc.type = "sine"
    osc.frequency.value = cfg.freq
    gain.gain.setValueAtTime(0.0001, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.15, ctx.currentTime + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + cfg.duration)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + cfg.duration + 0.02)
  } catch {
    /* no-op */
  }
}

export interface DemoNotificationPreview {
  title: string
  body: string
  tag?: string
  data?: Record<string, unknown>
}

export const DEFAULT_NOTIFICATION_PREVIEW: DemoNotificationPreview = {
  title: "Nabat · New Order",
  body: "Order NB-1057 received\nQAR 325.00",
  tag: "new-order-demo",
  data: { orderNumber: "NB-1057", total: 32500 },
}

export function sendDemoBrowserNotification(
  preview: DemoNotificationPreview,
  opts?: { sound?: NotificationSound; playSound?: boolean }
): { ok: boolean; reason?: "permission" | "unsupported" } {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return { ok: false, reason: "unsupported" }
  }
  if (Notification.permission !== "granted") {
    return { ok: false, reason: "permission" }
  }
  try {
    const n = new Notification(preview.title, {
      body: preview.body,
      tag: preview.tag,
      data: preview.data,
    })
    n.onclick = () => {
      try {
        window.focus()
      } catch {
        /* no-op */
      }
    }
    if (opts?.playSound !== false) {
      void playDemoNotificationSound(opts?.sound ?? "default")
    }
    return { ok: true }
  } catch {
    return { ok: false, reason: "unsupported" }
  }
}

export const PUBLIC_FCM_ENV_KEYS: Array<{ field: keyof FcmPublicWebConfig; env: string; description: string }> = [
  { field: "apiKey", env: "VITE_FIREBASE_API_KEY", description: "Public web API key" },
  { field: "authDomain", env: "VITE_FIREBASE_AUTH_DOMAIN", description: "Auth domain" },
  { field: "projectId", env: "VITE_FIREBASE_PROJECT_ID", description: "Project ID" },
  {
    field: "storageBucket",
    env: "VITE_FIREBASE_STORAGE_BUCKET",
    description: "Storage bucket",
  },
  {
    field: "messagingSenderId",
    env: "VITE_FIREBASE_MESSAGING_SENDER_ID",
    description: "Sender ID",
  },
  { field: "appId", env: "VITE_FIREBASE_APP_ID", description: "App ID" },
  {
    field: "vapidPublicKey",
    env: "VITE_FIREBASE_VAPID_PUBLIC_KEY",
    description: "VAPID public key",
  },
]

export const BACKEND_SECRET_ENV_KEYS = [
  "FIREBASE_ADMIN_TYPE",
  "FIREBASE_ADMIN_PROJECT_ID",
  "FIREBASE_ADMIN_PRIVATE_KEY",
  "FIREBASE_ADMIN_CLIENT_EMAIL",
  "FCM_SERVER_KEY",
  "FCM_V1_SERVICE_ACCOUNT",
  "SIGNING_PRIVATE_KEY",
  "SERVICE_ACCOUNT_JSON",
]

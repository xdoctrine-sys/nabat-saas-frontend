/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />
/// <reference types="vite-plugin-pwa/info" />
/// <reference types="vite-plugin-pwa/client" />

declare const __NABAT_APP_VERSION__: string

interface ImportMetaEnv {
  readonly VITE_USE_BACKEND_API: "true" | "false" | "" | undefined
  readonly VITE_API_BASE_URL: string | undefined
  readonly VITE_API_TIMEOUT_MS: string | undefined
  readonly VITE_PWA_APP_NAME?: string
  readonly VITE_PWA_SHORT_NAME?: string
  readonly VITE_PWA_DESCRIPTION?: string
  readonly VITE_PWA_THEME_COLOR?: string
  readonly VITE_PWA_BG_COLOR?: string
  readonly VITE_PWA_START_URL?: string
  readonly VITE_PWA_DISPLAY?: string
  readonly VITE_PWA_VERSION?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare module "virtual:pwa-register" {
  import type { RegisterSWOptions } from "vite-plugin-pwa/client"
  export function registerSW(
    options?: RegisterSWOptions
  ): (reloadPage?: boolean) => Promise<ServiceWorkerRegistration | undefined>
}

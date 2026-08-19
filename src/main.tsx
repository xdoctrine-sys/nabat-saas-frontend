import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { TooltipProvider } from '@radix-ui/react-tooltip'
import './index.css'
import App from './App.tsx'
import { PwaProvider } from "@/providers/PwaProvider"
import { registerSW } from "virtual:pwa-register"
import {
  USE_BACKEND_API,
  USE_DEMO_AUTH,
  API_BASE_URL,
  BUILD_COMMIT,
  BUILD_TIMESTAMP,
  DISABLE_SW,
  WA_TEST_USE_SIMPLE_POST,
} from "@/services/api/client"
import { ToasterProvider } from "@/components/ui/toast"

// -------- EXIGENCE #1 : LOG BOOT SAFE (NEVER secrets) --------
// Format objet simple, lisible dans DevTools Console →
// copier coller dans issue Railway pour confirmer variables frontend.
;(function bootLog() {
  const payload = {
    apiBaseUrl: API_BASE_URL || "(unset)",
    useBackendApi: Boolean(USE_BACKEND_API),
    demoAuth: Boolean(USE_DEMO_AUTH),
    commit: BUILD_COMMIT,
    timestamp: BUILD_TIMESTAMP,
    waTestSimplePost: Boolean(WA_TEST_USE_SIMPLE_POST),
    disableServiceWorker: Boolean(DISABLE_SW),
    viteAppVersion: (import.meta as any).env?.VITE_APP_VERSION || "dev",
  }
  if (typeof console !== "undefined") {
    try {
      console.info("Nabat SaaS build", payload)
    } catch {
      void 0
    }
  }
})()

// -------- EXIGENCE #9 : PWA SW cleanup pendant debug --------
// Si VITE_DISABLE_SW=true → unregister tous les service workers
// + informer l'utilisateur DevTools console.
if (DISABLE_SW && typeof window !== "undefined" && "serviceWorker" in navigator) {
  ;(async () => {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations()
      for (const reg of registrations) {
        try {
          await reg.unregister()
          if (typeof console !== "undefined") {
            try {
              console.info("[sw] unregistered service worker (VITE_DISABLE_SW=true)", {
                scope: reg.scope,
              })
            } catch {
              void 0
            }
          }
        } catch {
          void 0
        }
      }
      // EXIGENCE #9 — clear site data caches associés au service worker
      if ("caches" in window) {
        try {
          const keys = await window.caches.keys()
          for (const k of keys) {
            try {
              await window.caches.delete(k)
            } catch {
              void 0
            }
          }
        } catch {
          void 0
        }
      }
      if (typeof console !== "undefined") {
        try {
          console.info(
            "[sw] VITE_DISABLE_SW=true → service workers unregistered + caches cleared. Hard reload recommended (Ctrl+Shift+R)."
          )
        } catch {
          void 0
        }
      }
    } catch (swErr) {
      if (typeof console !== "undefined") {
        try {
          console.warn("[sw] VITE_DISABLE_SW cleanup exception (non-fatal)", swErr)
        } catch {
          void 0
        }
      }
    }
  })()
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TooltipProvider delayDuration={0}>
      <ToasterProvider>
        {/*
          EXIGENCE #9 — Si DISABLE_SW : on ne passe PAS registerSW, on
          laisse PwaProvider se contenter de no-op (pas de registration).
          Sinon on garde registerSW legacy.
        */}
        <PwaProvider register={DISABLE_SW ? (() => () => Promise.resolve(false)) : registerSW}>
          <App />
        </PwaProvider>
      </ToasterProvider>
    </TooltipProvider>
  </StrictMode>,
)

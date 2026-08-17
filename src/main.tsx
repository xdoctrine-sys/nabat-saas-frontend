import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { TooltipProvider } from '@radix-ui/react-tooltip'
import './index.css'
import App from './App.tsx'
import { PwaProvider } from "@/providers/PwaProvider"
import { registerSW } from "virtual:pwa-register"
import { USE_BACKEND_API, API_BASE_URL } from "@/services/api/client"
import { ToasterProvider } from "@/components/ui/toast"

console.info(
  "Nabat SaaS build",
  (import.meta as any).env?.VITE_APP_VERSION || "dev",
  "| API:",
  API_BASE_URL || "(unset)",
  "| BACKEND:",
  USE_BACKEND_API ? "ON" : "OFF (demo)"
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TooltipProvider delayDuration={0}>
      <ToasterProvider>
        <PwaProvider register={registerSW}>
          <App />
        </PwaProvider>
      </ToasterProvider>
    </TooltipProvider>
  </StrictMode>,
)

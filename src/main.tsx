import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { TooltipProvider } from '@radix-ui/react-tooltip'
import './index.css'
import App from './App.tsx'
import { PwaProvider } from "@/providers/PwaProvider"
import { registerSW } from "virtual:pwa-register"

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TooltipProvider delayDuration={0}>
      <PwaProvider register={registerSW}>
        <App />
      </PwaProvider>
    </TooltipProvider>
  </StrictMode>,
)

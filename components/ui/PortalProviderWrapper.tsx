'use client'

import { Portal } from '@portalsdk/core'
import { PortalProvider } from '@portalsdk/react'

// Constructed once at module scope — safe per Portal docs.
// Construction is synchronous and passive: no network until a component
// mounts a channel. NEXT_PUBLIC_PORTAL_KEY is the publishable key (pk_),
// safe to ship in the browser bundle.
const portalClient = new Portal({
  apiKey: process.env.NEXT_PUBLIC_PORTAL_KEY!,
})

export function PortalProviderWrapper({ children }: { children: React.ReactNode }) {
  // Anonymous mode — no token needed. Every player gets a stable anonymous
  // identity across page refreshes. Channels are open (anonymous: true by default).
  return <PortalProvider client={portalClient}>{children}</PortalProvider>
}

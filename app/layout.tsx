import type { Metadata } from 'next'
import './globals.css'
import { PortalProviderWrapper } from '@/components/ui/PortalProviderWrapper'

export const metadata: Metadata = {
  title: 'BrainBattle — AI Realtime Game Show',
  description: 'Players join a room, answer AI-generated challenges simultaneously, and see the live leaderboard. Powered by Portal.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="pixel-bg min-h-screen font-mono text-bb-text scanlines">
        <PortalProviderWrapper>
          {children}
        </PortalProviderWrapper>
      </body>
    </html>
  )
}

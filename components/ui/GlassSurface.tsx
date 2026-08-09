'use client'

import { ReactNode, CSSProperties } from 'react'
import { cn } from '@/lib/utils'

interface GlassSurfaceProps {
  children: ReactNode
  className?: string
  style?: CSSProperties
  glow?: 'accent' | 'green' | 'blue' | 'none'
}

export function GlassSurface({ children, className, style, glow = 'none' }: GlassSurfaceProps) {
  const glowClass = {
    accent: 'shadow-glow',
    green:  'shadow-glow-green',
    blue:   'shadow-glow-blue',
    none:   '',
  }[glow]

  return (
    <div
      className={cn('glass-surface rounded-lg', glowClass, className)}
      style={style}
    >
      {children}
    </div>
  )
}

'use client'

import { cn } from '@/lib/utils'

export function Logo({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <img
      src="/logo.png"
      alt="AgentsLIN"
      width={size}
      height={size}
      className={cn('rounded-xl object-cover', className)}
      style={{ width: size, height: size }}
    />
  )
}

export function Wordmark({ className, size = 26 }: { className?: string; size?: number }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <Logo size={size} />
      <span className="font-bold tracking-tight text-[15px]" style={{ fontFamily: 'var(--font-inter), -apple-system, sans-serif', letterSpacing: '-0.03em' }}>
        Agents<span className="text-primary">LIN</span>
      </span>
    </span>
  )
}

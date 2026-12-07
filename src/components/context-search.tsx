'use client'

import { useEffect, useState, useRef } from 'react'
import { useWorkspaceId, useApp } from '@/lib/store'
import { api } from '@/lib/api-client'
import { Input } from '@/components/ui/input'
import { Search, Package, FileText, HelpCircle, ShieldCheck, X, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

interface SearchResult {
  id: string
  type: 'product' | 'policy' | 'faq' | 'rule'
  title: string
  subtitle?: string
  excerpt?: string
  meta?: string
}

const TYPE_CONFIG = {
  product: { icon: Package, label: 'Product', color: 'text-warning', bg: 'bg-warning/15', target: 'context' },
  policy: { icon: FileText, label: 'Policy', color: 'text-success', bg: 'bg-success/15', target: 'context' },
  faq: { icon: HelpCircle, label: 'FAQ', color: 'text-violet-accent', bg: 'bg-violet-accent/15', target: 'context' },
  rule: { icon: ShieldCheck, label: 'Rule', color: 'text-primary', bg: 'bg-primary/10', target: 'context' },
}

export function ContextSearch() {
  const wsId = useWorkspaceId()
  const { setView } = useApp()
  const [q, setQ] = useState('')
  const [results, setResults] = useState<{ products: SearchResult[]; policies: SearchResult[]; faqs: SearchResult[]; rules: SearchResult[] } | null>(null)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (q.trim().length < 2) { setResults(null); setTotal(0); setOpen(false); return }
    setLoading(true)
    const t = setTimeout(async () => {
      try {
        const d = await api.context.search(wsId!, q.trim())
        setResults(d.results)
        setTotal(d.total)
        setOpen(true)
      } catch { /* ignore */ } finally { setLoading(false) }
    }, 250)
    return () => clearTimeout(t)
  }, [q, wsId])

  const allResults: SearchResult[] = results ? [
    ...results.products, ...results.policies, ...results.faqs, ...results.rules,
  ] : []

  const clear = () => { setQ(''); setResults(null); setTotal(0); setOpen(false) }

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onFocus={() => results && setOpen(true)}
          placeholder="Search context…"
          className="h-8 pl-8 pr-7 text-sm w-48 lg:w-64"
        />
        {q && (
          <button onClick={clear} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Clear">
            <X className="size-3.5" />
          </button>
        )}
        {loading && <Loader2 className="absolute right-7 top-1/2 -translate-y-1/2 size-3.5 animate-spin text-muted-foreground" />}
      </div>

      {open && results && total > 0 && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute top-full mt-1 right-0 w-80 max-w-[calc(100vw-2rem)] bg-popover border rounded-xl shadow-lg z-50 max-h-96 overflow-y-auto scroll-thin">
            <div className="px-3 py-2 border-b flex items-center justify-between">
              <span className="text-xs font-medium">{total} result{total > 1 ? 's' : ''}</span>
              <span className="text-[10px] text-muted-foreground">across products, policies, FAQs, rules</span>
            </div>
            <div className="divide-y">
              {(['product', 'policy', 'faq', 'rule'] as const).map((type) => {
                const items = results[`${type}s` as keyof typeof results] as SearchResult[]
                if (!items || items.length === 0) return null
                const cfg = TYPE_CONFIG[type]
                const Icon = cfg.icon
                return (
                  <div key={type}>
                    {items.map((r, i) => (
                      <button
                        key={r.id}
                        onClick={() => { setView('context'); setOpen(false); clear() }}
                        className="w-full flex items-start gap-2.5 p-2.5 hover:bg-muted/40 transition text-left"
                      >
                        <div className={cn('size-6 rounded-md flex items-center justify-center shrink-0 mt-0.5', cfg.bg)}>
                          <Icon className={cn('size-3', cfg.color)} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-medium truncate">{r.title}</div>
                          {r.excerpt && <div className="text-[10px] text-muted-foreground line-clamp-1">{r.excerpt}</div>}
                        </div>
                        {r.meta && <span className="text-[10px] text-muted-foreground shrink-0">{r.meta}</span>}
                      </button>
                    ))}
                  </div>
                )
              })}
            </div>
          </div>
        </>
      )}
      {open && total === 0 && !loading && q.length >= 2 && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute top-full mt-1 right-0 w-80 max-w-[calc(100vw-2rem)] bg-popover border rounded-xl shadow-lg z-50 p-6 text-center">
            <Search className="size-6 mx-auto text-muted-foreground/40 mb-2" />
            <div className="text-sm font-medium">No results for &ldquo;{q}&rdquo;</div>
            <div className="text-xs text-muted-foreground mt-0.5">Try a different keyword.</div>
          </div>
        </>
      )}
    </div>
  )
}

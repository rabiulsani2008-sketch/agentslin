'use client'

import { useState } from 'react'
import { useWorkspaceId } from '@/lib/store'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Send, Loader2, Bot, Sparkles, ChevronDown, ChevronRight, Database, Link2 } from 'lucide-react'
import { cn } from '@/lib/utils'

const SUGGESTED_QUESTIONS = [
  'What are your business hours?',
  'What is your return policy?',
  'Do you ship internationally?',
  'Can I get a refund?',
]

export function AgentQuickTest({ agentId, agentName }: { agentId: string | null; agentName?: string }) {
  const wsId = useWorkspaceId()
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState<{ reply: string; decision: string; sources: any[]; context: any } | null>(null)
  const [showContext, setShowContext] = useState(false)

  const send = async (msg?: string) => {
    const text = (msg || input).trim()
    if (!text || sending || !wsId) return
    setSending(true)
    setInput('')
    setResult(null)
    try {
      const res = await fetch(`/api/conversations?workspaceId=${wsId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId: '__new__', message: text, stream: false }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || `HTTP ${res.status}`)
      }
      const data = await res.json()
      setResult({
        reply: data.reply,
        decision: data.decision,
        sources: data.sourcesUsed || [],
        context: data.context,
      })
    } catch (e: any) {
      setResult({ reply: `Error: ${e.message}`, decision: 'error', sources: [], context: null })
    } finally {
      setSending(false)
    }
  }

  if (!agentId) {
    return (
      <Card><CardContent className="p-4 text-sm text-muted-foreground text-center">
        Generate an agent to quick-test it here.
      </CardContent></Card>
    )
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <Sparkles className="size-4 text-primary" /> Quick test
          <Badge variant="secondary" className="text-[10px] ml-1">One question</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Suggested questions */}
        {!result && !sending && (
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED_QUESTIONS.map((q) => (
              <button
                key={q}
                onClick={() => send(q)}
                className="text-xs rounded-full border border-dashed px-2.5 py-1 hover:border-primary hover:text-primary transition text-muted-foreground"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        {/* Result */}
        {result && (
          <div className="rounded-lg border p-3 bg-muted/20 space-y-2">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Bot className="size-3 text-primary" /> Agent response
              {result.decision && result.decision !== 'error' && (
                <Badge variant="outline" className="ml-auto text-[9px] capitalize">{result.decision}</Badge>
              )}
            </div>
            <div className="text-sm leading-relaxed whitespace-pre-wrap">{result.reply}</div>
            {result.decision === 'escalate' && (
              <div className="text-[10px] text-warning flex items-center gap-1">
                <Sparkles className="size-2.5" /> This would be escalated to a human.
              </div>
            )}
            {result.sources.length > 0 && (
              <button onClick={() => setShowContext((s) => !s)} className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1">
                {showContext ? <ChevronDown className="size-2.5" /> : <ChevronRight className="size-2.5" />} View context used
              </button>
            )}
            {showContext && result.sources.length > 0 && (
              <div className="text-[10px] text-muted-foreground space-y-1 pt-1 border-t">
                <div className="flex items-center gap-1"><Database className="size-2.5" /> Context: {result.context?.products?.length || 0} products, {result.context?.policies?.length || 0} policies</div>
                <div className="flex items-center gap-1"><Link2 className="size-2.5" /> Sources: {result.sources.map((s: any) => s.name).join(', ')}</div>
              </div>
            )}
          </div>
        )}

        {/* Input */}
        <div className="flex items-end gap-2">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
            placeholder="Ask your agent anything…"
            className="min-h-[40px] max-h-24 resize-none text-sm"
            rows={1}
            disabled={sending}
          />
          <Button onClick={() => send()} disabled={sending || !input.trim()} size="icon" className="h-10 w-10 shrink-0">
            {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

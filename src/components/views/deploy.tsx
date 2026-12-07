'use client'

import { useEffect, useState } from 'react'
import { useWorkspaceId, useApp } from '@/lib/store'
import { api } from '@/lib/api-client'
import type { Deployment, Agent } from '@/lib/types'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { toast } from 'sonner'
import {
  Rocket, Eye, Palette, Link2, Code2, Check, Loader2, Globe,
  Copy, Play, Pause, ArrowRight, Smartphone, Monitor,
  CheckCircle2, XCircle, AlertTriangle, ShieldCheck, MessageCircle,
  Sparkles, FileCode2, ShoppingBag, Atom, Terminal, Send,
} from 'lucide-react'
import { SupportWidget } from '@/components/widget/support-widget'
import { cn } from '@/lib/utils'

type VerifyStep = { id: string; label: string; status: 'pass' | 'fail' | 'warn'; detail: string }
type VerifyResult = { ok: boolean; steps: VerifyStep[]; publicKey?: string }

const DEFAULT_TEST_MESSAGE = 'Hello, this is a connection test. Can you help me?'

export function DeployView() {
  const wsId = useWorkspaceId()
  const { setView } = useApp()
  const [agent, setAgent] = useState<Agent | null>(null)
  const [deployment, setDeployment] = useState<Deployment | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop')
  const [tab, setTab] = useState('customize')
  const [testMessage, setTestMessage] = useState(DEFAULT_TEST_MESSAGE)
  const [verifying, setVerifying] = useState(false)
  const [verifyResult, setVerifyResult] = useState<VerifyResult | null>(null)

  async function load() {
    if (!wsId) return
    setLoading(true)
    try {
      const [a, d] = await Promise.all([api.agent.get(wsId), api.deploy.list(wsId)])
      setAgent(a.agent)
      setDeployment(d.deployments[0] ?? null)
    } catch (e: any) { toast.error(e.message) } finally { setLoading(false) }
  }
  useEffect(() => { load() }, [wsId])

  if (!wsId) return null
  if (loading) return <div className="p-8 flex items-center justify-center text-muted-foreground"><Loader2 className="size-5 animate-spin mr-2" /> Loading…</div>

  if (!agent || agent.status !== 'published') {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-3xl mx-auto">
        <Card><CardContent className="p-10 text-center">
          <div className="size-12 rounded-xl bg-warning/10 text-warning flex items-center justify-center mx-auto mb-3"><Rocket className="size-6" /></div>
          <h3 className="text-lg font-semibold">Publish your agent first</h3>
          <p className="text-sm text-muted-foreground mt-1 mb-4 max-w-md mx-auto">You need a published agent version before you can deploy the widget.</p>
          <Button onClick={() => setView('agent')}>Go to Agent <ArrowRight className="size-4 ml-2" /></Button>
        </CardContent></Card>
      </div>
    )
  }

  const form: Partial<Deployment> = deployment ?? {
    widgetName: 'Support', welcomeMessage: 'Hi! How can I help you today?',
    position: 'bottom-right', accentColor: '#3b82f6', language: 'en', status: 'draft',
  }

  const update = (patch: Partial<Deployment>) => setDeployment({ ...(deployment ?? {}), ...form, ...patch } as Deployment)

  const save = async (publish = false) => {
    setSaving(true)
    try {
      const r = await api.deploy.save(wsId, {
        id: deployment?.id, widgetName: form.widgetName, welcomeMessage: form.welcomeMessage,
        position: form.position, accentColor: form.accentColor, logoUrl: form.logoUrl,
        language: form.language, domain: form.domain, publish,
      })
      setDeployment(r.deployment)
      toast.success(publish ? 'Widget published!' : 'Saved')
      load()
    } catch (e: any) { toast.error(e.message) } finally { setSaving(false) }
  }

  const runVerify = async () => {
    if (!wsId || verifying) return
    if (!deployment?.id) { toast.error('Save and publish a widget first'); return }
    setVerifying(true)
    setVerifyResult(null)
    try {
      const r = await api.deploy.verify(wsId, { deploymentId: deployment.id, message: testMessage.trim() || undefined })
      setVerifyResult(r)
      if (r.ok) toast.success('Connection test passed — your widget is fully operational')
    } catch (e: any) {
      toast.error(e?.message || 'Connection test failed to run')
    } finally { setVerifying(false) }
  }

  const origin = window.location.origin

  const installCode = deployment ? `<!-- AgentsLIN Support Widget -->
<script>
  (function(){
    var s=document.createElement('script');
    s.async=true;
    s.src="${origin}/widget.js?pk=${deployment.publicKey}";
    s.setAttribute('data-pk','${deployment.publicKey}');
    document.head.appendChild(s);
  })();
</script>` : '<!-- Publish your widget to generate your personal install snippet -->'

  const reactSnippet = deployment ? `'use client'

import { useEffect } from 'react'

// Render once in your root layout (app/layout.tsx) or any client page.
export function AgentsLinChat() {
  useEffect(() => {
    const s = document.createElement('script')
    s.src = "${origin}/widget.js?pk=${deployment.publicKey}"
    s.async = true
    document.head.appendChild(s)
    return () => { document.head.removeChild(s) }
  }, [])
  return null
}` : '// Publish your widget to generate your personal component snippet'

  const universalSnippet = deployment ? `<div id="agentslin-widget"></div>
<script>
  window.RoboForcesConfig = {
    publicKey: "${deployment.publicKey}",
    position: "${deployment.position}",
    accent: "${deployment.accentColor}",
  };
  var s = document.createElement("script");
  s.src = "${origin}/widget.js";
  s.async = true;
  document.head.appendChild(s);
</script>` : '<!-- Publish your widget to generate the custom snippet -->'

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight flex items-center gap-2"><Rocket className="size-5 text-primary" /> Deploy</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Customize and publish your support widget. No API keys in the client.</p>
        </div>
        {deployment && <Badge variant={deployment.status === 'published' ? 'default' : 'secondary'} className="capitalize">{deployment.status}</Badge>}
      </div>

      <Tabs value={tab} onValueChange={setTab} className="mt-5">
        <TabsList>
          <TabsTrigger value="customize" className="gap-1.5"><Palette className="size-3.5" /> Customize</TabsTrigger>
          <TabsTrigger value="preview" className="gap-1.5"><Eye className="size-3.5" /> Preview</TabsTrigger>
          <TabsTrigger value="install" className="gap-1.5"><Code2 className="size-3.5" /> Install</TabsTrigger>
        </TabsList>

        {/* Customize */}
        <TabsContent value="customize" className="mt-4">
          <div className="grid lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base">Widget settings</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <Field label="Widget name"><Input value={form.widgetName || ''} onChange={(e) => update({ widgetName: e.target.value })} /></Field>
                <Field label="Welcome message"><Textarea rows={2} value={form.welcomeMessage || ''} onChange={(e) => update({ welcomeMessage: e.target.value })} /></Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Position">
                    <Select value={form.position || 'bottom-right'} onValueChange={(v) => update({ position: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="bottom-right">Bottom right</SelectItem>
                        <SelectItem value="bottom-left">Bottom left</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field label="Language">
                    <Select value={form.language || 'en'} onValueChange={(v) => update({ language: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="en">English</SelectItem>
                        <SelectItem value="bn">Bangla</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                </div>
                <Field label="Accent color">
                  <div className="flex items-center gap-2">
                    <input type="color" value={form.accentColor || '#3b82f6'} onChange={(e) => update({ accentColor: e.target.value })} className="size-10 rounded-lg border cursor-pointer" />
                    <Input value={form.accentColor || ''} onChange={(e) => update({ accentColor: e.target.value })} className="flex-1" />
                  </div>
                </Field>
                <Field label="Logo URL (optional)"><Input value={form.logoUrl || ''} onChange={(e) => update({ logoUrl: e.target.value })} placeholder="https://…" /></Field>
                <Field label="Website domain (optional)"><Input value={form.domain || ''} onChange={(e) => update({ domain: e.target.value })} placeholder="https://yourbusiness.com" /></Field>
                <div className="flex gap-2 pt-2">
                  <Button variant="outline" onClick={() => save(false)} disabled={saving}>{saving ? <Loader2 className="size-4 mr-2 animate-spin" /> : null} Save draft</Button>
                  <Button onClick={() => save(true)} disabled={saving}>{saving ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Rocket className="size-4 mr-2" />} Publish widget</Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base">Live preview</CardTitle></CardHeader>
              <CardContent>
                <PreviewFrame form={form} device={device} deployment={deployment} />
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Preview */}
        <TabsContent value="preview" className="mt-4">
          <Card>
            <CardHeader className="pb-3"><div className="flex items-center justify-between"><CardTitle className="text-base">Widget preview</CardTitle>
              <div className="flex gap-1 rounded-lg border p-0.5" role="group" aria-label="Preview device">
                <button onClick={() => setDevice('desktop')} aria-label="Desktop preview" className={cn('p-1.5 rounded', device === 'desktop' ? 'bg-muted' : '')}><Monitor className="size-4" /></button>
                <button onClick={() => setDevice('mobile')} aria-label="Mobile preview" className={cn('p-1.5 rounded', device === 'mobile' ? 'bg-muted' : '')}><Smartphone className="size-4" /></button>
              </div>
            </div></CardHeader>
            <CardContent>
              <PreviewFrame form={form} device={device} deployment={deployment} large />
            </CardContent>
          </Card>
        </TabsContent>

        {/* Install */}
        <TabsContent value="install" className="mt-4">
          <div className="space-y-4">
            <ConnectionTestCard
              deployment={deployment}
              verifying={verifying}
              verifyResult={verifyResult}
              testMessage={testMessage}
              onTestMessageChange={setTestMessage}
              onRun={runVerify}
            />

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2"><Sparkles className="size-4 text-primary" /> Install on your platform</CardTitle>
                <CardDescription className="text-xs">Three steps, under a minute — pick your platform.</CardDescription>
              </CardHeader>
              <CardContent>
                {!deployment && (
                  <div className="mb-4 rounded-lg border border-dashed p-3 text-xs text-muted-foreground flex items-center gap-2">
                    <Code2 className="size-3.5 shrink-0" />
                    Publish your widget in the Customize tab — your personal snippet (with its public key) appears here.
                  </div>
                )}
                <Tabs defaultValue="html">
                  <TabsList className="flex-wrap h-auto">
                    <TabsTrigger value="html" className="gap-1.5"><FileCode2 className="size-3.5" /> HTML site</TabsTrigger>
                    <TabsTrigger value="wordpress" className="gap-1.5"><Globe className="size-3.5" /> WordPress</TabsTrigger>
                    <TabsTrigger value="shopify" className="gap-1.5"><ShoppingBag className="size-3.5" /> Shopify</TabsTrigger>
                    <TabsTrigger value="react" className="gap-1.5"><Atom className="size-3.5" /> React / Next.js</TabsTrigger>
                  </TabsList>

                  <TabsContent value="html" className="mt-4 space-y-3">
                    <GuideSteps
                      step2={{ title: 'Paste before </head>', hint: 'or just before </body>', icon: 'code', line: '…  </head>' }}
                      accent={form.accentColor}
                    />
                    <CodeBlock code={installCode} />
                    <PlatformNote>
                      Paste it on every page where the widget should appear — inside <code className="text-foreground">&lt;head&gt;</code> or right before <code className="text-foreground">&lt;/body&gt;</code>, both work.
                    </PlatformNote>
                  </TabsContent>

                  <TabsContent value="wordpress" className="mt-4 space-y-3">
                    <GuideSteps
                      step2={{ title: 'Paste in header.php', hint: 'Appearance → Theme File Editor', icon: 'code', line: 'header.php → </head>' }}
                      accent={form.accentColor}
                    />
                    <CodeBlock code={installCode} />
                    <PlatformNote>
                      WordPress: <strong className="text-foreground font-medium">Appearance → Theme File Editor</strong> → paste in <code className="text-foreground">header.php</code> before <code className="text-foreground">&lt;/head&gt;</code> — or use an &quot;Insert Headers and Footers&quot; plugin and paste it there.
                    </PlatformNote>
                  </TabsContent>

                  <TabsContent value="shopify" className="mt-4 space-y-3">
                    <GuideSteps
                      step2={{ title: 'Paste in theme.liquid', hint: 'Themes → Edit code → layout', icon: 'code', line: 'theme.liquid → </head>' }}
                      accent={form.accentColor}
                    />
                    <CodeBlock code={installCode} />
                    <PlatformNote>
                      Shopify: <strong className="text-foreground font-medium">Online Store → Themes → Edit code</strong> → <code className="text-foreground">layout/theme.liquid</code> → paste before <code className="text-foreground">&lt;/head&gt;</code>.
                    </PlatformNote>
                  </TabsContent>

                  <TabsContent value="react" className="mt-4 space-y-3">
                    <GuideSteps
                      step1Line="AgentsLinChat.tsx"
                      step2={{ title: 'Render in your layout', hint: 'must be a client component', icon: 'atom', line: 'useEffect(() => …)' }}
                      accent={form.accentColor}
                    />
                    <CodeBlock code={reactSnippet} />
                    <PlatformNote>
                      React / Next.js: save this as a component and render it once in your root layout (<code className="text-foreground">app/layout.tsx</code>). It must live in a <code className="text-foreground">&apos;use client&apos;</code> file — the script is injected on mount and cleaned up on unmount.
                    </PlatformNote>
                  </TabsContent>
                </Tabs>

                {deployment && (
                  <div className="mt-4 pt-3 border-t text-xs text-muted-foreground flex items-start gap-2">
                    <Check className="size-3.5 text-success mt-0.5 shrink-0" />
                    The widget loads from our CDN. Your public key (<code className="text-foreground">{deployment.publicKey.slice(0, 12)}…</code>) only identifies the widget — it cannot access your workspace data.
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2"><Terminal className="size-4 text-primary" /> Testing on your local site?</CardTitle>
                <CardDescription className="text-xs">The widget works from your dev machine — with one caveat.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted-foreground leading-relaxed">
                  The widget works on <code className="text-foreground">localhost</code> (e.g. <code className="text-foreground">http://localhost:5500</code>). Just make sure the script URL points to this AgentsLIN origin: <code className="text-foreground break-all">{origin}</code>
                </p>
                <div className="rounded-lg border border-warning/30 bg-warning/5 p-3 flex items-start gap-2.5">
                  <AlertTriangle className="size-4 text-warning mt-0.5 shrink-0" />
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Opening an HTML file directly (<code className="text-foreground">file://</code>) does not load external scripts in some browsers — use a local server instead (VS Code Live Server, <code className="text-foreground">python -m http.server</code>, etc.).
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base flex items-center gap-2"><Link2 className="size-4 text-primary" /> Custom integrations</CardTitle>
                <CardDescription className="text-xs">For custom integrations and frameworks — configure the widget inline.</CardDescription>
              </CardHeader>
              <CardContent>
                {deployment ? (
                  <>
                    <CodeBlock code={universalSnippet} />
                    <div className="mt-3 flex items-center gap-2 text-xs">
                      <Globe className="size-3.5 text-muted-foreground" />
                      <span className="text-muted-foreground">CORS-enabled. Works on any static site, WordPress, Shopify, Webflow, custom apps.</span>
                    </div>
                  </>
                ) : <p className="text-sm text-muted-foreground">Publish a widget first.</p>}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      {deployment?.status === 'published' && (
        <div className="mt-6 rounded-xl border border-success/30 bg-success/5 p-4 flex items-center gap-3 flex-wrap">
          <div className="size-10 rounded-lg bg-success/15 text-success flex items-center justify-center"><Check className="size-5" /></div>
          <div className="flex-1 min-w-[200px]">
            <div className="text-sm font-medium text-success">Your widget is live</div>
            <div className="text-xs text-muted-foreground">Real customer conversations will appear in the Conversations center.</div>
          </div>
          <Button variant="ghost" size="sm" onClick={() => { setTab('install'); runVerify() }} disabled={verifying}>
            {verifying ? <Loader2 className="size-3.5 mr-1.5 animate-spin" /> : <ShieldCheck className="size-3.5 mr-1.5" />} Run connection test
          </Button>
          <Button variant="outline" size="sm" onClick={async () => { await api.deploy.pause(wsId, deployment.id); toast.success('Paused'); load() }}><Pause className="size-3.5 mr-1.5" /> Pause</Button>
          <Button size="sm" onClick={() => setView('conversations')}>View conversations <ArrowRight className="size-3.5 ml-1.5" /></Button>
        </div>
      )}
    </div>
  )
}

/* ---------------- Connection test ---------------- */

function ConnectionTestCard({
  deployment, verifying, verifyResult, testMessage, onTestMessageChange, onRun,
}: {
  deployment: Deployment | null
  verifying: boolean
  verifyResult: VerifyResult | null
  testMessage: string
  onTestMessageChange: (v: string) => void
  onRun: () => void
}) {
  const hasFail = !!verifyResult?.steps.some((s) => s.status === 'fail')

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <CardTitle className="text-base flex items-center gap-2"><ShieldCheck className="size-4 text-primary" /> Connection test</CardTitle>
            <CardDescription className="text-xs mt-1">Sends a real message through the exact pipeline your visitors use — widget, agent and AI reply.</CardDescription>
          </div>
          <Button size="sm" variant={verifyResult ? 'outline' : 'default'} onClick={onRun} disabled={verifying || !deployment}>
            {verifying ? <Loader2 className="size-3.5 mr-1.5 animate-spin" /> : <Play className="size-3.5 mr-1.5" />}
            {verifying ? 'Testing…' : 'Run connection test'}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {!deployment ? (
          <p className="text-sm text-muted-foreground">Publish your widget first (Customize tab), then run this test to verify it end-to-end before installing.</p>
        ) : (
          <Field label="Test message (optional)">
            <Input value={testMessage} onChange={(e) => onTestMessageChange(e.target.value)} placeholder={DEFAULT_TEST_MESSAGE} className="text-sm" />
          </Field>
        )}

        {!verifying && !verifyResult && deployment && (
          <div className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground flex items-center gap-2">
            <ShieldCheck className="size-3.5 text-muted-foreground/70 shrink-0" />
            Run the test before you install — it catches the exact &quot;agent unavailable&quot; issue your visitors would see.
          </div>
        )}

        {verifying && (
          <div className="space-y-2" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-3 rounded-lg border p-3">
                <Skeleton className="size-4 rounded-full shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3 w-1/4" />
                  <Skeleton className="h-2.5 w-2/3" />
                </div>
              </div>
            ))}
            <div className="flex items-center gap-2 text-xs text-muted-foreground pt-0.5">
              <Loader2 className="size-3.5 animate-spin" />
              Sending your test message through the live pipeline…
            </div>
          </div>
        )}

        {!verifying && verifyResult && (
          <div className="space-y-2" aria-live="polite">
            {verifyResult.steps.map((s) => {
              const latency = s.id === 'ai' ? s.detail.match(/([\d.]+)s\b/) : null
              return (
                <div key={s.id} className="flex items-start gap-3 rounded-lg border p-3">
                  <span className="mt-0.5 shrink-0"><StepStatusIcon status={s.status} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium leading-tight">{s.label}</div>
                    <div className="text-xs text-muted-foreground mt-1 break-words">{s.detail}</div>
                  </div>
                  {latency && <Badge variant="secondary" className="shrink-0 font-mono text-[10px]">{latency[1]}s</Badge>}
                </div>
              )
            })}

            {verifyResult.ok && (
              <div className="rounded-lg border border-success/30 bg-success/5 p-3.5 flex items-start gap-2.5">
                <CheckCircle2 className="size-4 text-success mt-0.5 shrink-0" />
                <div>
                  <div className="text-sm font-medium text-success">Your widget is fully operational — safe to install on your website.</div>
                  <div className="text-xs text-muted-foreground mt-0.5">Every step passed. Visitors will get real AI answers instantly.</div>
                </div>
              </div>
            )}

            {!verifyResult.ok && hasFail && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3.5">
                <div className="flex items-start gap-2.5">
                  <XCircle className="size-4 text-destructive mt-0.5 shrink-0" />
                  <div>
                    <div className="text-sm font-medium text-destructive">This is exactly what your visitors would experience right now</div>
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                      Likely fixes: re-publish your agent (Agent tab), then re-publish the widget in the Customize tab and run the test again. If only the AI step failed, wait a moment and re-run — each test re-checks the live pipeline.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {!verifyResult.ok && !hasFail && (
              <div className="rounded-lg border border-warning/30 bg-warning/5 p-3.5 flex items-start gap-2.5">
                <AlertTriangle className="size-4 text-warning mt-0.5 shrink-0" />
                <div>
                  <div className="text-sm font-medium text-warning">Passed with warnings</div>
                  <p className="text-xs text-muted-foreground mt-0.5">The widget works, but a step needs attention — check the details above.</p>
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function StepStatusIcon({ status }: { status: 'pass' | 'fail' | 'warn' }) {
  if (status === 'pass') return <CheckCircle2 className="size-4 text-success" />
  if (status === 'fail') return <XCircle className="size-4 text-destructive" />
  return <AlertTriangle className="size-4 text-warning" />
}

/* ---------------- Visual install guide ---------------- */

function GuideSteps({
  step1Line = 'agentslin snippet',
  step2,
  accent,
}: {
  step1Line?: string
  step2: { title: string; hint: string; icon: 'code' | 'atom'; line: string }
  accent?: string
}) {
  const Step2Icon = step2.icon === 'atom' ? Atom : Code2
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
      <GuideStep n={1} title="Copy the snippet">
        <div className="relative w-full max-w-[190px] rounded-md border bg-muted/40 px-2 py-2">
          <div className="font-mono text-[10px] text-muted-foreground truncate pr-4">&lt;script …&gt;</div>
          <div className="absolute -top-1.5 -right-1.5 size-6 rounded-md bg-primary text-primary-foreground flex items-center justify-center shadow-sm"><Copy className="size-3" /></div>
        </div>
        <div className="font-mono text-[10px] text-muted-foreground truncate max-w-full">{step1Line}</div>
      </GuideStep>
      <StepArrow />
      <GuideStep n={2} title={step2.title} hint={step2.hint}>
        <Step2Icon className="size-5 text-primary" />
        <div className="w-full max-w-[190px] rounded-md border bg-muted/50 px-2 py-1 font-mono text-[10px] text-muted-foreground text-center truncate">{step2.line}</div>
      </GuideStep>
      <StepArrow />
      <GuideStep n={3} title="Save & reload" hint="chat appears bottom-right">
        <MiniSiteMock accent={accent} />
      </GuideStep>
    </div>
  )
}

function GuideStep({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex-1 min-w-0 rounded-xl border bg-card p-4">
      <div className="flex items-center gap-2.5">
        <span className="size-6 rounded-full bg-primary/10 text-primary text-xs font-semibold flex items-center justify-center shrink-0">{n}</span>
        <div className="min-w-0">
          <div className="text-sm font-medium leading-snug">{title}</div>
          {hint && <div className="text-[11px] text-muted-foreground leading-tight mt-0.5">{hint}</div>}
        </div>
      </div>
      <div className="mt-3 rounded-lg border bg-muted/20 p-3 flex flex-col items-center justify-center gap-2 min-h-[92px]">{children}</div>
    </div>
  )
}

function StepArrow() {
  return (
    <>
      <ArrowRight className="hidden sm:block size-4 text-muted-foreground/50 shrink-0 self-center" aria-hidden />
      <ArrowRight className="sm:hidden size-4 text-muted-foreground/50 shrink-0 self-center rotate-90" aria-hidden />
    </>
  )
}

function MiniSiteMock({ accent }: { accent?: string }) {
  return (
    <div className="relative w-full h-[76px] rounded-lg border bg-background overflow-hidden">
      <div className="absolute top-2.5 left-2.5 right-2.5 space-y-1.5">
        <div className="h-1.5 w-3/4 rounded bg-muted" />
        <div className="h-1.5 w-1/2 rounded bg-muted" />
        <div className="h-1.5 w-2/3 rounded bg-muted/70" />
      </div>
      <div className="absolute bottom-2 right-2 size-8 rounded-full shadow-md flex items-center justify-center animate-pulse" style={{ backgroundColor: accent || '#3b82f6' }}>
        <MessageCircle className="size-4 text-white" />
      </div>
    </div>
  )
}

function PlatformNote({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 text-xs text-muted-foreground leading-relaxed">
      <ArrowRight className="size-3.5 mt-0.5 shrink-0 text-primary/70" />
      <span>{children}</span>
    </div>
  )
}

function CodeBlock({ code }: { code: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      toast.success('Copied to clipboard')
      setTimeout(() => setCopied(false), 1500)
    } catch {
      toast.error('Copy failed — select the code manually')
    }
  }
  return (
    <div className="relative rounded-lg border bg-muted/40 p-3.5">
      <pre className="text-[11px] font-mono overflow-x-auto scroll-thin leading-relaxed">{code}</pre>
      <Button size="sm" variant="ghost" className="absolute top-2 right-2 h-7 w-7 p-0" onClick={copy} aria-label="Copy code">
        {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
      </Button>
    </div>
  )
}

/* ---------------- Preview ---------------- */

function PreviewFrame({ form, device, deployment, large }: {
  form: Partial<Deployment>
  device: 'desktop' | 'mobile'
  deployment: Deployment | null
  large?: boolean
}) {
  return (
    <div className="flex justify-center">
      <div className={cn(
        'relative rounded-xl border bg-gradient-to-br from-muted/30 to-background overflow-hidden w-full transition-all',
        device === 'mobile' && 'max-w-[360px]',
        // Tall enough for the full live widget panel (520px + offset) so the
        // whole conversation — including the customer's messages — is visible.
        large ? 'h-[580px]' : 'h-[560px]',
      )}>
        <div className="absolute inset-0 bg-grid opacity-40" />
        {/* fake website */}
        <div className="absolute inset-0 p-4 flex items-center justify-center">
          <div className="text-center text-muted-foreground/50 text-xs">
            <Globe className="size-6 mx-auto mb-1.5" />
            yourbusiness.com
          </div>
        </div>
        {deployment && deployment.status === 'published' && deployment.publicKey ? (
          <SupportWidget
            publicKey={deployment.publicKey}
            widgetName={form.widgetName}
            welcomeMessage={form.welcomeMessage ?? undefined}
            accentColor={form.accentColor}
            position={form.position}
            language={form.language}
            logoUrl={form.logoUrl ?? undefined}
            preview
          />
        ) : (
          <>
            <MockWidget form={form} />
            <div className="absolute top-3 left-3 rounded-full border bg-background/85 backdrop-blur px-2.5 py-1 text-[10px] font-medium text-muted-foreground">
              Static preview — publish for live AI chat
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function MockWidget({ form }: { form: Partial<Deployment> }) {
  const accent = form.accentColor || '#3b82f6'
  const left = (form.position || 'bottom-right').includes('left')
  return (
    <div className={cn('absolute bottom-4 w-[240px] flex flex-col gap-2', left ? 'left-4 items-start' : 'right-4 items-end')} aria-hidden>
      <div className="w-full rounded-2xl border border-black/5 bg-white shadow-2xl overflow-hidden">
        <div className="px-3.5 py-2.5 flex items-center gap-2" style={{ backgroundColor: accent }}>
          {form.logoUrl ? (
            <img src={form.logoUrl} alt="" className="size-6 rounded-full object-cover bg-white/30 shrink-0" />
          ) : (
            <div className="size-6 rounded-full bg-white/20 flex items-center justify-center shrink-0"><MessageCircle className="size-3.5 text-white" /></div>
          )}
          <div className="text-sm font-medium text-white truncate flex-1">{form.widgetName || 'Support'}</div>
          <span className="size-2 rounded-full bg-green-300 shrink-0" />
        </div>
        <div className="p-3 space-y-2">
          <div className="max-w-[85%] rounded-xl rounded-tl-sm bg-muted px-2.5 py-2 text-xs leading-relaxed text-foreground/90">
            {form.welcomeMessage || 'Hi! How can I help you today?'}
          </div>
          <div className="max-w-[60%] rounded-xl rounded-tl-sm bg-muted/60 px-2.5 py-2">
            <div className="flex gap-1">
              <span className="size-1.5 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="size-1.5 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: '150ms' }} />
              <span className="size-1.5 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: '300ms' }} />
            </div>
          </div>
        </div>
        <div className="px-3 pb-3">
          <div className="flex items-center gap-2 rounded-full border bg-background px-3 py-1.5 text-[11px] text-muted-foreground">
            <span className="truncate">Type a message…</span>
            <Send className="size-3 ml-auto shrink-0" style={{ color: accent }} />
          </div>
        </div>
      </div>
      <div className="size-11 rounded-full shadow-lg flex items-center justify-center shrink-0" style={{ backgroundColor: accent }}>
        <MessageCircle className="size-5 text-white" />
      </div>
    </div>
  )
}

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return <div className={cn('space-y-1.5', className)}><Label className="text-xs text-muted-foreground">{label}</Label>{children}</div>
}

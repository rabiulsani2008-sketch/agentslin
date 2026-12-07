'use client'

import { useState } from 'react'
import { useApp, type View } from '@/lib/store'
import { Wordmark, Logo } from '@/components/logo'
import { ThemeToggle } from '@/components/theme-toggle'
import { NotificationBell } from '@/components/notification-bell'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Separator } from '@/components/ui/separator'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Sheet, SheetContent, SheetTrigger,
} from '@/components/ui/sheet'
import {
  Home, Wrench, Database, Bot, FlaskConical, Rocket, MessagesSquare,
  Building2, Users, BarChart3, Settings, LogOut, Menu, ChevronDown,
  Sparkles, ShieldCheck, Plus, Search, Keyboard, Ticket as TicketIcon,
  MessageSquareText, PanelLeftClose, PanelLeft, Zap, type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import { HomeView } from '@/components/views/home'
import { BuildView } from '@/components/views/build'
import { ContextView } from '@/components/views/context'
import { AgentView } from '@/components/views/agent'
import { TestView } from '@/components/views/test'
import { DeployView } from '@/components/views/deploy'
import { ConversationsView } from '@/components/views/conversations'
import { WorkspacesView } from '@/components/views/workspaces'
import { TeamView } from '@/components/views/team'
import { UsageView } from '@/components/views/usage'
import { SettingsView } from '@/components/views/settings'
import { AdminView } from '@/components/views/admin'
import { MacrosView } from '@/components/views/macros'
import { TicketsView } from '@/components/views/tickets'
import { ChannelsView } from '@/components/views/channels'
import { AnalyticsView } from '@/components/views/analytics'
import { CommandPalette } from '@/components/command-palette'
import { KeyboardShortcuts, useGlobalShortcuts } from '@/components/keyboard-shortcuts'
import { useThemeColor } from '@/lib/use-theme-color'
import { useEffect } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'

const PRIMARY_NAV = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'build', label: 'Build', icon: Wrench },
  { id: 'context', label: 'Context', icon: Database },
  { id: 'agent', label: 'Agent', icon: Bot },
  { id: 'test', label: 'Test', icon: FlaskConical },
  { id: 'deploy', label: 'Deploy', icon: Rocket },
  { id: 'conversations', label: 'Conversations', icon: MessagesSquare },
  { id: 'tickets', label: 'Tickets', icon: TicketIcon },
  { id: 'macros', label: 'Macros', icon: MessageSquareText },
  { id: 'channels', label: 'Channels', icon: Zap },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
] as const

const ACCOUNT_NAV = [
  { id: 'workspaces', label: 'Workspace', icon: Building2 },
  { id: 'team', label: 'Team', icon: Users },
  { id: 'usage', label: 'Usage', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
] as const

/* Mobile bottom tab bar destinations (Task 6-b) — mirrors the primary sidebar views. */
const MOBILE_TABS: { id: View; label: string; icon: LucideIcon }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'conversations', label: 'Conversations', icon: MessagesSquare },
  { id: 'test', label: 'Test', icon: FlaskConical },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Me', icon: Settings },
]

/** SSR-safe media query hook (used with `lg:hidden`, i.e. below the lg breakpoint). */
function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(false)
  useEffect(() => {
    const mql = window.matchMedia(query)
    const onChange = () => setMatches(mql.matches)
    mql.addEventListener('change', onChange)
    onChange()
    return () => mql.removeEventListener('change', onChange)
  }, [query])
  return matches
}

export function AppShell() {
  const { view, setView, currentWorkspace, user, logout, workspaces, setWorkspace } = useApp()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  // Initialize theme color from localStorage
  useThemeColor()

  // Global shortcuts: ⌘K palette, ? help, g+key navigation
  useGlobalShortcuts({
    onToggleHelp: () => setHelpOpen((o) => !o),
    onTogglePalette: () => setPaletteOpen((o) => !o),
  })

  // Mobile app shell (Task 6-b): below-lg detection + reduced-motion preference
  const isMobileViewport = useMediaQuery('(max-width: 1023px)')
  const prefersReducedMotion = useReducedMotion()

  const handleMobileTabPress = (id: View) => {
    // Light haptic tick where the Vibration API exists (Android/Chromium; iOS Safari ignores it)
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(10)
    }
    setView(id)
  }

  const NavList = ({ items, account = false }: { items: typeof PRIMARY_NAV | typeof ACCOUNT_NAV; account?: boolean }) => (
    <nav className="space-y-0.5">
      {!sidebarCollapsed && (account ? (
        <div className="px-3 pt-5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/40 flex items-center gap-2">
          <span className="h-px flex-1 bg-sidebar-border" /> Account
        </div>
      ) : (
        <div className="px-3 pt-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/40 flex items-center gap-2">
          <span className="h-px flex-1 bg-sidebar-border" /> Build & Operate
        </div>
      ))}
      {sidebarCollapsed && account && <div className="h-px mx-3 my-2 bg-border" />}
      {items.map((item) => {
        const active = view === item.id
        return (
          <button
            key={item.id}
            onClick={() => { setView(item.id as any); setMobileOpen(false) }}
            className={cn(
              'group relative w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-all',
              sidebarCollapsed && 'justify-center px-0',
              active
                ? 'bg-sidebar-accent text-sidebar-accent-foreground shadow-sm'
                : 'text-sidebar-foreground/70 hover:text-sidebar-accent-foreground hover:bg-sidebar-accent/60',
            )}
            title={sidebarCollapsed ? item.label : undefined}
          >
            {active && <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full bg-sidebar-primary" />}
            <item.icon className={cn('size-4 transition-all shrink-0', active ? 'text-sidebar-primary' : 'group-hover:scale-110 group-hover:text-sidebar-accent-foreground')} />
            {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
          </button>
        )
      })}
    </nav>
  )

  const SidebarBody = (
    <div className="flex flex-col h-full bg-sidebar">
      <div className="h-14 flex items-center px-4 border-b border-sidebar-border shrink-0">
        <div className={cn('flex-1 min-w-0', sidebarCollapsed && 'flex justify-center')}>
          {sidebarCollapsed ? <Logo size={26} /> : <Wordmark />}
        </div>
        {!sidebarCollapsed && (
          <Button variant="ghost" size="icon" className="size-7 hidden lg:flex text-sidebar-foreground/60 hover:text-sidebar-accent-foreground hover:bg-sidebar-accent/60" onClick={() => setSidebarCollapsed(true)} title="Collapse sidebar">
            <PanelLeftClose className="size-4" />
          </Button>
        )}
      </div>
      <div className="flex-1 overflow-y-auto py-2 px-2 scroll-thin">
        <NavList items={PRIMARY_NAV} />
        <NavList items={ACCOUNT_NAV} account />
      </div>
      <div className={cn('border-t border-sidebar-border shrink-0', sidebarCollapsed ? 'p-2' : 'p-3')}>
        {sidebarCollapsed ? (
          <div className="flex justify-center py-1">
            <ShieldCheck className="size-4 text-success" />
          </div>
        ) : (
          <div className="rounded-lg bg-sidebar-accent/50 p-3">
            <div className="flex items-center gap-2 text-xs text-sidebar-foreground/70 mb-1">
              <ShieldCheck className="size-3.5 text-success" /> Secure session
            </div>
            <div className="text-[11px] text-sidebar-foreground/50 leading-relaxed">
              Your data is isolated to this workspace. No API keys in the browser.
            </div>
          </div>
        )}
      </div>
    </div>
  )

  const viewContent = (
    <>
      {view === 'home' && <HomeView />}
      {view === 'build' && <BuildView />}
      {view === 'context' && <ContextView />}
      {view === 'agent' && <AgentView />}
      {view === 'test' && <TestView />}
      {view === 'deploy' && <DeployView />}
      {view === 'conversations' && <ConversationsView />}
      {view === 'workspaces' && <WorkspacesView />}
      {view === 'team' && <TeamView />}
      {view === 'usage' && <UsageView />}
      {view === 'settings' && <SettingsView />}
      {view === 'tickets' && <TicketsView />}
      {view === 'macros' && <MacrosView />}
      {view === 'channels' && <ChannelsView />}
      {view === 'analytics' && <AnalyticsView />}
      {view === 'admin' && user?.role === 'admin' && <AdminView />}
    </>
  )

  return (
    <div data-app-shell className="min-h-screen flex flex-col bg-background">
      {/* Desktop sidebar (collapsible) */}
      <aside className={cn('hidden lg:flex shrink-0 border-r bg-sidebar/50 flex-col fixed inset-y-0 left-0 z-30 transition-all duration-300', sidebarCollapsed ? 'w-16' : 'w-60')}>
        {SidebarBody}
      </aside>

      {/* Mobile sidebar */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-64 p-0">
          {SidebarBody}
        </SheetContent>
      </Sheet>

      {/* Main */}
      <div className={cn('flex-1 flex flex-col min-w-0 transition-all duration-300 pb-[calc(3.5rem+env(safe-area-inset-bottom))] lg:pb-0', sidebarCollapsed ? 'lg:pl-16' : 'lg:pl-60')}>
        {/* Top bar */}
        <header className="h-14 border-b bg-background/80 backdrop-blur sticky top-0 z-20 flex items-center gap-2 px-3 sm:px-5">
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu" onClick={() => setMobileOpen(true)}>
            <Menu className="size-5" />
          </Button>
          {sidebarCollapsed && (
            <Button variant="ghost" size="icon" className="hidden lg:flex size-9 text-muted-foreground hover:text-foreground" onClick={() => setSidebarCollapsed(false)} title="Expand sidebar">
              <PanelLeft className="size-4" />
            </Button>
          )}

          {/* Workspace switcher */}
          <WorkspaceSwitcher />

          {/* Command palette trigger (desktop) */}
          <button
            onClick={() => setPaletteOpen(true)}
            className="hidden md:flex items-center gap-2 h-9 px-3 rounded-lg border bg-muted/40 text-xs text-muted-foreground hover:bg-muted transition max-w-[200px]"
            aria-label="Open command palette"
          >
            <Search className="size-3.5" />
            <span className="truncate">Search…</span>
            <kbd className="ml-auto inline-flex h-5 select-none items-center gap-1 rounded border bg-background px-1.5 font-mono text-[10px] font-medium text-muted-foreground">⌘K</kbd>
          </button>

          {/* Keyboard shortcuts trigger */}
          <button
            onClick={() => setHelpOpen(true)}
            className="hidden md:flex items-center justify-center h-9 w-9 rounded-lg border bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground transition"
            aria-label="Keyboard shortcuts"
            title="Keyboard shortcuts (?)"
          >
            <Keyboard className="size-3.5" />
          </button>

          <div className="ml-auto flex items-center gap-2">
            {currentWorkspace?.isDemo && (
              <Badge variant="secondary" className="hidden sm:inline-flex gap-1">
                <Sparkles className="size-3" /> Demo
              </Badge>
            )}
            <NotificationBell />
            <ThemeToggle />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-9 px-2 gap-2">
                  <Avatar className="size-7">
                    <AvatarFallback className="bg-primary/10 text-primary text-xs">{user?.name?.[0]?.toUpperCase() ?? 'U'}</AvatarFallback>
                  </Avatar>
                  <span className="text-sm font-medium hidden sm:inline">{user?.name?.split(' ')[0]}</span>
                  <ChevronDown className="size-3.5 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <div className="font-medium">{user?.name}</div>
                  <div className="text-xs text-muted-foreground font-normal">{user?.email}</div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setView('settings')}><Settings className="size-4 mr-2" /> Settings</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setView('usage')}><BarChart3 className="size-4 mr-2" /> Usage</DropdownMenuItem>
                {user?.role === 'admin' && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => setView('admin')}><ShieldCheck className="size-4 mr-2 text-primary" /> System Control Center</DropdownMenuItem>
                  </>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={async () => { await logout(); toast.success('Signed out') }} className="text-destructive focus:text-destructive">
                  <LogOut className="size-4 mr-2" /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* View content — mobile gets a subtle framer-motion slide, desktop keeps the exact `view-in` CSS animation */}
        {isMobileViewport ? (
          <AnimatePresence mode="wait" initial={false}>
            <motion.main
              key={view}
              className="flex-1 min-w-0"
              initial={prefersReducedMotion ? false : { opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, transition: { duration: 0.12 } }}
              transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.2, ease: 'easeOut' }}
            >
              {viewContent}
            </motion.main>
          </AnimatePresence>
        ) : (
          <main key={view} className="flex-1 min-w-0 view-in">
            {viewContent}
          </main>
        )}

        {/* Footer hidden below lg: on a 360px phone it just wasted 2.5rem above the tab bar (Task 6-b) */}
        <footer className="hidden lg:flex h-10 border-t items-center justify-between px-4 sm:px-6 text-xs text-muted-foreground shrink-0">
          <span>© AgentsLIN — Context-aware AI customer support</span>
          <span className="hidden sm:inline">All AI runs through a secure server-side gateway</span>
        </footer>
      </div>

      {/* Mobile bottom tab bar (Task 6-b) — iOS-style primary navigation, part of the fixed shell */}
      <nav aria-label="Primary" className="lg:hidden fixed inset-x-0 bottom-0 z-40 border-t bg-background/90 backdrop-blur pb-[env(safe-area-inset-bottom)]">
        <div className="grid h-14 grid-cols-5">
          {MOBILE_TABS.map((tab) => {
            const active = view === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleMobileTabPress(tab.id)}
                aria-current={active ? 'page' : undefined}
                className="relative flex min-h-[44px] flex-col items-center justify-center gap-[3px] px-1 text-muted-foreground transition-colors select-none active:text-foreground/80"
              >
                {active && <span className="absolute top-0 left-1/2 h-1 w-8 -translate-x-1/2 rounded-full bg-primary" />}
                {tab.id === 'settings' ? (
                  <Avatar className="size-6">
                    <AvatarFallback className={cn('text-[10px] font-semibold transition-colors', active ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary')}>
                      {user?.name?.[0]?.toUpperCase() ?? 'U'}
                    </AvatarFallback>
                  </Avatar>
                ) : (
                  <tab.icon className={cn('size-6 transition-transform duration-200', active && 'scale-105 text-primary')} />
                )}
                <span className={cn('max-w-full truncate text-[10px] font-medium leading-none', active ? 'text-primary' : 'text-muted-foreground')}>
                  {tab.label}
                </span>
              </button>
            )
          })}
        </div>
      </nav>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      <KeyboardShortcuts open={helpOpen} onOpenChange={setHelpOpen} />
    </div>
  )

  function WorkspaceSwitcher() {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="h-9 px-2.5 gap-2 max-w-[60vw]">
            <div className="size-6 rounded-md bg-primary/10 text-primary flex items-center justify-center text-xs font-semibold shrink-0">
              {currentWorkspace?.name?.[0]?.toUpperCase() ?? 'W'}
            </div>
            <span className="text-sm font-medium truncate">{currentWorkspace?.name ?? 'No workspace'}</span>
            <ChevronDown className="size-3.5 text-muted-foreground shrink-0" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuLabel className="text-xs text-muted-foreground">Workspaces</DropdownMenuLabel>
          {workspaces.map((w) => (
            <DropdownMenuItem key={w.id} onClick={() => setWorkspace(w.id)} className="flex items-center gap-2">
              <div className="size-6 rounded-md bg-muted flex items-center justify-center text-xs font-semibold">{w.name[0]?.toUpperCase()}</div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate">{w.name}</div>
                <div className="text-[10px] text-muted-foreground capitalize">{w.role} · {w.ownerType}</div>
              </div>
              {w.id === currentWorkspace?.id && <div className="size-1.5 rounded-full bg-primary" />}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => setView('workspaces')}><Plus className="size-4 mr-2" /> New workspace</DropdownMenuItem>
          <DropdownMenuItem onClick={() => setView('workspaces')}><Building2 className="size-4 mr-2" /> Manage workspaces</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    )
  }
}

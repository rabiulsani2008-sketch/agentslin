'use client'

import { useEffect } from 'react'
import { useApp, type View } from '@/lib/store'
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator, CommandShortcut } from '@/components/ui/command'
import {
  Home, Wrench, Database, Bot, FlaskConical, Rocket, MessagesSquare,
  Building2, Users, BarChart3, Settings, Sparkles, Plus,
} from 'lucide-react'

const NAV_ITEMS: Array<{ id: View; label: string; icon: any; group: string; shortcut?: string }> = [
  { id: 'home', label: 'Home', icon: Home, group: 'Build', shortcut: 'G H' },
  { id: 'build', label: 'AI Builder', icon: Wrench, group: 'Build', shortcut: 'G B' },
  { id: 'context', label: 'Business Context', icon: Database, group: 'Build', shortcut: 'G C' },
  { id: 'agent', label: 'Agent', icon: Bot, group: 'Build', shortcut: 'G A' },
  { id: 'test', label: 'Test zone', icon: FlaskConical, group: 'Build', shortcut: 'G T' },
  { id: 'deploy', label: 'Deploy', icon: Rocket, group: 'Build', shortcut: 'G D' },
  { id: 'conversations', label: 'Conversations', icon: MessagesSquare, group: 'Operate', shortcut: 'G V' },
  { id: 'workspaces', label: 'Workspaces', icon: Building2, group: 'Account', shortcut: 'G W' },
  { id: 'team', label: 'Team', icon: Users, group: 'Account', shortcut: 'G M' },
  { id: 'usage', label: 'Usage', icon: BarChart3, group: 'Account', shortcut: 'G U' },
  { id: 'settings', label: 'Settings', icon: Settings, group: 'Account', shortcut: 'G S' },
]

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { setView, currentWorkspace } = useApp()

  const run = (id: View) => {
    setView(id)
    onOpenChange(false)
  }

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Search views and actions… (try “deploy”, “new chat”)" />
      <CommandList>
        <CommandEmpty>No results found.</CommandEmpty>
        <CommandGroup heading="Build">
          {NAV_ITEMS.filter((i) => i.group === 'Build').map((item) => (
            <CommandItem key={item.id} value={`${item.label} ${item.group}`} onSelect={() => run(item.id)}>
              <item.icon className="size-4 mr-2 text-primary" />
              <span>{item.label}</span>
              {item.shortcut && <CommandShortcut>{item.shortcut}</CommandShortcut>}
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Operate">
          {NAV_ITEMS.filter((i) => i.group === 'Operate').map((item) => (
            <CommandItem key={item.id} value={`${item.label} ${item.group}`} onSelect={() => run(item.id)}>
              <item.icon className="size-4 mr-2 text-primary" />
              <span>{item.label}</span>
              {item.shortcut && <CommandShortcut>{item.shortcut}</CommandShortcut>}
            </CommandItem>
          ))}
          <CommandItem value="new chat conversation customer" onSelect={() => run('conversations')}>
            <Plus className="size-4 mr-2 text-primary" />
            <span>New conversation</span>
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Account">
          {NAV_ITEMS.filter((i) => i.group === 'Account').map((item) => (
            <CommandItem key={item.id} value={`${item.label} ${item.group}`} onSelect={() => run(item.id)}>
              <item.icon className="size-4 mr-2 text-primary" />
              <span>{item.label}</span>
              {item.shortcut && <CommandShortcut>{item.shortcut}</CommandShortcut>}
            </CommandItem>
          ))}
        </CommandGroup>
        {currentWorkspace?.isDemo && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Workspace">
              <CommandItem value="demo workspace sample data" onSelect={() => run('home')}>
                <Sparkles className="size-4 mr-2 text-primary" />
                <span>Demo workspace active</span>
              </CommandItem>
            </CommandGroup>
          </>
        )}
      </CommandList>
    </CommandDialog>
  )
}

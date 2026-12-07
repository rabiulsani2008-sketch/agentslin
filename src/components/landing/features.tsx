'use client'

import { Code2, Database, FlaskConical, Globe, Mic, ShieldCheck } from 'lucide-react'
import { cn } from '@/lib/utils'
import { SectionHeading } from './shared'

/* Features grid — visual, one line each, icon in a tinted rounded square. */

const FEATURES = [
  {
    icon: Database,
    tint: 'bg-primary/10 text-primary',
    title: 'Focused context',
    desc: 'Answers come from your products, policies, and FAQs — not a generic bot.',
  },
  {
    icon: ShieldCheck,
    tint: 'bg-success/10 text-success',
    title: 'Never invents',
    desc: 'When it is unsure, it says so and escalates to your team instead of guessing.',
  },
  {
    icon: Mic,
    tint: 'bg-violet-accent/10 text-violet-accent',
    title: 'Real voice',
    desc: 'Customers can speak naturally and hear spoken replies — no clunky phone trees.',
  },
  {
    icon: Globe,
    tint: 'bg-warning/15 text-warning',
    title: 'Live web search',
    desc: 'Falls back to the live web for anything your business context does not cover.',
  },
  {
    icon: FlaskConical,
    tint: 'bg-coral/10 text-coral',
    title: 'Pass / fail testing',
    desc: 'Rehearse conversations and get clear verdicts before anything goes live.',
  },
  {
    icon: Code2,
    tint: 'bg-chart-5/15 text-chart-5',
    title: 'One-line install',
    desc: 'Paste a single script tag — works on any site, from WordPress to custom apps.',
  },
]

export function FeaturesSection() {
  return (
    <section id="features" className="scroll-mt-24 py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          eyebrow="Features"
          title="Built to be trusted with your customers."
          sub="Everything the agent says is grounded, testable, and unmistakably yours."
        />
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div
              key={f.title}
              className="group rounded-2xl border border-[#e8e8e8] bg-white p-5 shadow-sm transition hover:border-primary/30 hover-lift"
            >
              <div
                className={cn(
                  'mb-3.5 flex size-10 items-center justify-center rounded-xl transition-transform group-hover:scale-110',
                  f.tint,
                )}
              >
                <f.icon className="size-5" />
              </div>
              <h3 className="text-sm font-semibold text-foreground">{f.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{f.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

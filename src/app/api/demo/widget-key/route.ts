import { db } from '@/lib/db'
import { ensureDemoData, DEMO_PUBLIC_KEY } from '@/lib/demo/seed'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// GET /api/demo/widget-key — returns the demo workspace's PUBLISHED widget
// public key. Public + read-only: lets the landing page embed the real,
// working demo widget. The public key only identifies the demo widget —
// it grants no workspace access.
//
// The demo deployment is identified by a STABLE, dedicated public key
// (DEMO_PUBLIC_KEY). This guarantees the landing page always gets the
// canonical, working demo widget — never a visitor-modified deployment.
export async function GET() {
  try {
    await ensureDemoData()
    const deployment = await db.deployment.findUnique({
      where: { publicKey: DEMO_PUBLIC_KEY },
      select: {
        publicKey: true,
        widgetName: true,
        welcomeMessage: true,
        accentColor: true,
        position: true,
        language: true,
        status: true,
        agentId: true,
        agent: { select: { id: true, status: true } },
      },
    })
    // Only expose the demo widget if it's published AND its agent is live.
    // This double-check guarantees visitors never hit a "widget unavailable"
    // state from the landing page.
    if (!deployment || deployment.status !== 'published' || !deployment.agent || deployment.agent.status !== 'published') {
      return Response.json({ available: false })
    }
    return Response.json({
      available: true,
      publicKey: deployment.publicKey,
      widgetName: deployment.widgetName,
      welcomeMessage: deployment.welcomeMessage,
      accentColor: deployment.accentColor,
      position: deployment.position,
      language: deployment.language,
    })
  } catch {
    return Response.json({ available: false })
  }
}

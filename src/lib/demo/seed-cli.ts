// CLI entry for `bun run db:seed` — (re)seeds the demo workspace.
import { ensureDemoData } from './seed'

ensureDemoData()
  .then((r) => {
    console.log('Demo workspace seeded OK:', r.workspace.slug)
    process.exit(0)
  })
  .catch((e) => {
    console.error('Seeding failed:', e)
    process.exit(1)
  })

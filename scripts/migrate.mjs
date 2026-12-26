// Optional explicit migration (app also auto-migrates on first request).
// Usage: DATABASE_URL=mysql://... node scripts/migrate.mjs
import { ensureReady } from '../lib/db.js';
await ensureReady();
console.log('Schema ready + legacy JSON migrated (backup: snooker_state_backup_20261226).');
process.exit(0);

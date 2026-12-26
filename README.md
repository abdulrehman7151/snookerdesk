# SnookerDesk — Snooker Club Software
Multi-tenant: owner signup (owner + shop details), login, isolated club data.
Per-table QR, player scan + Start game, live timers, auto bill, canteen in
same bill, cash/khata settlement, members, analytics.

## Database (relational, TiDB/MySQL)
Tables: clubs, users, auth_sessions, club_tables, canteen_items, members,
game_sessions, session_items, bills, bill_items, audit_log, rate_limits,
schema_migrations. Legacy single-row JSON (`snooker_state`) is backed up to
`snooker_state_backup_20261226` and migrated automatically on first request
(idempotent, advisory-locked); the original table is kept untouched.
Explicit run: `DATABASE_URL=mysql://... npm run migrate`.

Env (Vercel): `DATABASE_URL` (TiDB MySQL URL, TLS enforced) or
TIDB_HOST/TIDB_PORT/TIDB_USER/TIDB_PASSWORD/TIDB_DATABASE, plus
`SESSION_SECRET`. Production refuses to start without a database.
Local dev without DATABASE_URL uses node:sqlite (`SQLITE_PATH`).

## Security
scrypt password hashing (legacy hashes verified + upgraded on login),
opaque server-side sessions stored hashed (30d, httpOnly/Secure/SameSite=Lax,
logout revokes), login lockout + DB rate limits (login/signup/demo/QR start),
tenant isolation on every query (club from session, never client input),
input validation + body size cap, same-origin CSRF check, public QR view
exposes no owner email/phone/members/bill history, audit log for money and
account actions, security headers (CSP, frame deny, nosniff, HSTS).
Unique constraints prevent two live games / two pending bills per table.

## Tests
`npm run build && npm test` — seeds a legacy JSON DB, verifies migration,
full game/bill/khata flow, tenant isolation, rate limiting, headers.

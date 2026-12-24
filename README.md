# SnookerDesk — Snooker Club Software
Multi-tenant: owner signup (owner + shop details), login, isolated club data.
Features: per-table QR, player scan + Start game, auto timer, owner live timers,
auto bill on end, canteen items in same bill, khata/udhaar members, no register.

## Database (TiDB)
Set in Vercel env: DATABASE_URL (TiDB Cloud MySQL connection string)
or TIDB_HOST, TIDB_PORT=4000, TIDB_USER, TIDB_PASSWORD, TIDB_DATABASE.
Also set SESSION_SECRET. Without DB vars it runs on in-memory demo storage
(data resets on redeploy/restart) so the demo works live immediately.

# SolOps AI guarded deployment — 20 December 2026

Owner explicitly requested GitHub publication and VPS deployment after reviewing local completion. Runtime commit: `0b0d137`, branch `feature/solops-ai-agent`.

- Fresh web production build passed in 7.79 seconds; existing chunk-size warnings remain.
- 42 backend/frontend runtime source files passed base/current hash drift checks, package integrity and backend syntax checks.
- Application backup: `/var/backups/solar-crm/solops-ai-web-1797780565`. Existing frontend hashed assets retained; service worker and index switched atomically after backend readiness.
- Deployed registry verified: 230 internal business registrations (227 provider capabilities and three local actions).
- Independent post-release checks passed on `amprisiaenergies.solops.cloud` and `digiinksolutions.solops.cloud`: HTML 200, all 34 entry assets per tenant accessible, manifest/service worker 200, unauthenticated AI settings 401. PM2 backend online.
- Deployed frontend index SHA-256: `7d83306e610617ac2a38e05ab15c5e1b1df8ee7841b1c2e48b49f0fef48dfc65`.

No environment files, secrets, QA records, test artifacts or Flutter changes were deployed. No database initialization or provider-disclosure approval flags were changed. Real customer transmission remains blocked until the separate policy approval; missing AI tables continue to fail closed. This code deployment does not certify real external delivery, physical-device voice or production-load performance.

Rollback: disable AI if necessary, restore backed-up application files and frontend entry points, restart `solar-crm-backend`; preserve database records and action/history audit. Never automatically replay uncertain writes.

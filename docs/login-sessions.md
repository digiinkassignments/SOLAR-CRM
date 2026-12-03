# Login & Sessions (local implementation)

- Admin sidebar: **Reports & Settings → Login & Sessions**. My Sessions shows the signed-in user's records. Employee Sessions requires the current database user's Admin role (role ID 1); a client-side permission or JWT role alone cannot grant access.
- Other users access **My Sessions** within their Profile. No extra employee sidebar entry is added.
- Each successful login issues a unique session ID in the JWT and stores a SHA-256 token hash, never the bearer token itself. Session revocation is checked before portal middleware and again by standalone authentication middleware when needed.
- Browser location is requested once on login. Permission denial, unavailable GPS, unsupported/insecure browser and timeout all continue to authentication without coordinates. A 6.5-second outer deadline also bounds an unanswered permission prompt. Late location callbacks are discarded.
- Only browser coordinates and reported accuracy are stored. There is no geocoder, IP location inference, city lookup, provider configuration or API key. The map uses Leaflet and OpenStreetMap background tiles, with attribution; it needs internet access for its background. Coordinates remain visible if tiles cannot load.
- No coordinates means no map. Zero latitude/longitude are valid coordinates. The marker and circle represent the saved snapshot, never live movement or a guaranteed building location.
- Dates are stored as epoch milliseconds and returned as UTC ISO timestamps. The UI explicitly renders every session timestamp in `Asia/Kolkata` (IST).
- Existing JWTs without a session ID are enrolled when first used. Their JWT issue/expiry timestamps are retained, but historical IP, device and location are marked as not recorded. Previously unseen old tokens are also invalidated by **Sign out all my sessions**. No historical coordinates are invented.
- Last active records authenticated API activity, throttled to once per minute. A visible app also validates its session on focus and every minute. Revocation takes effect on the next authenticated request; offline devices cannot receive an immediate notification.
- Signing out revokes that session before the token is discarded on the client (best effort if offline). **Sign out all my sessions** always targets only the requesting user. Individual revoke supports the owner or a current Admin in the same tenant.
- `login_sessions` and `login_session_revocations` are created idempotently on first authenticated use. The local database user must have table creation permissions. Missing session storage fails authentication closed; unavailable location does not.
- IP comes from Express `req.ip`. Forwarded IP headers are ignored unless the deployment explicitly sets `TRUST_PROXY_CIDRS` to its trusted proxy addresses. Do not set broad trust merely to display a non-local address. Loopback is displayed as loopback, never mapped to a city.

## Local validation

`node scripts/login-sessions-test.cjs` uses a separate disposable database on localhost port 3317 (override with `SESSION_TEST_DB_PORT`). It tests the real login controller, MySQL schema, session endpoints, role/tenant isolation, expiry, logout, legacy tokens and revocation. It never connects to tenant production data.

`node scripts/login-sessions-ui.cjs` uses the local Vite server on port 4181 and mocked session responses/map tiles. It checks mobile/tablet/desktop layouts, maps and accuracy circles, missing coordinates, revoke confirmation, employee UI isolation, and geolocation outcomes.

## Deployment ? 3 December 2026

Published to the shared CRM VPS with additive session tables prepared for the default database and all three current tenant databases. Only loopback reverse proxies are trusted for forwarded client IPs on this server.

Rollback backup: `/var/backups/solar-crm/login-sessions-1796316278`.

Live HTTPS checks passed for My Sessions, Admin employee access, employee isolation, cross-user revoke protection, revoked-token rejection and logout. Temporary verification sessions were removed afterward; existing user history was preserved. Frontend build and 390/768/1440-pixel UI/map interaction tests passed locally.

The platform-admin impersonation token now includes its tenant ID so strict session tenant checks preserve that workflow.

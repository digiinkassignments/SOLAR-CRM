# Navigation performance fix ? 4 December 2026

The initial workspace boot loader previously restarted on every pathname and intercepted all concurrent GET requests, allowing unrelated requests to cover the entire workspace for up to 20 seconds. It now runs once per authenticated app boot. Pages retain their own loading states; permission/subscription gates remain unchanged.

Lead forms imported the entire worldwide city database although they only request India. The checked-in India-only subset retains all 36 states and 4,242 cities with the original records and GPL-3.0 license. A shared chunk fell from 8.66 MB to 453 KB uncompressed (about 95% smaller); this is a bundle measurement, not a promise that every route is 95% faster.

The global AI assistant now loads on demand behind an isolated Suspense/error boundary. Its dependency load and API calls are absent until the user opens it. Existing workflows and role checks were not relaxed.

VPS: public CRM responses were roughly 14?19 ms during the checks, CPU load was low, but available RAM was around 180 MB. A backed-up MySQL table cache adjustment (4000 to 1024) and idle cache flush released 3.5 GB of internal cached allocations; MySQL retained much of its allocated OS memory. Separately, 42 unused release folders occupying 865 MB were moved from RAM-backed /tmp to a retained disk archive, after checking active process references. Available RAM then measured 1,068 MB. No app or database restart was needed for this performance deployment.

Validation: production frontend build; complete India data parity; navigation tests proving no assistant bundle before opening and no full-screen boot loader on route changes; report/action/creation/voice/settings UI regression at 390/768/1440; 37 unit/lifecycle tests. All eight PM2 apps remained online and three checked domains returned 200. Browser tests use mocked APIs; these checks do not measure every client's network or every production query.

Frontend rollback backup: /var/backups/solar-crm/navigation-1796403922. Database setting backup: /var/backups/solar-crm/navigation-memory-1796403749409/settings.json. Retained temporary releases: /var/backups/solar-crm/tmp-release-archive-1796403999.

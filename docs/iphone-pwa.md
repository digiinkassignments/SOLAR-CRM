# Solar CRM Home Screen app

## Implementation scope — 18 December 2026

The web CRM and its installable PWA are the supported scope for the current
SolOps AI implementation. Mobile access uses this responsive PWA and the same
backend permissions, services and business rules as the desktop web CRM.

Per the owner's instruction, leave the existing Flutter/native application as
it is. Do not modify, revert, build or test Flutter/native code for this work.
Previously completed native changes remain untouched. Native app acceptance is
not a release requirement for this web/PWA implementation. Continue AI feature,
security, attachment, conversational workflow and responsive verification in
the web frontend and backend, including narrow PWA layouts.

The tenant CRM is installable as a standalone web app. It uses the existing HTTPS
company domain, accounts, roles and APIs. No App Store submission, Apple developer
account or native build is required. Each tenant origin has its own app identity
and browser storage. The shared icon/name are Solar CRM.

## Install on iPhone / iPad

1. Open the company's CRM URL in Safari.
2. Tap Share (inside More on some Safari versions).
3. Choose **Add to Home Screen**. Leave **Open as Web App** enabled if offered.
4. Tap Add and launch the new Home Screen icon. Sign in if prompted; Safari and
   installed-app storage/session sharing varies by OS/version.

The login page and each role's sidebar include **Install CRM app**, with iPhone
instructions. Chromium browsers expose their native installation prompt when
eligible; a browser-menu guide remains available otherwise. Installed apps hide
the install action and provide an in-app back action away from the role's home.

## Mobile changes

- Notch/landscape/home-indicator insets, dynamic viewport height and drawer sizing.
- Compact responsive header, shrinking titles, 44px phone actions, scrollable
  table containers, bounded dialogs and touch inputs at 16px to avoid focus zoom.
- Login grows and scrolls on short screens / keyboard-sized viewports instead of
  clipping the lower part of the form.
- Pages are lazy-loaded instead of putting every module in the login bundle.
  Remaining heavy module chunks still download when those modules are opened.
- Print/PDF layouts retain their own sizing; mobile rules are screen-only.

## Service worker and data

`public/sw.js` registers only in production on secure origins (localhost also
qualifies). It caches a generic offline document and bounded fingerprinted public
Vite assets. It does **not** cache API responses, authorization-bearing requests,
uploads, external maps, HTML navigation responses, tokens, or offline mutations.
All CRM records and saves require the network. An already open page may retain
its existing React state while offline; no offline-save queue is added.

Navigation is network-only with a generic offline fallback, not a saved logged-in
screen. Reconnect and Try again restores normal routing. Successful network asset
responses still work if cache storage/quota writes fail.

Worker cache versions derive from built HTML, worker source and offline document.
New workers wait while a previous version is in use. A visible Update now action
lets the user save work before activation/reload. Updates are also checked when
the app returns to the foreground after an hour. Existing hashed assets remain on
the server for already open tabs. No forced reload occurs merely on updatefound.

## Verification

- `npm --prefix solar_crm_frontend run build`
- `node scripts/pwa-ui.cjs`: production build with mock APIs; 320/390/430/768/1440px
  pages (stock, quotations, invoices, leads, settings, customers); stock/quotation/
  invoice forms; install guide; six role shells; iPhone UA/manual installation;
  standalone back/install visibility; short-height login.
- `node scripts/pwa-worker-test.cjs`: actual worker registration and cache storage
  against a disposable local HTTP server; manifest/icons, offline/API privacy,
  reconnect, waiting update, unsaved-field preservation until explicit update.
- Automated browser uses installed Chrome with mobile emulation. This is **not**
  physical iPhone Safari validation. Complete the above four install steps once
  on an actual iPhone to confirm OS-specific Share menu / Home Screen behavior.

Useful references: [Apple installation guide](https://support.apple.com/en-az/guide/iphone/iphea86e5236/26/ios/26),
[WebKit Home Screen behavior](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/),
[MDN service workers](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers).

## Deployment

Frontend-only release; no backend restart or database changes. Publish worker as
JavaScript and manifest as `application/manifest+json`, both with revalidation / no
store headers; keep HTML no-store. Back up live source, mutable public files and
the scoped Nginx configuration; validate Nginx before reload and switch index last.
GitHub publishing requires a separate explicit request under WORKFLOW.md.

### Live verification, 4 December 2026

- Backup: `/var/backups/solar-crm/pwa-1796367308`.
- Release: `/var/www/solar_crm/releases/pwa-1796367308`.
- Built index SHA256: `e2a8c88cdf22534eb95563738200731d9e4d7de723094f4f3625e04ade93a84e`.
- Nginx syntax validation and reload passed. Backend process stayed online with
  the same PID; no restart/database migration was performed.
- Both Digiink and Amprisia passed public HTTPS login rendering, iPhone install
  guide, manifest MIME/display, worker MIME/no-cache headers/registration, cache
  privacy and tenant-info health checks. No employee login was impersonated.
- Anonymous session and audit requests still returned 401.
- Browser/mobile emulation and worker tests passed; physical iPhone installation
  remains a device-side check.

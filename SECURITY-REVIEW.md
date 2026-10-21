# Application audit

Review date: 2026-10-21

## Scope and limitations

Static review of the React application, authentication flows, API handlers,
database access, AI integrations, and Vite/Vercel configuration. Production
environment variables, hosting settings, and the production database were not
available. This review does not establish that runtime or deployment behavior
is secure.

`npm run build` completed successfully. Vite reported that the minified
JavaScript bundle is 745.07 kB, above its 500 kB warning threshold (223.92 kB
gzip). `package.json` defines no test or lint script, so no automated
application tests or lint checks were run.

## Security finding

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | ⚪ LOW | `server/users.js` | 209-211 | Registration reveals whether a school email already has an account: existing addresses receive a distinct 409 response, while new addresses proceed to verification-email delivery. This enables account enumeration and targeted phishing. | 10/10 |

No high- or critical-severity vulnerabilities were confirmed in the static
review. The registration response should be made neutral and consistent for
both existing and new accounts.

## Other actionable findings

| # | Severity | File | Lines | Finding | Confidence |
|---|----------|------|-------|---------|------------|
| 1 | 🟡 MEDIUM | `server/handle.js` | 255-304, 446-460 | Tutor and image-extraction requests spend credits before the AI provider completes. Provider failures return an error without refunding those credits; Tutor also stores the user message before generation. Defer the charge until success or refund it on failure. | 9/10 |
| 2 | 🟡 MEDIUM | `src/App.jsx`; `src/landing/LandingPage.jsx` | 50-54; 151-159 | Reset-token links are parsed only by `LandingPage`, but an existing session makes `App` render `AppShell` instead. A signed-in user opening a reset link therefore never reaches the reset form. Handle the reset route before choosing the authenticated view. | 9/10 |
| 3 | ⚪ LOW | `src/app/pages/TutorPage.jsx` | 75-88 | A failed chat-history request is swallowed and the page presents the same empty history state as a successful request with no chats. Show a retryable load error instead. | 9/10 |
| 4 | ⚪ LOW | `src` application bundle | — | The production JavaScript bundle exceeds Vite's 500 kB minified-chunk warning threshold. Consider lazy-loading major views or splitting heavy dependencies, then verify the initial-load impact. | 10/10 |

No clearly unreferenced application modules were identified during the static
review. This is not a substitute for an unused-export/lint check.

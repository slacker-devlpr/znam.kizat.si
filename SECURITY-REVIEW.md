# Application review

Review date: 2026-10-20

## Scope

Reviewed the React source, authentication and application flows, API handlers,
database access, AI integrations, and Vite/Vercel configuration. The review was
static; production environment variables, Vercel project settings, and the
production database were not available.

The production build completed successfully. The earlier `npm audit
--omit=dev` check reported no production dependency vulnerabilities. No test or
lint script is defined in `package.json`.

## Findings

| # | Severity | File | Lines | Finding | Confidence |
|---|----------|------|-------|---------|------------|
| 1 | ⚪ LOW | `server/users.js` | 190-212 | Account enumeration through registration: a registered school email returns a distinct `409` response, while an unregistered one proceeds to code delivery. The endpoint is rate-limited, but still reveals whether a guessed address has an account. | 9/10 |
| 2 | 🟡 MEDIUM | `server/handle.js` | 255-258, 283-302, 451-460 | Failed Tutor or image-extraction generations still consume credits. Tutor charges and stores the user message before calling the model; extraction deducts credits before its provider call. Provider errors are returned without refunding the charge. | 9/10 |
| 3 | 🟡 MEDIUM | `src/App.jsx`; `src/landing/LandingPage.jsx` | 50-52; 149-159 | A password-reset link is only parsed by `LandingPage`, but an existing session causes `App` to render `AppShell` instead. Opening a reset link while signed in therefore does not show the reset form. | 9/10 |
| 4 | ⚪ LOW | `src/app/pages/TutorPage.jsx` | 77-86 | Failure to load chat history is silently discarded. Loading then ends with an empty `chats` list, making a network/API failure look like a user with no saved conversations. | 9/10 |
| 5 | ⚪ LOW | `src/app/content.js` | 1-2 | A source comment says sample decks live in `server/seed.js`, but that file is absent from the repository. The comment is stale and may mislead maintenance work. | 10/10 |

No high- or critical-severity vulnerability was confirmed. No other clearly
unreferenced application module was identified in the reviewed source.

## Recommended follow-up

- Make registration responses indistinguishable for existing and new email
  addresses, while preserving useful feedback through a neutral message.
- Refund or defer credit deduction when AI generation fails.
- Handle reset tokens at the app entry point, regardless of the current
  authentication state.
- Show an explicit retryable error when Tutor history cannot be loaded.
- Update the stale sample-data comment.

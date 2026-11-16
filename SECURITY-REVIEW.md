# Security review

## Findings

### 1. Concurrent token refill can overwrite a spend

- **Severity:** Medium
- **Confidence:** 8/10
- **Location:** `server/accounts/sessions.js`, `getUserWithTokens` (lines 74-83)
- **Category:** Data integrity

When a daily refill is due, `getUserWithTokens` reads the user's token balance,
calculates the refill, and then updates the row without a transaction or row
lock. If a token spend commits between that read and update, the refill can
write its stale balance and restore tokens that were just spent. The race
requires an authenticated account and a narrow overlap with a due refill; it
does not bypass authentication or expose another user's data.

**Recommendation:** Serialize refill calculation and persistence with token
spending, for example by locking the user row in a transaction before
recalculating and updating it. Apply equivalent serialization to any other
refill path.

## Reported delayed token update

The daily `+6` refill is lazy: it is calculated and persisted when a request
loads the account, such as login or `/me`, rather than by a scheduled update.
Therefore an idle account's database balance may not reflect a refill until
the next such request. This delayed visibility is a consistency behavior, not
by itself a vulnerability. Token spending is persisted immediately; the
concurrent stale-write race above is a separate issue.

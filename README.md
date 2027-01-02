# Reunio — The Lost & Found Detective

[![CI](https://github.com/Thrinad324/Reunio/actions/workflows/ci.yml/badge.svg)](https://github.com/Thrinad324/Reunio/actions/workflows/ci.yml)

Reunio is a campus lost-and-found app that reunites items with their owners. A finder **snaps a photo and Gemini names the item, its category, brand and colour**; a matching agent compares it with every open report; the owner proves ownership with **private clues only the true owner would know**; and the handoff closes with a **one-time pickup token** and a confirmation from the owner.

- **Live app (Vercel):** https://reunio-gamma.vercel.app
- **API / origin (Hatchable):** https://the-lost-found-xkve.hatchable.site

## How it works

```
 Report ──► AI photo identification ──► Matching agent ──► Reviewer agent ──► Both accept
 (lost/found)   (Gemini, consented)      (rules, 0–100)     (Gemini, borderline)       │
                                                                                         ▼
 Karma ◄── Owner confirms receipt ◄── Finder redeems token ◄── One-time token ◄── Ownership check
 (+25)                                  (hash only)               (72 h)            (2 of 3 hidden clues)
```

1. **Report.** Sign in with an email code, choose lost or found, and start with a photo. With consent, Gemini identifies the object (type, category, brand, model, colours, visible details) and fills empty fields. Nothing the user typed is overwritten.
2. **Match.** A queued **matching agent** (`lib/agents.js`) scores opposite-type reports on visual description, text with synonyms (AirPods ↔ earbuds, flask ↔ bottle), category, place and time window, then keeps up to three candidates above the threshold.
3. **Review.** Pairs near the threshold get a second opinion from a **Gemini reviewer agent** (`lib/review.js`), blended 60/40 with the rule score. It never sees hidden clues or user ids.
4. **Verify.** Both people accept. The owner answers three hidden details written by the finder; two of three must match (typo-tolerant). There are two attempts per match and a lockout across the found report.
5. **Return.** The owner creates a one-time 72-hour pickup token (only its SHA-256 hash is stored). The finder redeems it in person, the owner confirms receipt, and the finder earns 25 karma.

## AI photo identification

| Safeguard | Where |
| --- | --- |
| Three explicit consents (store photo, send to Gemini, "no ID/payment card") | `public/app.js`, `api/identify.js` |
| Sensitive categories and sensitive wording (passport, Aadhaar, ID or bank card, wallet) are blocked **before** the call | `lib/privacy.js`, `lib/report-rules.js` |
| If the model recognises a sensitive item, the answer is discarded | `api/identify.js` |
| Prompt ignores text, people and documents in the image; output is bounded and sanitised | `lib/vision.js` |
| Retries 503/429/timeouts with exponential backoff inside a 25 s budget, then a fallback model | `lib/vision.js` |
| Real JPG/PNG/WebP only (magic bytes), 5 MB cap, per-user and per-network rate limits | `lib/images.js`, `lib/security.js` |

## Testing

```bash
npm test               # 110 tests, Node 20+ built-in runner, no dependencies to install
npm run test:coverage  # line/branch/function coverage for lib/ and api/
```

GitHub Actions runs the suite on Node 20 and 22 for every push and pull request (`.github/workflows/ci.yml`).

The suite runs the **real** handlers and libraries. `tests/support/loader.mjs` maps Hatchable's `lib/…` imports and replaces the `hatchable` SDK with an in-memory stub (`tests/support/hatchable-stub.mjs`), so the database, Gemini, storage and email can be scripted per test.

| Suite | What it proves |
| --- | --- |
| `api-identify.test.mjs` | Photo identification end to end: works without choosing a category first, survives Gemini 503 bursts, three-consent gate, sensitive items blocked before and after the AI call, admin switch, 428 terms gate, CSRF (415/403), the trusted Vercel proxy, rate limits with hashed IPs, image validation, 412/502 errors |
| `vision.test.mjs` | Gemini client: retry with backoff, fallback model, retired-model switch, time budget, no retry on permanent errors, output sanitising and JSON parsing |
| `api-reports.test.mjs` | Report creation: private clues, reuse of the form AI description (no second Gemini call), save-time fallback, saving even when Gemini is down, consent/sensitive/personal-data rules for AI text, admin switch, sensitive titles hidden, validation and sign-in |
| `api-recovery.test.mjs` | Ownership verification (pass, fail, attempt limits, lockout, answers never stored or echoed), token minting and hashing, owner-only tokens, redeem and reuse, confirm receipt, match responses, opt-in emails |
| `matching.test.mjs` | Matching agent scores, synonyms, anti-gaming text check, time window, ranking from both sides |
| `verification.test.mjs` | Answer normalisation, Levenshtein tolerance, 2-of-3 rule, token entropy and hashing |
| `privacy-and-rules.test.mjs` | Sensitive-word inference, personal-data detection (email, phone, Aadhaar, card, PAN), report validation, private clues, AI gate order, image decoding, HTML escaping |
| `security-and-review.test.mjs` | CSRF guard and trusted origins, settings clamping, policy gate, terms acceptance, reviewer agent gating, blending and privacy |
| `frontend.test.mjs` | Every script and stylesheet a page loads exists, page scripts only use ids that exist, every control is labelled, images have alt text, no placeholder copy, the photo-first form, the Vercel rewrites, and `ui.js` escaping and error handling |

Several tests are regression tests for bugs found by testing with real photos and real browsers:

- About 40% of real photos failed on a single Gemini 503. These are now retried.
- Sensitive-word regexes were double-escaped and never matched.
- Place names with extra spaces were not merged, which weakened matching.
- The Vercel site loaded a `ui.js` that was missing from the repo.
- A cached sign-in page could send an outdated policy version, which trapped users in a loop of "accept the terms" errors (HTTP 428).

### Manual two-account walkthrough

1. **Finder:** report a found item. Add a photo and tick the three boxes; Gemini fills the name, category and description. Add three hidden clues.
2. **Owner (second account):** report the matching lost item with a similar place and time.
3. Open both dashboards and review the score breakdown (text, photo, location, time). Both accept.
4. **Owner:** answer the hidden clues (2 of 3), then create the pickup token.
5. **Finder:** redeem the token. **Owner:** confirm receipt. The case is now recovered and the finder has +25 karma.
6. **Negative paths:** wrong clues, a reused or expired token, a rejected match, an unauthenticated request, and a cross-origin POST.

## Architecture

```
public/       Static front end: index, dashboard, login, help, admin, privacy, terms
  3d/         Built 3D hero scene (generated from src/, committed because the hosts run no build)
  ui.js       Shared helpers: API client, accessible modal, toast, auth loader, escaping
  vercel.json Vercel config: rewrites /api and /__hatchable to Hatchable, security headers
src/          3D hero scene source: main (lazy entry), scene, scene/{desk,studio,choreography,assets}
api/          One file per endpoint (Hatchable functions), each declaring `access`
lib/          Shared modules: agents (matching), review (AI reviewer), vision (Gemini),
              verification, security (CSRF, limits, policy), privacy, report-rules, images, crypto
migrations/   Ordered PostgreSQL migrations: owner-scoped SECURITY DEFINER helpers, projections
tests/        node:test suites and the Hatchable stub
```

**Security and privacy.** Every mutation requires a JSON body and a same-origin or trusted-front-end `Origin`. Users can only read and write their own rows (enforced by the database). Cross-user actions go through SECURITY DEFINER functions that check ownership. Hidden clues never leave the database except for owner verification. Public listings show a generic title, broad area and blurred thumbnail. Full photos use 30-second signed URLs, and only the finder and the verified owner get them. IPs are stored as SHA-256 hashes. Users can export and delete their data.

**Accessibility.** The pages have a skip link, focus-trapped modals with inert background, labelled controls, live regions for status, `prefers-reduced-motion` and forced-colors support, and 44 px targets.

## Configuration (Hatchable project settings)

| Setting | Default | Purpose |
| --- | --- | --- |
| `gemini_model` / `gemini_fallback_model` | `gemini-3.5-flash-lite` / `gemini-3.1-flash-lite` | Vision and reviewer models |
| `photo_ai_enabled` | `true` | Admin kill switch for photo AI |
| `ai_match_review` | `true` | Gemini reviewer agent for borderline matches |
| `matching_threshold` / `matching_window_hours` | `50` / `336` | Matching agent |
| `sensitive_categories` | ID, wallet, cards, passport, Aadhaar, licence | Excluded from listings and AI |
| `trusted_origins` | `reunio-gamma.vercel.app` | Front ends allowed to send mutations |
| `identify_daily_limit`, `report_daily_limit`, … | `20`, `10`, … | Abuse limits |

## 3D hero scene

The home page hero is a three.js scene (a found backpack with its claim tag) moved by GSAP ScrollTrigger and Lenis. It loads after the page is usable. The original illustration stays for Save-Data, missing WebGL or a lost GPU context, and reduced motion gets a single still frame.

```bash
npm install          # only needed to change the scene; the app itself has no runtime dependencies
npm run dev:3d       # rebuild public/3d on save
npm run typecheck
npm run build:3d     # then commit public/3d with your change
```

To show a model instead of the built-in backpack, put a `.glb` (Draco supported) in `public/models/` and add `data-model="/models/item.glb"` next to `data-scene3d` in `public/index.html`. Rules for 3D work are in `.claude/skills/3d-motion/SKILL.md`.

## Deployment

- **Hatchable** hosts the API, database (migrations run in order), auth, storage and scheduled jobs (`hatchable.toml`).
- **Vercel** serves `public/` and proxies `/api/*` and `/__hatchable/*` to Hatchable, so sign-in and API calls are same-origin for the browser.

## Before a real launch

The Terms and Privacy pages are clearly labelled drafts. They need review by the project owner and a qualified advisor, along with approved retention periods and an encrypted backup destination. Scheduled backups and retention cleanup stay disabled until then.

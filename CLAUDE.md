# Reunio

Campus lost-and-found app. Hatchable hosts the API and PostgreSQL database; Vercel serves `public/` and proxies `/api/*`. Plain JavaScript (ES modules), no build step, no npm dependencies. `README.md` has the full architecture; read only the section you need.

## Where things are

- `api/`: one file per endpoint; each declares `access`
- `lib/`: shared logic (`agents.js` matching, `vision.js` Gemini, `security.js` CSRF and limits, `privacy.js` sensitive items)
- `public/`: front end; shared helpers in `ui.js`
- `migrations/`: ordered SQL; add a new numbered file rather than editing an existing one
- `tests/`: `node:test` suites with a stubbed Hatchable SDK

## Commands

- One suite: `node --import ./tests/support/register.mjs --test tests/<name>.test.mjs`
- All tests: `npm test`

## Save usage

- Keep replies short. Don't paste back whole files or repeat the diff.
- Search first, then read only the files or line ranges needed. Don't re-read unchanged files.
- Don't start subagents unless asked.
- While working, run only the relevant suite and trim long output. Run `npm test` once before committing code changes.
- Change only what was asked.
- When the user moves to an unrelated task, suggest `/clear`.

Saving usage never justifies skipping tests or the security and privacy checks.

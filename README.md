# Reunio

A responsive lost-and-found app built on Hatchable.

## User journey
1. Sign in using Hatchable email-code authentication.
2. Submit a lost or found report with a location and date.
3. A found report requires exactly three private details; lost-report clues are optional and never used to verify ownership.
4. A queued matcher compares the opposite report type using visual descriptions (when both are available), text/synonyms, category, location and time. It rejects self-matches and suggests up to three candidates above the configured threshold.
5. Both participants accept a suggestion. The lost-item owner answers three private questions derived only from the finder's found report. At least two of three must match; the owner gets two attempts.
6. The owner creates a one-time token valid for 72 hours. Only the finder can redeem it. The owner confirms receipt; only then is the case recovered and the finder earns 25 karma.

## Matching configuration
- Default threshold: 50.
- Default time window: 336 hours.
- Direction tolerance: a found report may precede the reported loss by at most 12 hours; it must otherwise fall within the 336-hour window.
- Visual/text/category/location/time weights when both reports have visual descriptions: 40/30/10/10/10.
- Without two visual descriptions, text/category/location/time are reweighted to 50/20/15/15.
- Synonym aliases include earbuds/AirPods, headphones/headset, smartphone/mobile, backpack/schoolbag, bottle/flask and charger/adapter.
- New reports enqueue matching immediately; an hourly scheduler is a fallback for queued work.

## Privacy and security
- Public found listings use a safe projection and do not return user IDs, original photo keys, full descriptions or hidden clues.
- Sensitive categories are excluded from public listings and Gemini photo processing.
- Photo storage requires consent; Gemini processing is a separate optional consent. Public thumbnails are blurred and restricted to eligible non-sensitive found items. Full photos are signed for the finder and verified owner only.
- Private clues are read through an owner-checked SECURITY DEFINER function. Match/token mutations use owner-scoped SECURITY DEFINER helpers rather than weakening table policies.
- Reports and AI-identification requests have per-user and IP limits. AI input is validated as a real JPG/PNG/WebP and capped at 5 MB decoded.
- Staff moderation is limited to invited Hatchable project administrators (admin access), not ordinary end-user accounts.
- Account deletion removes reports, photos and related app records via the platform user-deleting hook.

## Handoff
Configure an optional public handoff location and hours in Hatchable project settings. The Help page explains the handoff process.

## AI setup
The app uses Hatchable's Google AI provider and the configured Gemini model for visible-object descriptions. AI is optional. Text matching and report submission continue when AI is unavailable or the user declines AI consent.

## Routes
- Public: GET /api/stats, GET /api/reports, GET /api/locations, GET /api/help, GET /api/photos/:id/thumbnail
- User: POST/PUT/DELETE /api/reports, POST /api/identify, GET /api/my-reports, GET /api/matches, POST /api/matches/respond, POST /api/verify, POST /api/recovery, POST /api/redeem, POST /api/confirm-receipt, GET /api/notifications, POST /api/notifications/read, GET /api/karma, GET /api/photos/:id/full
- Admin collaborator: GET /api/admin/overview, POST/DELETE /api/admin/moderate
- Scheduler: POST /api/jobs/match-queue, POST /api/hooks/user-deleting

## Operations
The project is currently on Hatchable personal visibility. To let visitors see the public found-list without the platform sign-in wall, the owner must change project visibility in Hatchable Console settings. The in-app routes still enforce their own access rules.

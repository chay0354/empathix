# AGENTS.md — Empathix (read this first)

Guide for Cursor / AI coding agents and developers. It explains what the product does, how the code is organised, how to run it, and the rules to keep when changing it.

## 1. What the product is

Empathix is an AI coaching demo for managers. The manager:

1. Picks an **employee** (experienced / new / challenging / custom) and a **situation** (performance / workload / conflict / custom).
2. Reads a short **brief** and holds a 5–7 minute **voice conversation** with a simulated employee (can also type). The manager always opens.
3. Gets **feedback from a separate AI coach** — spoken and written: what worked, what to improve (with an exact quote), an alternative phrase, and one challenge.
4. Can open a **printable report**, the **full transcript**, **retry** the same conversation with the challenge, or open the **personal area** (history, replay recording, delete).

Languages: Hebrew (RTL), English, French. The whole session (employee, coach, report) follows the language chosen on the welcome screen.

## 2. Repository layout

```
empathix/
├── AGENTS.md              ← this file
├── README.md              ← quick start (Hebrew + English)
├── package.json           ← root scripts: setup / dev / build / start / typecheck (all run FRONT)
├── .cursor/rules/         ← Cursor project rules (overview, FRONT, server)
├── docs/TEST_PLAN.md      ← the 10 acceptance scenarios
├── supabase/schema.sql    ← users + usage tracking database (admin screen)
└── FRONT/                 ← the whole app: Next.js 15 + React 19 site + API (one Vercel project, port 3000)
    ├── app/               ← routes: / (main flow), /area (personal area), /admin-7q4x9k (admin), layout, globals.css
    ├── components/        ← one file per screen/part (see §4)
    ├── lib/               ← client logic: api, call (WebRTC), i18n, scenarios, storage, types, user, mock
    ├── pages/api/         ← [...path].ts: hands every /api/* request to the Express app in server/
    ├── server/            ← the API (server-side only, never imported by client components)
    │   ├── app.ts         ← Express app: JSON, rate limit, mounts routes
    │   ├── routes/        ← config, session (realtime), simli, coach, tts, track, admin
    │   └── lib/           ← env, prompts, scenarios, validate, mock, db, types
    ├── public/            ← logo.png, mark.png, avatars/ (optional portraits)
    └── middleware.ts      ← optional site password (DEMO_PASSWORD)
```

## 3. How it works (data flow)

```
Browser                                       /api/* (FRONT/server, Express)       OpenAI
───────                                       ──────────────────────────────       ──────
GET  /api/config  ───────────────────────────▶ { mock: true|false }
POST /api/realtime/session {setup} ──────────▶ builds employee prompt ──────────────▶ /v1/realtime/client_secrets
                                   ◀────────── { value: <2-min secret>, model }
WebRTC (mic audio + data channel) ─────────────────────────────────────────────────▶ /v1/realtime/calls
   ◀── employee voice + events (transcripts, speaking, end_conversation) ───────────
POST /api/coach {setup, transcript} ─────────▶ coach prompt + JSON schema ─────────▶ /v1/chat/completions
                                   ◀────────── feedback (quotes verified)
POST /api/tts {text, lang} ──────────────────▶ ─────────────────────────────────────▶ /v1/audio/speech
                                   ◀────────── audio/mpeg (coach voice)
localStorage + IndexedDB ◀── reports, transcripts, recordings (never sent to the server)
```

Key points:
- The site and the API are **one Next.js app / one Vercel project**. The API is Express in `FRONT/server/`, served at `/api/*` via `pages/api/[...path].ts` (same origin, no CORS).
- The **OpenAI API key lives only on the server** (`FRONT/server`, env vars). The browser gets a 2-minute client secret and talks to OpenAI Realtime directly over WebRTC, so call audio does not pass through the server.
- **Mock mode**: if `OPENAI_API_KEY` is empty, the API returns `{mock:true}` and the site runs a scripted employee (typed turns + browser speech) with sample feedback. Use it to work on UI without cost.
- **Grounding guard** (`FRONT/server/lib/prompts.ts → verifyQuote`): any quote the coach returns that does not literally appear in a manager turn is set to `null`. Never remove this.

## 4. Where things are

### FRONT
| File | Role |
| --- | --- |
| `components/App.tsx` | The flow state machine: `welcome → setup → brief → call → preparing → feedback ↔ report / transcript`. Saves sessions, calls the coach, handles retry. |
| `components/Welcome.tsx` | Title, subtitle, start button, "how it works", language switch (in `TopBar`). |
| `components/SetupScreen.tsx` | Employee tiles + situation rows + optional custom text fields. |
| `components/Brief.tsx` | Situation, goal, challenge (on retry), recording notice + opt-out. |
| `components/CallScreen.tsx` | Call UI: timer, avatar, controls (camera, mic, end, keyboard), typing bar, soft close at 6:30, hard stop at 9:00, errors. |
| `components/FeedbackScreen.tsx` | Coach avatar + voice (TTS, falls back to browser speech), 3 feedback rows, actions, links. |
| `components/ReportView.tsx` | `ReportView` (printable report) and `TranscriptView`. Print uses `window.print()` + print CSS. |
| `components/PersonalArea.tsx` | `/area`: list, open report/transcript, replay recording, delete with inline confirm. |
| `components/Avatar.tsx` | Avatar placeholder (pulses with voice). Loads `/avatars/<id>.jpg` if present. |
| `components/LangProvider.tsx` | Language context; sets `<html lang dir>`. |
| `lib/call.ts` | `RealtimeCall` (WebRTC to OpenAI, transcript ordering, recording via MediaRecorder, voice level) and `MockCall`. |
| `lib/api.ts` | `api(path)` → same-origin `/api/...` (or `NEXT_PUBLIC_API_URL + path` if set). All API calls go through it. |
| `lib/user.ts` | Anonymous user id of this browser (no sign-up) and fire-and-forget usage tracking. |
| `components/AdminPanel.tsx` | Admin screen at `/admin-7q4x9k` (password checked server-side). |
| `lib/i18n.ts` | **All UI strings** for he / en / fr. Add a key to all three languages. |
| `lib/scenarios.ts` | Employee names per language, situation briefs shown to the user. |
| `lib/storage.ts` | Personal area storage (localStorage for records, IndexedDB for audio). |
| `lib/types.ts` | Shared types (`Setup`, `Turn`, `Feedback`, `SessionRecord`). |
| `app/globals.css` | Design tokens (CSS variables) + all component classes (`ex-*`). |

### API (`FRONT/server/`)
| File | Role |
| --- | --- |
| `app.ts` | Express app, rate limit, routes, `/api/health`. Mounted by `pages/api/[...path].ts`. |
| `routes/config.ts` | `GET /api/config` → `{ mock }`. |
| `routes/session.ts` | `POST /api/realtime/session` → realtime client secret (employee prompt, voice, transcription, `end_conversation` tool). |
| `routes/coach.ts` | `POST /api/coach` → structured feedback (JSON schema), quote verification, limited flag. |
| `routes/tts.ts` | `POST /api/tts` → coach voice mp3 (404 in mock mode). |
| `lib/prompts.ts` | **Employee prompt**, **coach prompt**, feedback JSON schema, `verifyQuote`. Product behaviour lives here. |
| `lib/scenarios.ts` | Employee profiles + voices, internal situation descriptions, names. |
| `lib/validate.ts` | Validation/clamping of everything coming from the browser. |
| `lib/env.ts` | Env config (models, rate limit, Supabase). |
| `routes/track.ts` / `routes/admin.ts` / `lib/db.ts` | Registration + usage events, admin stats, Supabase RPC client (see §8a). |
| `lib/mock.ts` | Sample feedback for mock mode. |

`FRONT/lib/types.ts` and `FRONT/server/lib/types.ts` **must stay identical**. If you change one, copy it to the other.

## 5. Run locally

Requirements: Node.js 20+ and npm. For the real voice demo: an OpenAI API key with billing.

```bash
# from the repo root
npm run setup                          # installs FRONT
cp FRONT/.env.example FRONT/.env.local # set OPENAI_API_KEY (leave empty for mock mode)
npm run dev                            # site + API on :3000
```

Open http://localhost:3000. Check the API at http://localhost:3000/api/health.

Checks before committing: `npm run typecheck` and `npm run build`.

Microphone needs HTTPS or localhost. Chrome is the reference browser.

## 6. Environment variables

**FRONT/.env.local** (locally) / Vercel project env vars (production)
| Var | Default | Meaning |
| --- | --- | --- |
| `OPENAI_API_KEY` | — | Empty = mock mode. |
| `REALTIME_MODEL` | gpt-realtime | Voice model for the employee. |
| `REALTIME_TRANSCRIBE_MODEL` | gpt-4o-mini-transcribe | Live transcription. |
| `COACH_MODEL` | gpt-4.1 | Coach feedback model (must support JSON schema output). |
| `TTS_MODEL` / `TTS_VOICE` | gpt-4o-mini-tts / marin | Coach voice. |
| `RATE_LIMIT_PER_MIN` | 30 | Requests per IP per minute on `/api/*`. |
| `SIMLI_API_KEY` | — | Video avatars; empty = voice call with portrait placeholder. |
| `SUPABASE_URL` / `SUPABASE_KEY` | project `empathix` | Users + usage tracking. Defaults are built in (publishable key). |
| `DEMO_PASSWORD` | — | Optional site-wide password (basic auth). |
| `NEXT_PUBLIC_API_URL` | — (same origin) | Only if the API is served from another host. |

## 7. Deploy

- **Vercel**, one project: root directory `FRONT`, framework Next.js. Set the env vars above (at least `OPENAI_API_KEY`, `SIMLI_API_KEY`). Deploys from GitHub `main`.
- It must be served over HTTPS for the microphone to work.

## 8. Rules to keep (from the founder's specs)

Product:
- The **manager opens** the conversation; the employee never speaks first.
- Employee: starts slightly defensive, reveals information gradually, never coaches, never breaks character, ends naturally via `end_conversation`.
- Coach: no scores, grades, personality labels, diagnoses or theory names. Quotes must be **exact** (keep `verifyQuote`). Outcome only if it really happened. Short / early-ended conversations are marked limited.
- Exactly **three** feedback rows: what worked, what to improve, recommendation to continue.
- Feedback actions are exactly: "Practise the same conversation again" (primary) and "Practise a different situation". No step bar at the top of screens.
- Recording: notice before every call, opt-out, delete from the personal area.

UI / code:
- Use design tokens from `app/globals.css` (`var(--blue-500)`, `var(--space-4)`, …). No new colours, no gradients, one primary button per screen.
- Use logical CSS (`margin-inline-start`, `inset-inline-end`) so RTL works. Test Hebrew after every UI change.
- Every UI string goes in `lib/i18n.ts` in **all three** languages.
- Never put the OpenAI key or prompts in client code. New AI calls go through a route in `FRONT/server/routes/`.
- Validate all browser input on the server (`FRONT/server/lib/validate.ts`).

## 8a. Users, usage tracking and admin screen

- **No sign-up**: each browser gets an anonymous user id on its first visit (`lib/user.ts` → `POST /api/track/visitor`), kept in localStorage. The admin screen shows users as "User #n".
- **Tracking**: FRONT sends metadata-only events (`visit`, `sim_start`, `sim_end`, `feedback`: scenario, language, duration, how it ended) to `POST /api/track/*` (`FRONT/server/routes/track.ts`). Never transcripts or recordings.
- **Database**: Supabase project `empathix` (`supabase/schema.sql`). Tables have RLS with no policies; the server calls only three SECURITY DEFINER functions (`track_visitor`, `track_event`, `admin_data`) with the publishable key (`FRONT/server/lib/db.ts`).
- **Admin screen**: `/admin-7q4x9k` (not linked anywhere, `noindex`). The password is checked inside the database against a bcrypt hash (`admin_config`); failed attempts are throttled. Stats are computed in `FRONT/server/routes/admin.ts`.

## 9. Known limitations / next steps

- Personal area and recordings are **browser-local** (no accounts). Accounts + server storage ("option G") is a separate, unapproved scope.
- Avatars are placeholders; add portraits in `FRONT/public/avatars/` or integrate a video-avatar provider in `components/Avatar.tsx`.
- Report "save" is print-to-PDF; a server-generated PDF can be added as a server route if required.
- The logo is a low-res capture from the mockup; replace `FRONT/public/logo.png` and `mark.png` with the vector originals.
- Rate limiting is in-memory (one instance only).

## 10. Testing

Run the 10 scenarios in `docs/TEST_PLAN.md` in live mode (with a key) in all three languages before every demo.

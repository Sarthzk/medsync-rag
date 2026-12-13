# MedSync

MedSync is a full-stack healthcare AI app that helps users upload medical reports, organize their records, and ask questions about their own health data using retrieval-augmented generation.

Website: [Visit the live app](https://medsync-iota.vercel.app/)

## What it does

- Sign up, log in, reset your password, edit your profile, and delete your account with all its data
- Upload medical reports (PDF, PNG, JPG, or HEIC photos converted in the browser)
- Extract structured report data (patient, date, type, diagnoses, medications, lab values)
- Chat about your own reports: answers stream in, cite the source files, and get an automated faithfulness check
- Log vitals (heart rate, sleep, steps), browse your report vault, and export a health summary as PDF

## Tech Stack

- Frontend: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS
- Backend: Next.js route handlers (TypeScript) on Vercel; no separate server
- AI / RAG: Vercel AI SDK 7 with OpenAI (`gpt-4o-mini` for chat and extraction, `text-embedding-3-small` for embeddings), HyDE query rewriting, metadata filters
- Data: Supabase: Auth, Postgres + pgvector (HNSW index) for report chunks, private Storage for uploaded files
- Delivery: GitHub Actions CI (typecheck, lint, unit tests, build), Vercel hosting

## How it works

1. A signed-in user uploads a report in the Vault; the browser stores it in their private Supabase Storage folder.
2. The app downloads it in the background, extracts structured data (text PDFs by reading their text, photos and scanned PDFs with a vision model), and reuses the result for identical files.
3. The report is split into chunks, embedded, and stored in pgvector — tagged with the user's id.
4. Chat retrieves only that user's most relevant chunks and answers from them, citing sources.

## Run it locally

```bash
cd frontend
cp .env.example .env.local   # Supabase URL + keys, OPENAI_API_KEY
npm install
npm run dev                  # http://localhost:3000
```

Apply the SQL files in `supabase/migrations/` (in order) to your Supabase project. In Supabase set Authentication → Providers → Email on, and keep a CAPTCHA enabled under Attack Protection because signup is open. Deploy by importing the repo into Vercel with root directory `frontend` and the same environment variables.

## Medicine reminders

Pick times for each medicine on the Medications page. A Supabase `pg_cron` job calls `/api/cron/reminders` every 5 minutes; each due slot is claimed once (`claim_due_reminders`) and sent as a web push to the user's devices, or by email (Brevo) when no push got through. Email is capped at 250 a day to stay under Brevo's free 300, and every email has an opt-out link.

One-time setup after deploying:

1. Set `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CRON_SECRET` and `NEXT_PUBLIC_APP_URL` on Vercel (see `frontend/.env.example`). Add `BREVO_API_KEY` and `BREVO_SENDER_EMAIL` for the email fallback.
2. Run `supabase/reminders-schedule.sql` in the Supabase SQL editor (fill in the app URL and the same `CRON_SECRET`).

On iPhone, push works only after the app is added to the Home Screen.

## Limits, safety and when to upgrade

Built to run on free tiers and to grow by changing settings, not code.

- **Spend cap:** each user gets 30 questions and 5 uploads a day, and the whole app shares a daily budget (default 2000 questions, 200 uploads; set `GLOBAL_DAILY_CHAT` / `GLOBAL_DAILY_INGEST`). Past it, users see a "very busy today" message and the OpenAI key stops being spent. Also set a monthly hard limit on the OpenAI key itself.
- **Bots:** signup is open, so turn on CAPTCHA: create a Cloudflare Turnstile widget, set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` on Vercel, and add the secret in Supabase (Authentication, Attack Protection). The forms ask for the check only when the site key is set.
- **Search:** answers search only the asking user's own chunks, exactly, so results stay correct no matter how many users there are. Fine up to roughly 50k chunks per user.
- **Headers:** a Content-Security-Policy, HSTS, frame blocking and a locked-down Permissions-Policy are sent on every page (`frontend/next.config.ts`).
- **Uptime:** point a free monitor (for example UptimeRobot) at `/api/health`; it answers 200 only when the database is reachable.

| Free-tier ceiling | What happens | Upgrade when |
| --- | --- | --- |
| Supabase 500 MB database | writes fail when full | database passes about 400 MB (mostly report text and chunks) |
| Supabase 1 GB storage | uploads fail when full | storage passes about 800 MB |
| Supabase 50k monthly active users | signups blocked | about 40k monthly users |
| Supabase pauses after 7 idle days | app goes down | the daily keep-alive covers this; a paid plan removes it |
| Vercel Hobby functions (5 min, shared limits) | very large PDFs can time out | uploads regularly take over 2 minutes: move ingest to a queue (Vercel Queues) |
| Brevo 300 emails a day | reminder emails stop | email reminders approach 250 a day (the app stops at 250) |
| OpenAI spend | daily budget refuses new questions | you raise the budget on purpose |

Not built: browser end-to-end tests (Playwright) and a k6 load test. The `npm run smoke` script covers the main flows against the real database, but nothing here has been load tested.

## Security and limits

- Row Level Security on every table; route handlers query as the signed-in user, and the service-role key is used only for account deletion.
- Storage rules limit each user to their own folder; deleting a report removes the file before the database row.
- Daily per-user limits (30 questions, 5 uploads) are enforced in a database function.

## Tests

```bash
cd frontend
npm test            # unit tests
npm run smoke       # end-to-end check against real Supabase + OpenAI (set SMOKE_URL for a deployed site)
```

## Disclaimer

MedSync is a personal project for report-based Q&A. It is not a medical device, gives no medical advice or diagnosis, and is not HIPAA-compliant. Always confirm facts against your original reports and ask a clinician about health decisions.

# MedSync

MedSync is a full-stack healthcare AI app that helps users upload medical reports, organize their records, and ask questions about their own health data using retrieval-augmented generation.

Website: [Visit the live app](https://medsync-iota.vercel.app/)

## What it does

- Upload medical reports in PDF or image format
- Extract structured report data from documents
- Search uploaded reports with semantic retrieval
- Chat with the system about your own medical records
- View supporting sources and report summaries

## Tech Stack

- Frontend: Next.js, React, TypeScript, Tailwind CSS
- Backend: Next.js route handlers (TypeScript) on Vercel; no separate server
- AI / RAG: Vercel AI SDK with OpenAI (extraction, HyDE retrieval, faithfulness check)
- Data: Supabase — Auth, Postgres + pgvector for report chunks, Storage for uploaded files

## How it works

1. A signed-in user uploads a report in the Vault; the browser stores it in their private Supabase Storage folder.
2. The app downloads it in the background, extracts structured data (text PDFs directly, scans/images via vision), and caches the result.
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

## Notes

- The project is designed for personal health records and report-based Q&A.
- One Next.js app in `frontend/`; copy `frontend/.env.example` to `frontend/.env.local` for local development.
- For local development, use the setup instructions in the repository files.
- Work in progress rn

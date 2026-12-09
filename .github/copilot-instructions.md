# Project Context: qgstore-app
- B2B lead generation web app for trade show exhibitor leads.
- Stack: React + TypeScript (`src/App.tsx`), Node.js (`server.ts` / `server.js`), Supabase (`extracted_leads` table), deployed on Hostinger.
- LLM Providers: Multi-provider pool using Gemini, Groq, and Mistral only.
- Rules:
  - Preserve existing working features; avoid breaking changes.
  - Never run `npm audit fix --force`. Use `package.json` `overrides` for transitive dependencies.
  - Always verify the build passes after edits.
  - Keep responses concise and actionable.

  ## Digital Office Status
  - At the start of a major task, call `node scripts/office-ping.mjs "<Agent Name>" working "<Short task description>"`. On success, call `node scripts/office-ping.mjs "<Agent Name>" done "<Brief result>"`; on failure, call it with `error` and a brief reason.
  - Use only the configured agent names: `App Builder`, `Scraper & API`, `Security & Deploy`, `UI & 3D Designer`, `AI Architect & Scout`, `Booking & Ops Agent`, `Pricing & Hotel Analyst`, or `Client Closer & Follow-Up`.

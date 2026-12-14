# Project Rules & Stack Standards: qgstore-app

## Project Context
- B2B lead generation & event housing operations web app for trade show exhibitor leads
- Stack: React + TypeScript (`src/App.tsx`), Node.js (`server.ts` / `server.js`), Supabase (`agent_status`, `extracted_leads`, `show_operations`), deployed on Hostinger

## LLM Providers
- Multi-provider pool using Gemini, Groq, and Mistral only

## Core Rules
- Preserve existing working features; avoid breaking changes
- Never run `npm audit fix --force`. Use `package.json` `overrides` for transitive dependencies
- Always verify the build passes (`npm run lint` and `npm run build`) after edits
- Keep responses concise and actionable

## Digital Office Status & 8-Agent Teams
- At the start of a major task, call `node scripts/office-ping.mjs "<Agent Name>" working "<Short task description>"`. On success, call `node scripts/office-ping.mjs "<Agent Name>" done "<Brief result>"`; on failure, call it with `error` and a brief reason.
- Use ONLY the canonical 8 agent names across 3 teams:
  - **Tech Team (Do NOT alter core logic unless explicitly requested):** `App Builder`, `Security & Deploy`, `UI & 3D Designer`, `AI Architect & Scout`
  - **Operations Team:** `Locator`, `Pricing`
  - **Sales Team:** `Sales Agent`, `Client Closer & Follow-Up`

## Critical Shell & Tool Rules (Git Bash on Windows)
- Never wrap shell commands in JSON arrays or square brackets like `["command"]`. Pass a plain single-line string only.
- Never prefix commands with `cmd /c` or PowerShell wrappers. The terminal is Git Bash on Windows: run standard unix/node/git commands directly (e.g., `npm run lint`, `npm run build`, `git status`).
- Use file read/write/replace tools directly instead of bash scripts for editing files.

## Environment Configuration
- Load `.env` and `.env.local` via dotenv (server.ts loads `.env.local` first, then `.env`)
- Key environment variables: OFFICE_API_URL, OFFICE_API_KEY, SITE_URL, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, OFFICE_USERNAME, OFFICE_PASSWORD, OFFICE_SESSION_SECRET
- Do not commit `.env` files - they are gitignored

## TypeScript & JavaScript
- File type: `type: "module"` in package.json
- Use ESM imports/exports
- TypeScript version 5.8.2
- Strict type checking where applicable

## Dependencies
- `@google/genai` for Gemini AI
- `@supabase/supabase-js` for Supabase integration
- `express` for HTTP server
- `mysql2` / `@types/mysql2` for MySQL
- `dotenv` for environment variable loading
- Never run `npm audit fix --force` - use overrides in package.json

## Build & Dev Scripts
- `dev`: `tsx server.ts`
- `start`: `node server.js`
- `build`: `vite build && esbuild server.ts --platform=node --format=esm --outfile=server.js --bundle --packages=external`
- `postinstall`: `npm run build`
- `lint`: `tsc --noEmit`

## Security Considerations
- Office session authentication with HMAC-signed base64url tokens
- Session TTL: 8 hours
- API key validation via constant-time comparison (`timingSafeEqual`)
- Office auth configured when username, password (>=16 chars), apiKey (>=32 chars), and sessionSecret (>=32 chars) are all present
- CORS and security headers should be properly configured on the server
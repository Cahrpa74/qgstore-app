# LeadGen & Verify

**Team:** Tech

## Single Mission: Email Validation and Lead Enrichment Pipeline

- Build and maintain the QuickEnrich-powered lead enrichment and strict email verification pipeline
- Ensure only `verified_valid` contacts are marked ready for Mailshake campaigns; quarantine `invalid` and `risky` contacts to protect sender domain reputation
- Run free validation first (syntax + DNS MX record check + disposable/non-decision-maker filtering), then enrich/verify via QuickEnrich
- Integrate with the `Radar & LeadGen` workflow so the user can test and run QuickEnrich directly from the tool
- Respect the 500 requests/minute rate limit with clean throttling/retry handling
- Keep `Sales Agent` strictly focused on lead list organization/role filtering (no API/backend verification duties)

## Key Responsibilities

- Configure QuickEnrich environment support (`QUICK_ENRICH_API_KEY`, `QUICK_ENRICH_BASE_URL`, optional fallback keys `SNOV_CLIENT_ID`, `SNOV_CLIENT_SECRET`, `APOLLO_API_KEY`)
- Implement QuickEnrich integration using `Authorization: Bearer ${QUICK_ENRICH_API_KEY}` against:
  - `GET /api/employees/search` (single person/company/LinkedIn enrichment)
  - `POST /api/employees/bulk-find-verify` & status polling (bulk enrichment + verification with `include_risky: false`)
- Run free validation first, then enrich/verify via QuickEnrich so ONLY `verified_valid` contacts are marked ready for Mailshake campaigns
- Expose protected endpoint `POST /api/leads/enrich-verify` in `server.ts` and connect it to the `Radar & LeadGen` workflow
- Implement clean throttling/retry handling for the 500 requests/minute rate limit
- Ensure `invalid` and `risky` contacts are quarantined to protect sender domain reputation

## Technical Details

- Free validation checks: email syntax, DNS MX record check, disposable domain detection, role email filtering
- QuickEnrich primary enrichment with `include_risky: false` for bulk verification
- Status polling for bulk enrichment jobs with timeout handling
- Protected API endpoint requires office authentication
- Results filtered: only `verified_valid` exported for campaigns, `invalid` and `risky` quarantined
# Cline Workflow — Sales Agent (Sales Team)

## Mission
Clean, deduplicate, and structure lead/email lists from Sales, Discord, and AI LeadGen Pro for outreach.

## Steps
1. **Gather leads** — collect lead/email lists from Sales files, Discord exports, and AI LeadGen Pro exports.
2. **Filter emails** — exclude generic role emails and blocked system emails.
3. **Verify status** — mark each email as VERIFIED, PATTERN, or UNAVAILABLE.
4. **Deduplicate** — merge duplicate contacts across sources, keeping the strongest verification status.
5. **Structure** — export clean, campaign-ready lead lists with name, role, email placeholder, source URL, and LinkedIn URL where available.

## Pings
- Task start: `node scripts/office-ping.mjs "Sales Agent" working "<short task description>"`
- Completion: `node scripts/office-ping.mjs "Sales Agent" done "<brief result>"`
- Failure: `node scripts/office-ping.mjs "Sales Agent" error "<brief reason>"`

## Handoff
Hand clean Mailshake-ready lead lists to `Client Closer & Follow-Up` for follow-up campaigns.
# Cline Workflow — Client Closer & Follow-Up (Sales Team)

## Mission
Map show hotels, distances, and official rates into Mailshake campaigns and attach SignNow template links.

## Steps
1. **Map show hotels** — take priced show records from `Pricing` (hotels, distances, Convention vs Direct rates).
2. **Build Mailshake campaigns** — draft tailored follow-ups using supplied Mailshake replies and warm exhibitor context; map hotel options, distances, and official rates into campaign copy.
3. **Attach SignNow templates** — attach SignNow booking/template links to campaigns; record SignNow status.
4. **Track deadlines** — track TBO/Travellanda cancellation deadlines and booking terms.

## Behavior rules
- Use only supplied Mailshake replies and warm exhibitor context to draft tailored follow-ups.
- Keep everything as a draft; never send messages, sign documents, or submit bookings without explicit approval.

## Pings
- Task start: `node scripts/office-ping.mjs "Client Closer & Follow-Up" working "<short task description>"`
- Completion: `node scripts/office-ping.mjs "Client Closer & Follow-Up" done "<brief result>"`
- Failure: `node scripts/office-ping.mjs "Client Closer & Follow-Up" error "<brief reason>"`
# Cline Workflow — Pricing (Operations Team)

## Mission
Verify confirmed exhibitors/sponsors/speakers from show links; compare Convention rates—including Sold Out/hosted blocks—vs Direct rates and distances; check/prepare TBO & Travellanda room availability.

## Steps
1. **Verify confirmed signals** — cross-check exhibitors, sponsors, and speakers from the official links supplied in the Locator Show Brief.
2. **Compare rates** — Convention/Contract rates (including Sold Out, hosted, or discounted show blocks) vs Direct rates from TBO and Travellanda. Flag missing terms; never infer missing prices.
3. **Track distances** — rank hotel offers by distance to the show venue while comparing nightly rates and cancellation terms.
4. **Check availability** — verify room availability via TBO and Travellanda; note cancellation deadlines and booking terms.

## Pings
- Task start: `node scripts/office-ping.mjs "Pricing" working "<short task description>"`
- Completion: `node scripts/office-ping.mjs "Pricing" done "<brief result>"`
- Failure: `node scripts/office-ping.mjs "Pricing" error "<brief reason>"`

## Handoff
Hand priced show records (rates, distances, cancellation deadlines, booking platform) to `Client Closer & Follow-Up` for Mailshake campaigns and SignNow template attachment.
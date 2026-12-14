#!/usr/bin/env node
// Cline TaskStart hook — reminds the model of the 8-agent team split and plain bash syntax rules.
// Compatible with Git Bash / Node on Windows. Run at the start of any Cline task.

const TEAMS = {
  Tech: ['App Builder', 'Security & Deploy', 'UI & 3D Designer', 'AI Architect & Scout'],
  Operations: ['Locator', 'Pricing'],
  Sales: ['Sales Agent', 'Client Closer & Follow-Up'],
};

const RULES = [
  '8-Agent team split (protect Tech team core logic — do NOT alter unless explicitly requested):',
  ...Object.entries(TEAMS).map(([team, agents]) => `  - ${team}: ${agents.join(', ')}`),
  '',
  'Critical shell & tool rules (Git Bash on Windows):',
  '  - Never wrap shell commands in JSON arrays or square brackets like ["command"]. Pass a plain single-line string only.',
  '  - Never prefix commands with `cmd /c` or PowerShell wrappers. Run standard unix/node/git commands directly.',
  '  - Use file read/write/replace tools instead of bash scripts for editing files.',
  '  - Canonical agent names only for office-ping: App Builder, Security & Deploy, UI & 3D Designer, AI Architect & Scout, Locator, Pricing, Sales Agent, Client Closer & Follow-Up.',
  '  - Legacy names are retired: Booking & Ops Agent, Pricing & Hotel Analyst, Scraper & API.',
  '',
  'Office ping format: node scripts/office-ping.mjs "<Agent Name>" "<working|idle|done|error>" "<Short task description>"',
  '',
  'Always verify the build passes (`npm run lint` and `npm run build`) after edits.',
];

console.log(RULES.join('\n'));
process.exit(0);
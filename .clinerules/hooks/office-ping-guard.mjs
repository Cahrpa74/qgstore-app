#!/usr/bin/env node
// Cline PreToolUse / PostToolUse validation hook.
// Blocks legacy agent names from being re-introduced in office-ping commands.
// Compatible with Git Bash / Node on Windows.
//
// Usage: node .clinerules/hooks/office-ping-guard.mjs "<command string>"
// Exits 0 if allowed, exits 1 with an error message if a legacy agent name is detected.

const LEGACY_NAMES = [
  'Booking & Ops Agent',
  'Pricing & Hotel Analyst',
  'Scraper & API',
];

const command = process.argv.slice(2).join(' ');

const hit = LEGACY_NAMES.find((name) => command.includes(name));
if (hit) {
  console.error(`[office-ping-guard] BLOCKED: legacy agent name "${hit}" is retired.`);
  console.error('Use only canonical agent names: App Builder, Security & Deploy, UI & 3D Designer, AI Architect & Scout, Locator, Pricing, Sales Agent, Client Closer & Follow-Up.');
  process.exit(1);
}

process.exit(0);
#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const defaultApiUrl = 'http://127.0.0.1:3000/api/agent-status';
const allowedAgents = new Set([
  'App Builder',
  'Scraper & API',
  'Security & Deploy',
  'UI & 3D Designer',
  'AI Architect & Scout',
  'Booking & Ops Agent',
  'Pricing & Hotel Analyst',
  'Client Closer & Follow-Up',
]);
const allowedStatuses = new Set(['working', 'idle', 'done', 'error']);

async function loadEnvFile() {
  try {
    const content = await readFile(resolve(projectRoot, '.env'), 'utf8');
    const values = {};

    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;

      const separator = trimmed.indexOf('=');
      if (separator < 1) continue;

      const key = trimmed.slice(0, separator).trim();
      let value = trimmed.slice(separator + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      values[key] = value;
    }

    return values;
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

function isConnectionRefused(error) {
  const pending = [error];
  const seen = new Set();

  while (pending.length) {
    const current = pending.pop();
    if (!current || typeof current !== 'object' || seen.has(current)) continue;
    seen.add(current);
    if (current.code === 'ECONNREFUSED') return true;
    if (current.cause) pending.push(current.cause);
    if (Array.isArray(current.errors)) pending.push(...current.errors);
  }

  return false;
}

function isLoopback(hostname) {
  return ['localhost', '127.0.0.1', '::1', '[::1]'].includes(hostname.toLowerCase());
}

async function main() {
  const [agentName, status, currentTask, ...extraArgs] = process.argv.slice(2);
  if (
    extraArgs.length ||
    !allowedAgents.has(agentName) ||
    !allowedStatuses.has(status) ||
    !currentTask?.trim() ||
    currentTask.length > 500
  ) {
    throw new Error(
      'Usage: node scripts/office-ping.mjs "<Agent Name>" "<working|idle|done|error>" "<Short task description>"',
    );
  }

  const fileEnv = await loadEnvFile();
  const apiKey = (process.env.OFFICE_API_KEY ?? fileEnv.OFFICE_API_KEY ?? '').trim();
  const apiUrl = (process.env.OFFICE_API_URL ?? fileEnv.OFFICE_API_URL ?? '').trim() || defaultApiUrl;

  const endpoint = new URL(apiUrl);
  if (!['http:', 'https:'].includes(endpoint.protocol)) {
    throw new Error('OFFICE_API_URL must use HTTP or HTTPS.');
  }

  if (!apiKey) {
    if (!isLoopback(endpoint.hostname)) throw new Error('OFFICE_API_KEY is required.');
    try {
      const response = await fetch(endpoint, { signal: AbortSignal.timeout(5000) });
      await response.body?.cancel();
    } catch (error) {
      if (isConnectionRefused(error)) return;
      throw new Error(`Unable to check the local Office server: ${error.message}`);
    }
    throw new Error('OFFICE_API_KEY is required.');
  }

  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-office-key': apiKey,
      },
      body: JSON.stringify({
        agent_name: agentName,
        status,
        current_task: currentTask.trim(),
      }),
      signal: AbortSignal.timeout(5000),
    });
  } catch (error) {
    if (isLoopback(endpoint.hostname) && isConnectionRefused(error)) return;
    throw new Error(`Unable to send Office status: ${error.message}`);
  }

  await response.text();
  if (!response.ok) {
    throw new Error(`Office status update was rejected (HTTP ${response.status}).`);
  }
}

main().catch((error) => {
  console.error(`[Office Ping] ${error.message}`);
  process.exitCode = 1;
});

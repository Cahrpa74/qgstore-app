#!/usr/bin/env node
import { open, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const defaultApiUrl = 'http://127.0.0.1:3000/api/agent-status';
const defaultSiteUrl = 'https://qgstore.shop';
const loopIntervalMs = 15 * 60 * 1000;
const requestTimeoutMs = 20000;
const siteAttempts = 3;
const userAgent = 'QGStore-Security-Watchdog/1.0 (+https://qgstore.shop)';
const checkedHeaders = [
  'x-frame-options',
  'x-content-type-options',
  'strict-transport-security',
];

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

function getSetting(name, fileEnv) {
  return (process.env[name] ?? fileEnv[name] ?? '').trim();
}

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);
  try {
    return await fetch(url, {
      ...options,
      headers: { 'User-Agent': userAgent, Accept: '*/*', ...(options.headers || {}) },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

async function postStatus(apiUrl, apiKey, status, currentTask) {
  if (!apiKey) {
    console.warn('[Watchdog] OFFICE_API_KEY not set; skipping status post.');
    return;
  }

  const response = await fetchWithTimeout(apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-office-key': apiKey,
    },
    body: JSON.stringify({
      agent_name: 'Security & Deploy',
      status,
      current_task: currentTask.slice(0, 500),
    }),
  });

  await response.text();
  if (!response.ok) {
    throw new Error(`Office status update was rejected (HTTP ${response.status}).`);
  }
}

async function checkSite(siteUrl) {
  let result;
  for (let attempt = 1; attempt <= siteAttempts; attempt += 1) {
    result = await checkSiteOnce(siteUrl);
    if (result.statusCode !== null && result.statusCode < 500) return result;
    if (attempt < siteAttempts) {
      console.error(`[Watchdog] Attempt ${attempt}/${siteAttempts} failed (${result.error || `HTTP ${result.statusCode}`}); retrying.`);
      await new Promise((resolveDelay) => setTimeout(resolveDelay, attempt * 3000));
    }
  }
  return result;
}

async function checkSiteOnce(siteUrl) {
  const startedAt = performance.now();
  try {
    const response = await fetchWithTimeout(siteUrl);
    const responseTimeMs = Math.round(performance.now() - startedAt);
    const missingHeaders = checkedHeaders.filter((header) => !response.headers.has(header));
    await response.body?.cancel();

    return {
      ok: response.ok,
      statusCode: response.status,
      responseTimeMs,
      missingHeaders,
    };
  } catch (error) {
    return {
      ok: false,
      statusCode: null,
      responseTimeMs: Math.round(performance.now() - startedAt),
      missingHeaders: checkedHeaders,
      error: error.cause?.code ? `${error.message} (${error.cause.code})` : error.message,
    };
  }
}

async function checkRecentErrors() {
  let file;
  try {
    file = await open(resolve(projectRoot, 'server.err.log'), 'r');
    const { size } = await file.stat();
    const bytesToRead = Math.min(size, 256 * 1024);
    const buffer = Buffer.alloc(bytesToRead);
    if (bytesToRead) {
      await file.read(buffer, 0, bytesToRead, size - bytesToRead);
    }

    let text = buffer.toString('utf8');
    if (size > bytesToRead) {
      const firstNewline = text.indexOf('\n');
      text = firstNewline < 0 ? '' : text.slice(firstNewline + 1);
    }

    const recentLines = text.split(/\r?\n/).filter((line) => line.trim()).slice(-200);
    const errorCount = recentLines.filter((line) => /\b(error|exception|fatal)\b/i.test(line)).length;
    return { available: true, errorCount, inspectedLineCount: recentLines.length };
  } catch (error) {
    if (
      error.code === 'ENOENT' &&
      (process.env.GITHUB_ACTIONS === 'true' || process.env.CHECK_ERROR_LOG !== 'true')
    ) {
      return {
        available: true,
        skipped: true,
        errorCount: 0,
        inspectedLineCount: 0,
      };
    }

    return {
      available: false,
      errorCount: 0,
      inspectedLineCount: 0,
      reason: error.code === 'ENOENT' ? 'missing' : 'unreadable',
    };
  } finally {
    if (file) await file.close();
  }
}

function summarizeReport(site, log) {
  const siteStatus = site.statusCode === null
    ? `unreachable${site.error ? ` [${site.error}]` : ''}`
    : `HTTP ${site.statusCode}`;
  const parts = [`Site ${siteStatus} in ${site.responseTimeMs}ms`];
  if (site.missingHeaders.length) {
    parts.push(`missing headers: ${site.missingHeaders.join(', ')}`);
  } else {
    parts.push('security headers OK');
  }
  parts.push(
    log.skipped
      ? 'server.err.log check skipped (file not present)'
      : log.available
        ? `${log.errorCount} recent server log error(s) across ${log.inspectedLineCount} lines`
        : `server.err.log ${log.reason}`,
  );
  return parts.join('; ').slice(0, 500);
}

async function runWatchdog(config) {
  const startedTask = `Checking ${config.siteUrl} uptime, security headers, and recent server errors.`;
  let postFailed = false;

  try {
    await postStatus(config.apiUrl, config.apiKey, 'working', startedTask);
  } catch (error) {
    postFailed = true;
    console.error(`[Watchdog] Could not post working status: ${error.message}`);
  }

  let site;
  let log;
  try {
    [site, log] = await Promise.all([
      checkSite(config.siteUrl),
      checkRecentErrors(),
    ]);
  } catch (error) {
    console.error(`[Watchdog] Health check failed: ${error.message}`);
    site = {
      ok: false,
      statusCode: null,
      responseTimeMs: 0,
      missingHeaders: checkedHeaders,
    };
    log = {
      available: false,
      errorCount: 0,
      inspectedLineCount: 0,
      reason: 'check failed',
    };
  }
  const taskSummary = summarizeReport(site, log);
  const issues = [];

  if (!site.ok) issues.push('site unavailable');
  if (site.missingHeaders.length) issues.push('security headers missing');
  if (!log.available) issues.push('server.err.log unavailable');
  if (log.errorCount) issues.push(`${log.errorCount} recent server log error(s)`);

  const status = issues.length ? 'error' : 'done';
  try {
    await postStatus(config.apiUrl, config.apiKey, status, taskSummary);
  } catch (error) {
    postFailed = true;
    console.error(`[Watchdog] Could not post ${status} status: ${error.message}`);
  }

  console.log(`[Watchdog] ${status.toUpperCase()}: ${taskSummary}`);
  return { status, postFailed };
}

async function main() {
  const fileEnv = await loadEnvFile();
  const config = {
    apiUrl: getSetting('OFFICE_API_URL', fileEnv) || defaultApiUrl,
    apiKey: getSetting('OFFICE_API_KEY', fileEnv),
    siteUrl: getSetting('SITE_URL', fileEnv) || defaultSiteUrl,
  };
  const loop = process.argv.includes('--loop');

  if (!loop) {
    const result = await runWatchdog(config);
    // A failed status post is only a warning; exit status reflects site health.
    if (result.status === 'error') process.exitCode = 1;
    return;
  }

  let nextRunAt = Date.now();
  while (true) {
    try {
      await runWatchdog(config);
    } catch (error) {
      console.error(`[Watchdog] Run failed: ${error.message}`);
    }
    nextRunAt += loopIntervalMs;
    const delay = nextRunAt - Date.now();
    if (delay > 0) {
      await new Promise((resolveDelay) => setTimeout(resolveDelay, delay));
    } else {
      nextRunAt = Date.now();
    }
  }
}

main().catch((error) => {
  console.error(`[Watchdog] ${error.message}`);
  process.exitCode = 1;
});

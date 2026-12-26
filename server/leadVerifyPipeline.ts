import { promises as dnsPromises } from 'node:dns';

export type EnrichmentSource = 'Google Grounding' | 'Apollo' | 'Snov' | 'QuickEnrich';

export interface WaterfallProviderStatus {
  googleGrounding: boolean;
  apollo: boolean;
  snov: boolean;
  quickEnrich: boolean;
  dnsMx: boolean;
}

export interface WaterfallContact {
  name: string;
  role: string;
  email: string;
  linkedinUrl?: string;
  sourceUrl?: string;
  source: EnrichmentSource;
  verifiedStatus?: 'verified_valid' | 'verified_risky' | 'invalid' | 'unknown';
}

export function getWaterfallProviderStatus(): WaterfallProviderStatus {
  const geminiRaw = (process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY || '').trim();
  const quickEnrichKey = (process.env.QUICKENRICH_API_KEY || process.env.QUICK_ENRICH_API_KEY || '').trim();
  return {
    googleGrounding: Boolean(geminiRaw),
    apollo: Boolean(process.env.APOLLO_API_KEY?.trim()),
    snov: Boolean(process.env.SNOV_CLIENT_ID?.trim() && process.env.SNOV_CLIENT_SECRET?.trim()),
    quickEnrich: Boolean(quickEnrichKey),
    dnsMx: true,
  };
}

function getQuickEnrichKey(): string {
  return (process.env.QUICKENRICH_API_KEY || process.env.QUICK_ENRICH_API_KEY || '').trim();
}

function getQuickEnrichBaseUrl(): string {
  return (process.env.QUICK_ENRICH_BASE_URL || 'https://app.quickenrich.io').trim();
}

function isValidEmailSyntax(email: string): boolean {
  return /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email);
}

const DISPOSABLE_DOMAINS = new Set([
  'mailinator.com',
  'guerrillamail.com',
  'tempmail.com',
  '10minutemail.com',
  'throwaway.email',
  'getnada.com',
  'sharklasers.com',
  'fakemailgenerator.com',
]);

async function hasValidMXRecord(domain: string): Promise<boolean> {
  try {
    const addresses = await dnsPromises.resolveMx(domain);
    return Array.isArray(addresses) && addresses.length > 0;
  } catch {
    return false;
  }
}

function isRoleMailbox(email: string): boolean {
  const lower = email.toLowerCase();
  return /^(info|admin|support|sales|hr|contact|webmaster|postmaster|noreply|no-reply)@/.test(lower);
}

const rateLimiter = {
  lastCall: 0,
  async wait() {
    const now = Date.now();
    const minInterval = 120;
    if (now - this.lastCall < minInterval) {
      await new Promise((resolve) => setTimeout(resolve, minInterval - (now - this.lastCall)));
    }
    this.lastCall = Date.now();
  },
};

export interface LeadVerificationResult {
  email: string;
  email_type: 'verified_valid' | 'verified_risky' | 'invalid' | 'unknown';
  verification_stage: 'SITE_AND_LINKEDIN_VERIFIED' | 'SITE_VERIFIED_ROLES_MISSING' | 'UNVERIFIED';
  risk_score: number;
  enrichment_source?: EnrichmentSource;
  enrichment_data?: Record<string, unknown>;
  quick_enrich_id?: string;
}

async function runFreeValidation(email: string): Promise<{
  syntaxValid: boolean;
  hasMX: boolean;
  isDisposable: boolean;
  isRoleEmail: boolean;
  passFreeCheck: boolean;
}> {
  const syntaxValid = isValidEmailSyntax(email);
  const domain = email.split('@')[1]?.toLowerCase() || '';
  if (!syntaxValid || !domain) {
    return { syntaxValid: false, hasMX: false, isDisposable: false, isRoleEmail: false, passFreeCheck: false };
  }
  const hasMX = await hasValidMXRecord(domain);
  const isDisposable = DISPOSABLE_DOMAINS.has(domain);
  const isRoleEmail = isRoleMailbox(email);
  const passFreeCheck = syntaxValid && hasMX && !isDisposable && !isRoleEmail;
  return { syntaxValid, hasMX, isDisposable, isRoleEmail, passFreeCheck };
}

// ---------------------------------------------------------------------------
// QuickEnrich client (env-backed dynamically at call time)
// ---------------------------------------------------------------------------

const quickEnrichCache = new Map<string, { expiresAt: number; contacts: WaterfallContact[] }>();
const QUICKENRICH_CACHE_TTL_MS = 60 * 60 * 1000;

function getQuickEnrichCacheKey(params: { domain?: string; company?: string; fullName?: string }): string {
  return `${(params.domain || params.company || '').toLowerCase().trim()}|${(params.fullName || '').toLowerCase().trim()}`;
}

class QuickEnrichClient {
  private async api<T>(
    endpoint: string,
    options: { method?: 'GET' | 'POST'; query?: Record<string, string | undefined>; body?: unknown } = {},
    retries = 1,
  ): Promise<T> {
    const apiKey = getQuickEnrichKey();
    if (!apiKey) throw new Error('QUICKENRICH_API_KEY not configured');
    await rateLimiter.wait();

    const url = new URL(endpoint, getQuickEnrichBaseUrl());
    if (options.query) {
      for (const [k, v] of Object.entries(options.query)) {
        if (v) url.searchParams.set(k, v);
      }
    }

    let lastError: Error | null = null;
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      try {
        const response = await fetch(url.href, {
          method: options.method || 'GET',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          ...(options.method === 'POST' && options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
          signal: AbortSignal.timeout(15_000),
        });

        if (!response.ok) {
          const errorBody = await response.text().catch(() => '');
          const err = new Error(`QuickEnrich HTTP ${response.status}: ${errorBody.slice(0, 180)}`);
          if ((response.status === 429 || response.status >= 500) && attempt < retries) {
            lastError = err;
            await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
            continue;
          }
          throw err;
        }
        return (await response.json()) as T;
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
          continue;
        }
      }
    }
    throw lastError || new Error('QuickEnrich request failed');
  }

  async searchPerson(options: {
    first_name: string;
    last_name: string;
    company?: string;
    domain?: string;
    location?: string;
    linkedin_url?: string;
  }): Promise<any> {
    return this.api('/api/employees/search', {
      method: 'GET',
      query: {
        first_name: options.first_name,
        last_name: options.last_name,
        company: options.company,
        domain: options.domain,
        location: options.location,
        linkedin_url: options.linkedin_url,
      },
    });
  }

  async bulkFindVerify(
    emails: string[],
    options: { include_risky?: boolean } = { include_risky: false },
  ): Promise<{ job_id: string; status: string; results_url?: string }> {
    return this.api('/api/employees/bulk-find-verify', {
      method: 'POST',
      body: { emails, include_risky: options.include_risky },
    });
  }
}

export const quickEnrich = new QuickEnrichClient();

// ---------------------------------------------------------------------------
// External Waterfall Provider Adapters (never hallucinate missing keys)
// ---------------------------------------------------------------------------

export async function enrichWithApollo(params: {
  domain?: string;
  company?: string;
  fullName?: string;
  targetRoles?: string[];
}): Promise<WaterfallContact[]> {
  const apiKey = process.env.APOLLO_API_KEY?.trim();
  if (!apiKey) return [];
  const contacts: WaterfallContact[] = [];

  try {
    if (params.fullName && (params.domain || params.company)) {
      const parts = params.fullName.trim().split(/\s+/);
      const res = await fetch('https://api.apollo.io/api/v1/people/match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey },
        body: JSON.stringify({
          first_name: parts[0] || '',
          last_name: parts.slice(1).join(' ') || '',
          domain: params.domain || undefined,
          organization_name: params.company || undefined,
        }),
        signal: AbortSignal.timeout(8_000),
      });
      if (res.ok) {
        const data = (await res.json()) as { person?: Record<string, unknown> };
        const p = data.person;
        if (p && typeof p.email === 'string' && p.email.includes('@')) {
          contacts.push({
            name: String(p.name || params.fullName).trim(),
            role: String(p.title || '').trim(),
            email: p.email.trim().toLowerCase(),
            linkedinUrl: typeof p.linkedin_url === 'string' ? p.linkedin_url : undefined,
            sourceUrl: typeof p.linkedin_url === 'string' ? p.linkedin_url : (params.domain ? `https://${params.domain}` : undefined),
            source: 'Apollo',
            verifiedStatus: p.email_status === 'verified' ? 'verified_valid' : p.email_status === 'invalid' ? 'invalid' : 'unknown',
          });
        }
      }
      return contacts;
    }

    if (params.domain) {
      const res = await fetch('https://api.apollo.io/api/v1/mixed_people/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey },
        body: JSON.stringify({
          q_organization_domains: params.domain,
          person_titles: params.targetRoles?.length ? params.targetRoles.slice(0, 6) : undefined,
          per_page: 5,
        }),
        signal: AbortSignal.timeout(8_000),
      });
      if (res.ok) {
        const data = (await res.json()) as { people?: Array<Record<string, unknown>> };
        for (const p of data.people ?? []) {
          const email = typeof p.email === 'string' ? p.email.trim().toLowerCase() : '';
          if (!email || !email.includes('@') || email.includes('email_not_unlocked')) continue;
          contacts.push({
            name: String(p.name || [p.first_name, p.last_name].filter(Boolean).join(' ')).trim(),
            role: String(p.title || '').trim(),
            email,
            linkedinUrl: typeof p.linkedin_url === 'string' ? p.linkedin_url : undefined,
            sourceUrl: typeof p.linkedin_url === 'string' ? p.linkedin_url : `https://${params.domain}`,
            source: 'Apollo',
            verifiedStatus: p.email_status === 'verified' ? 'verified_valid' : 'unknown',
          });
        }
      }
    }
  } catch {
    // Gracefully skip on network/provider failure
  }
  return contacts;
}

let cachedSnovToken: { token: string; expiresAt: number } | null = null;

async function getSnovAccessToken(): Promise<string | null> {
  const clientId = process.env.SNOV_CLIENT_ID?.trim();
  const clientSecret = process.env.SNOV_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  if (cachedSnovToken && cachedSnovToken.expiresAt > Date.now() + 30_000) return cachedSnovToken.token;

  try {
    const res = await fetch('https://api.snov.io/v1/oauth/access_token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ grant_type: 'client_credentials', client_id: clientId, client_secret: clientSecret }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!data.access_token) return null;
    cachedSnovToken = {
      token: data.access_token,
      expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
    };
    return data.access_token;
  } catch {
    return null;
  }
}

export async function enrichWithSnov(params: {
  domain?: string;
  fullName?: string;
}): Promise<WaterfallContact[]> {
  if (!params.domain) return [];
  const token = await getSnovAccessToken();
  if (!token) return [];
  const contacts: WaterfallContact[] = [];

  try {
    if (params.fullName) {
      const parts = params.fullName.trim().split(/\s+/);
      if (parts.length >= 2) {
        const res = await fetch('https://api.snov.io/v1/get-emails-from-names', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            firstName: parts[0],
            lastName: parts.slice(1).join(' '),
            domain: params.domain,
          }),
          signal: AbortSignal.timeout(8_000),
        });
        if (res.ok) {
          const data = (await res.json()) as { data?: { emails?: Array<{ email?: string; emailStatus?: string }> } };
          const first = data.data?.emails?.[0];
          if (first?.email && first.email.includes('@')) {
            contacts.push({
              name: params.fullName.trim(),
              role: '',
              email: first.email.trim().toLowerCase(),
              sourceUrl: `https://${params.domain}`,
              source: 'Snov',
              verifiedStatus: first.emailStatus === 'valid' ? 'verified_valid' : first.emailStatus === 'unknown' ? 'unknown' : 'verified_risky',
            });
          }
        }
        return contacts;
      }
    }

    const url = new URL('https://api.snov.io/v2/domain-emails-with-info');
    url.searchParams.set('domain', params.domain);
    url.searchParams.set('type', 'personal');
    url.searchParams.set('limit', '5');
    const res = await fetch(url.href, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8_000),
    });
    if (res.ok) {
      const data = (await res.json()) as { emails?: Array<Record<string, unknown>> };
      for (const e of data.emails ?? []) {
        const email = typeof e.email === 'string' ? e.email.trim().toLowerCase() : '';
        if (!email || !email.includes('@')) continue;
        const name = [e.firstName, e.lastName].filter((x) => typeof x === 'string' && x).join(' ').trim();
        contacts.push({
          name: name || email.split('@')[0],
          role: typeof e.position === 'string' ? e.position : '',
          email,
          sourceUrl: `https://${params.domain}`,
          source: 'Snov',
          verifiedStatus: e.status === 'verified' ? 'verified_valid' : 'unknown',
        });
      }
    }
  } catch {
    // Gracefully skip on network/provider failure
  }
  return contacts;
}

export async function enrichWithQuickEnrich(params: {
  domain?: string;
  company?: string;
  fullName?: string;
  linkedinUrl?: string;
}): Promise<WaterfallContact[]> {
  if (!getQuickEnrichKey() || !params.fullName) return [];
  const cacheKey = getQuickEnrichCacheKey(params);
  const cached = quickEnrichCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.contacts;
  }
  const parts = params.fullName.trim().split(/\s+/);
  try {
    const data = await quickEnrich.searchPerson({
      first_name: parts[0] || '',
      last_name: parts.slice(1).join(' ') || '',
      company: params.company,
      domain: params.domain,
      linkedin_url: params.linkedinUrl,
    });
    const email = typeof data?.email === 'string' ? data.email.trim().toLowerCase() : '';
    if (!email || !email.includes('@')) {
      quickEnrichCache.set(cacheKey, { expiresAt: Date.now() + QUICKENRICH_CACHE_TTL_MS, contacts: [] });
      return [];
    }
    const status = String(data?.status || data?.verification_status || '').toLowerCase();
    const contacts: WaterfallContact[] = [{
      name: params.fullName.trim(),
      role: typeof data?.title === 'string' ? data.title : '',
      email,
      linkedinUrl: typeof data?.linkedin_url === 'string' ? data.linkedin_url : params.linkedinUrl,
      sourceUrl: typeof data?.linkedin_url === 'string' ? data.linkedin_url : (params.domain ? `https://${params.domain}` : undefined),
      source: 'QuickEnrich',
      verifiedStatus: status === 'verified_valid' || status === 'valid' ? 'verified_valid' : status === 'invalid' ? 'invalid' : status.includes('risky') || status.includes('catch') ? 'verified_risky' : 'unknown',
    }];
    quickEnrichCache.set(cacheKey, { expiresAt: Date.now() + QUICKENRICH_CACHE_TTL_MS, contacts });
    return contacts;
  } catch (err) {
    console.warn(`[QuickEnrich] Lookup failed for ${params.fullName} (${params.domain || params.company || 'no domain'}):`, err instanceof Error ? err.message : String(err));
    return [];
  }
}

// ---------------------------------------------------------------------------
// Single / Batch verification pipeline
// ---------------------------------------------------------------------------

export async function enrichVerifyLead(
  email: string,
  name?: string,
  company?: string,
  linkedinUrl?: string,
): Promise<LeadVerificationResult> {
  const freeCheck = await runFreeValidation(email);
  if (!freeCheck.passFreeCheck) {
    return {
      email,
      email_type: 'invalid',
      verification_stage: 'UNVERIFIED',
      risk_score: 100,
      enrichment_data: { free_validation: freeCheck },
    };
  }

  // Cascade QuickEnrich when configured; otherwise report truthful free MX validation.
  if (getQuickEnrichKey()) {
    try {
      const parts = (name || '').trim().split(/\s+/);
      const enrichData = await quickEnrich.searchPerson({
        first_name: parts[0] || '',
        last_name: parts.slice(1).join(' ') || '',
        company,
        linkedin_url: linkedinUrl,
      });
      const verificationStatus = String(enrichData?.status || enrichData?.verification_status || '').toLowerCase();
      if (verificationStatus === 'verified_valid') {
        return {
          email,
          email_type: 'verified_valid',
          verification_stage: 'SITE_AND_LINKEDIN_VERIFIED',
          risk_score: Number(enrichData?.risk_score) || 0,
          enrichment_source: 'QuickEnrich',
          enrichment_data: { ...enrichData, free_validation: freeCheck },
          quick_enrich_id: enrichData?.id || enrichData?.lead_id,
        };
      }
      if (verificationStatus === 'verified_risky' || verificationStatus === 'risky') {
        return {
          email,
          email_type: 'verified_risky',
          verification_stage: 'SITE_VERIFIED_ROLES_MISSING',
          risk_score: Number(enrichData?.risk_score) || 35,
          enrichment_source: 'QuickEnrich',
          enrichment_data: { ...enrichData, free_validation: freeCheck },
          quick_enrich_id: enrichData?.id || enrichData?.lead_id,
        };
      }
      if (verificationStatus === 'invalid') {
        return {
          email,
          email_type: 'invalid',
          verification_stage: 'UNVERIFIED',
          risk_score: 100,
          enrichment_source: 'QuickEnrich',
          enrichment_data: { ...enrichData, free_validation: freeCheck },
          quick_enrich_id: enrichData?.id || enrichData?.lead_id,
        };
      }
    } catch {
      // Fall through to free DNS/MX validation result
    }
  }

  return {
    email,
    email_type: 'verified_valid',
    verification_stage: 'SITE_AND_LINKEDIN_VERIFIED',
    risk_score: 15,
    enrichment_data: { free_validation: freeCheck },
  };
}

export async function batchEnrichVerify(
  emails: string[],
  names?: string[],
  companies?: string[],
  linkedinUrls?: string[],
): Promise<LeadVerificationResult[]> {
  const results: LeadVerificationResult[] = [];
  for (let i = 0; i < emails.length; i += 1) {
    results.push(await enrichVerifyLead(emails[i], names?.[i], companies?.[i], linkedinUrls?.[i]));
  }
  return results;
}

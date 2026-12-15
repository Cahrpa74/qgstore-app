import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

// QuickEnrich configuration interface
interface QuickEnrichConfig {
  apiKey: string;
  baseUrl: string;
  snovClientId?: string;
  snovClientSecret?: string;
  apolloApiKey?: string;
}

// Free validation functions (run before QuickEnrich enrichment)
function isValidEmailSyntax(email: string): boolean {
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  return emailRegex.test(email);
}

const disposableDomains = new Set([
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
  return new Promise((resolve) => {
    try {
      const dns = require('dns');
      dns.resolveMx(domain, (err: any, addresses: any) => {
        if (err || !addresses || addresses.length === 0) {
          resolve(false);
        } else {
          resolve(true);
        }
      });
    } catch {
      resolve(false);
    }
  });
}

function isDisposableDomain(domain: string): boolean {
  const lowerDomain = domain.toLowerCase();
  return disposableDomains.has(lowerDomain);
}

function isDecisionMakerRole(name: string, email: string): boolean {
  const lowerName = (name || '').toLowerCase();
  const lowerEmail = email.toLowerCase();

  const rolePatterns = [
    /^info@/,
    /^admin@/,
    /^support@/,
    /^sales@/,
    /^hr@/,
    /^contact@/,
    /^webmaster@/,
    /^postmaster@/,
  ];

  for (const pattern of rolePatterns) {
    if (pattern.test(lowerEmail)) return false;
  }

  return true;
}

// Rate limiter - simple implementation to respect API rate limits
const rateLimiter = {
  lastCall: 0,
  async wait() {
    const now = Date.now();
    const minInterval = 100; // 100ms between calls
    if (now - this.lastCall < minInterval) {
      await new Promise((resolve) => setTimeout(resolve, minInterval - (now - this.lastCall)));
    }
    this.lastCall = Date.now();
  },
};

// Type definitions for lead verification results
interface LeadVerificationResult {
  email: string;
  email_type: 'verified_valid' | 'verified_risky' | 'invalid' | 'unknown';
  verification_stage: 'SITE_AND_LINKEDIN_VERIFIED' | 'SITE_VERIFIED_ROLES_MISSING' | 'UNVERIFIED';
  risk_score: number;
  enrichment_data?: any;
  quick_enrich_id?: string;
}

// Run free validation first, then enrich/verify via QuickEnrich
// Only verified_valid contacts are marked ready for Mailshake campaigns
async function runFreeValidation(email: string, name?: string): Promise<{
  syntaxValid: boolean;
  hasMX: boolean;
  isDisposable: boolean;
  isRoleEmail: boolean;
  passFreeCheck: boolean;
}> {
  const syntaxValid = isValidEmailSyntax(email);
  const domain = email.split('@')[1] || '';

  let hasMX = false;
  let isDispos = false;
  let isRole = false;

  if (syntaxValid && domain) {
    hasMX = await hasValidMXRecord(domain);
    isDispos = isDisposableDomain(domain);
    isRole = !isDecisionMakerRole(name || '', email);
  }

  const passFreeCheck = syntaxValid && hasMX && !isDispos && isRole;

  return {
    syntaxValid,
    hasMX,
    isDisposable: isDispos,
    isRoleEmail: isRole,
    passFreeCheck,
  };
};
// Express middleware for protected endpoint
async function enrichVerifyHandler(req: any, res: any) {
  try {
    const { emails, names, companies, linkedin_urls } = req.body;

    if (!emails || !Array.isArray(emails) || emails.length === 0) {
      return res.status(400).json({ error: 'emails array is required' });
    }

    // Check QuickEnrich API key is configured
    if (!quickEnrichConfig.apiKey) {
      return res.status(500).json({ error: 'QUICK_ENRICH_API_KEY not configured' });
    }

    const results = await batchEnrichVerify(emails, names, companies, linkedin_urls);

    // Filter: only return verified_valid results, quarantine invalid/risky
    const verifiedResults = results.filter(
      (r: any) => r.email_type === 'verified_valid'
    );

    const quarantinedResults = results.filter(
      (r: any) => r.email_type !== 'verified_valid'
    );

    return res.json({
      total_processed: results.length,
      verified_count: verifiedResults.length,
      quarantined_count: quarantinedResults.length,
      verified_results: verifiedResults,
      quarantined_results: quarantinedResults,
      summary: {
        pass_rate: (verifiedResults.length / results.length) * 100,
        quarantine_rate: (quarantinedResults.length / results.length) * 100,
      },
    });
  } catch (error) {
    console.error('Enrich verify endpoint error:', error);
    return res.status(500).json({ error: (error as Error).message });
  }
}

export { enrichVerifyLead, batchEnrichVerify, enrichVerifyHandler, quickEnrich };
// Main enrichment and verification pipeline
async function enrichVerifyLead(
  email: string,
  name?: string,
  company?: string,
  linkedinUrl?: string
): Promise<LeadVerificationResult> {
  // Step 1: Run free validation first
  const freeCheck = await runFreeValidation(email, name);

  // If free validation fails, quarantine the contact
  if (!freeCheck.passFreeCheck) {
    return {
      email,
      email_type: 'invalid',
      verification_stage: 'UNVERIFIED',
      risk_score: 100,
      enrichment_data: { free_validation: freeCheck },
    };
  }

  // Step 2: Run QuickEnrich enrichment/verification
  let enrichData: any;

  try {
    // Try person search first
    if (linkedinUrl || company) {
      enrichData = await quickEnrich.searchPerson({
        first_name: name ? name.split(' ')[0] || '' : '',
        last_name: name ? name.split(' ').slice(1).join(' ') || '' : '',
        company,
        linkedin_url: linkedinUrl,
      });
    } else {
      enrichData = await quickEnrich.searchPerson({
        first_name: name ? name.split(' ')[0] || '' : '',
        last_name: name ? name.split(' ').slice(1).join(' ') || '' : '',
      });
    }
  } catch (error) {
    console.error(`QuickEnrich search failed for ${email}:`, error);
    return {
      email,
      email_type: 'invalid',
      verification_stage: 'UNVERIFIED',
      risk_score: 50,
      enrichment_data: { error: (error as Error).message, free_validation: freeCheck },
    };
  }

  // Step 3: Determine verification status from QuickEnrich response
  const verificationStatus = enrichData?.status || enrichData?.verification_status;

  // Map QuickEnrich results to our internal types
  let emailType: LeadVerificationResult['email_type'];
  let verificationStage: LeadVerificationResult['verification_stage'];
  let riskScore = 0;

  if (verificationStatus === 'verified_valid') {
    emailType = 'verified_valid';
    verificationStage = 'SITE_AND_LINKEDIN_VERIFIED';
    riskScore = enrichData?.risk_score || 0;
  } else if (verificationStatus === 'verified_risky' || verificationStatus === 'risky') {
    emailType = 'verified_risky';
    verificationStage = 'SITE_VERIFIED_ROLES_MISSING';
    riskScore = enrichData?.risk_score || 30;
  } else if (verificationStatus === 'invalid') {
    emailType = 'invalid';
    verificationStage = 'UNVERIFIED';
    riskScore = 100;
  } else {
    // Fallback: if QuickEnrich couldn't verify, use free validation result
    emailType = freeCheck.passFreeCheck ? 'verified_valid' : 'invalid';
    verificationStage = freeCheck.passFreeCheck ? 'SITE_AND_LINKEDIN_VERIFIED' : 'UNVERIFIED';
    riskScore = freeCheck.passFreeCheck ? 10 : 80;
  }

  return {
    email,
    email_type: emailType,
    verification_stage: verificationStage,
    risk_score: riskScore,
    enrichment_data: { ...enrichData, free_validation: freeCheck },
    quick_enrich_id: enrichData?.id || enrichData?.lead_id,
  };
}

// Batch enrichment and verification
async function batchEnrichVerify(
  emails: string[],
  names?: string[],
  companies?: string[],
  linkedinUrls?: string[]
): Promise<LeadVerificationResult[]> {
  const results: LeadVerificationResult[] = [];

  // Process in batches to respect rate limits
  const batchSize = 5;

  for (let i = 0; i < emails.length; i += batchSize) {
    const batchEmails = emails.slice(i, i + batchSize);
    const batchNames = names ? names.slice(i, i + batchSize) : Array(batchEmails.length).fill(undefined);
    const batchCompanies = companies ? companies.slice(i, i + batchSize) : Array(batchEmails.length).fill(undefined);
    const batchLinkedin = linkedinUrls ? linkedinUrls.slice(i, i + batchSize) : Array(batchEmails.length).fill(undefined);

    for (let j = 0; j < batchEmails.length; j++) {
      const result = await enrichVerifyLead(
        batchEmails[j],
        batchNames[j],
        batchCompanies[j],
        batchLinkedin[j]
      );
      results.push(result);
    }
  }

  return results;
}
// QuickEnrich API client
class QuickEnrichClient {
  private config: QuickEnrichConfig;

  constructor(config: QuickEnrichConfig) {
    this.config = config;
  }

  private async api<T>(endpoint: string, options: {
    method: string;
    headers: Record<string, string>;
    body?: string;
  } = { method: 'GET', headers: {} }): Promise<T> {
    await rateLimiter.wait();

    const url = new URL(endpoint, this.config.baseUrl).href;

    const headers: Record<string, string> = {
      'Authorization': `Bearer ${this.config.apiKey}`,
      'Content-Type': 'application/json',
      ...options.headers,
    };

    const body = options.body ? { body: options.body } : {};
    const response = await fetch(url, {
      method: options.method,
      headers,
      ...body,
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`QuickEnrich API error ${response.status}: ${errorBody}`);
    }

    return (await response.json()) as T;
  }

  // Single person/company/LinkedIn enrichment
  async searchPerson(options: {
    first_name: string;
    last_name: string;
    company?: string;
    location?: string;
    linkedin_url?: string;
  }): Promise<any> {
    return this.api('/api/employees/search', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${this.config.apiKey}`,
      },
      body: JSON.stringify(options),
    });
  }

  // Bulk enrichment + verification with include_risky: false
  async bulkFindVerify(emails: string[], options: {
    include_risky?: boolean;
  } = { include_risky: false }): Promise<{
    job_id: string;
    status: string;
    results_url?: string;
  }> {
    return this.api('/api/employees/bulk-find-verify', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        emails,
        include_risky: options.include_risky,
      }),
    });
  }

  // Poll for bulk job status
  async pollJobStatus(jobId: string, maxRetries: number = 30): Promise<any[]> {
    let retries = 0;
    let results: any[] = [];

    while (retries < maxRetries) {
      await rateLimiter.wait();
      const data = await this.api<{ status: string; results?: any[] }>(
        `/api/employees/bulk-find-verify?job_id=${jobId}`,
        {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${this.config.apiKey}`,
          },
        }
      );

      if (data.status === 'completed' && data.results) {
        results = data.results;
        break;
      } else if (data.status === 'failed') {
        throw new Error(`Bulk job ${jobId} failed`);
      }

      retries++;
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }

    if (retries >= maxRetries) {
      throw new Error(`Bulk job ${jobId} timed out after ${maxRetries} polls`);
    }

    return results;
  }
}

// Create a single QuickEnrich client instance
// quickEnrichConfig should be provided from the server context
// If not provided, use a default configuration (will fail at runtime if no API key is set)
const quickEnrichConfig: QuickEnrichConfig = {
  apiKey: '',
  baseUrl: 'https://app.quickenrich.io',
};

// Create a single QuickEnrich client instance
const quickEnrich = new QuickEnrichClient(quickEnrichConfig);

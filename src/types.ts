export type EnrichmentSource =
  | 'Google Grounding'
  | 'Apollo'
  | 'Snov'
  | 'QuickEnrich';

export interface WaterfallProviderStatus {
  googleGrounding: boolean;
  apollo: boolean;
  snov: boolean;
  quickEnrich: boolean;
  dnsMx: boolean;
}

export interface Lead {
  name: string;
  role: string;
  email_placeholder: string;
  email_type?: 'VERIFIED' | 'PATTERN' | 'UNAVAILABLE';
  email_verified_status?: string;
  enrichment_source?: EnrichmentSource;
  sourceUrl: string;
  linkedinUrl?: string;
  verifiedOnLinkedIn?: boolean;
}

export interface GroundingSource {
  title: string;
  url: string;
}

export type VerificationStage =
  | 'SITE_AND_LINKEDIN_VERIFIED'
  | 'SITE_VERIFIED_ROLES_MISSING'
  | 'UNVERIFIED';

export interface CompanyIntel {
  websiteUrl?: string;
  brandName?: string;
  redirectedDomain?: string;
  industry?: string;
  linkedinCompanyUrl?: string;
  verificationStage?: VerificationStage;
  rolesMissing?: string[];
  secondPassExecuted?: boolean;
  enrichmentSources?: EnrichmentSource[];
  emails: string[];
  phones: string[];
  location?: string;
  socialLinks: string[];
  groundingSources: GroundingSource[];
}

export interface LeadGenResult {
  companyName: string;
  domain: string;
  leads: Lead[];
  companyIntel?: CompanyIntel;
  statusDetail?: string;
  speakerName?: string;
  eventContext?: string;
}

export interface SpeakerInput {
  name: string;
  companyHint?: string;
  eventHint?: string;
  urlHint?: string;
}

export type ApiTierMode = 'auto' | 'free' | 'paid';

export interface BatchResponseMeta {
  modelUsed: string;
  grounded: boolean;
  fallbackApplied: boolean;
  tierNotes?: string[];
  persistedOnServer?: boolean;
  providers?: WaterfallProviderStatus;
}

export interface BatchContextResponse {
  batchIndustry: string;
  nicheKeywords: string[];
}

interface SpeechRecognitionResultAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionResultAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

export interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export type BrowserSpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

declare global {
  interface Window {
    __qgLiveScreenActive?: boolean;
    SpeechRecognition?: BrowserSpeechRecognitionConstructor;
    webkitSpeechRecognition?: BrowserSpeechRecognitionConstructor;
  }
}

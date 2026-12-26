import React, { useState, useEffect, useMemo, useRef, FormEvent } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import * as XLSX from 'xlsx';
import { Search, ShieldCheck, Globe, Mail, Link2, Activity, Upload, Download, FileSpreadsheet, AlertTriangle, X, Square, Phone, MapPin, ExternalLink, RotateCcw, Briefcase, CheckCircle2, Menu, LockKeyhole, LogOut, RefreshCw, Mic, Monitor } from 'lucide-react';
import { cn } from './lib/utils';
import { ApiTierMode, LeadGenResult, Lead, SpeakerInput, WaterfallProviderStatus } from './types';
import { leadGenService, TargetInput } from './lib/gemini';
import { persistenceService } from './lib/supabase';
import Sidebar from './components/Sidebar';

const OFFICE_ROUTE = '/ops-cahrpa';
type SectionId = 'digitaloffice' | 'leadgen' | 'showops' | 'pricing' | 'agents' | 'superadmin';

const SUBDOMAIN_SECTION_MAP: Record<string, SectionId> = {
  office: 'digitaloffice',
  radar: 'leadgen',
  ops: 'showops',
  pricing: 'pricing',
  agents: 'agents',
  admin: 'superadmin',
};

const PATH_SECTION_MAP: Record<string, SectionId> = {
  office: 'digitaloffice',
  radar: 'leadgen',
  ops: 'showops',
  pricing: 'pricing',
  agents: 'agents',
  admin: 'superadmin',
};

function getSubdomainSection(): SectionId | null {
  const host = window.location.hostname.toLowerCase();
  const parts = host.split('.');
  if (parts.length < 3) return null;
  if (parts.slice(-2).join('.') !== 'qgstore.shop') return null;
  return SUBDOMAIN_SECTION_MAP[parts[0]] ?? null;
}

function getPathSection(): SectionId | null {
  const pathname = window.location.pathname.replace(/^\/+/, '').replace(/\/+$/, '');
  if (!pathname) return null;
  return PATH_SECTION_MAP[pathname] ?? null;
}

const SECTION_IDS: SectionId[] = [
  'digitaloffice',
  'leadgen',
  'showops',
  'pricing',
  'agents',
  'superadmin',
];

const DigitalOffice = React.lazy(() => import('./components/DigitalOffice'));
const ShowOperations = React.lazy(() => import('./components/pages/ShowOperations'));
const PricingRates = React.lazy(() => import('./components/pages/PricingRates'));
const AgentsSkills = React.lazy(() => import('./components/pages/AgentsSkills'));
const SuperAdmin = React.lazy(() => import('./components/pages/SuperAdmin'));

// --- Components ---

const FRONTEND_SECTION_OF: Record<string, SectionId> = {
  digital_office: 'digitaloffice',
  radar_leadgen: 'leadgen',
  show_operations: 'showops',
  pricing_rates: 'pricing',
  agents_skills: 'agents',
  super_admin: 'superadmin',
};

const mapBackendToFrontendSections = (sections: unknown): SectionId[] => {
  if (!Array.isArray(sections)) return [];
  return sections
    .filter((s): s is string => typeof s === 'string' && s in FRONTEND_SECTION_OF)
    .map((s) => FRONTEND_SECTION_OF[s]);
};

const sanitizeExternalUrl = (rawUrl?: string): string | null => {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.toUpperCase() === 'N/A') return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
};

const EXPORT_JUNK_PREFIXES = [
  'noreply', 'no-reply', 'no_reply', 'donotreply', 'do-not-reply', 'do_not_reply',
  'mailer-daemon', 'postmaster', 'webmaster', 'hostmaster', 'abuse', 'dmca',
  'unsubscribe', 'bounce', 'dataprotection', 'data-protection', 'data_protection',
  'dpo', 'gdpr', 'privacy', 'cookies', 'cookie', 'accessibility',
  'supplieronboarding', 'hrhelp', 'hr-help', 'hr_help', 'compliance', 'security',
];

const EXPORT_GENERIC_PREFIXES = new Set([
  'info', 'contact', 'contactus', 'hello', 'hi', 'hey', 'office', 'admin', 'team',
  'inquiries', 'inquiry', 'enquiries', 'general', 'mail', 'support', 'customerservice',
  'customer-service', 'service', 'help', 'helps', 'care', 'sales', 'marketing', 'growth',
  'bd', 'business', 'partnerships', 'wholesale', 'commercial', 'export', 'ceo', 'owner',
  'founder', 'founders', 'president', 'director', 'exec', 'executive', 'leadership',
  'press', 'media', 'pr', 'news', 'events', 'legal', 'dp', 'investors', 'investor',
  'hr', 'careers', 'jobs', 'recruiting', 'billing', 'accounting', 'invoices', 'finance',
  'orders', 'order', 'maintprog', 'special_markets',
]);

// ---------- Exhibitor Extractor: Bookmarklet (Enhanced for MapYourShow) ----------
// One-click bookmarklet for exhibition directories (MapYourShow sme27.*, floorplan, exhibitor gallery).
// Scans DOM elements, embedded JSON/API data, and all HTTP links to extract exhibitors as "Name | domain.com".
const EXHIBITOR_BOOKMARKLET = `javascript:(function(){var results=[],seen={};function cleanDomain(url){try{var m=url.match(/https?:\\/\\/?([^\\/]+)/i);if(!m)return'';var d=m[1].replace(/^www\\./,'').replace(:\\d+$/,'');var skip=['mapyourshow.com','expo','registration','login','map-your-show','showmanagement','exhibitor-login','attendee'];if(skip.some(function(s){return d.toLowerCase().includes(s);}))return'';return d}catch(e){return''}}function add(name,domain){name=(name||'').trim();domain=(domain||'').trim();if(!name||!domain)return;var key=name.toLowerCase()+'|'+domain.toLowerCase();if(seen[key])return;seen[key]=true;results.push(name+' | '+domain)}var sel='.exhibitor-name,.company-name,.booth-name,[class*="exhibitor"],[class*="company"],[class*="booth"],.listing-item,.floorplan-item,.exhibitor-listing,.exhibitor,.company,.booth';document.querySelectorAll(sel).forEach(function(el){var t=(el.innerText||el.textContent||'').trim();var dom='';var a=el.querySelector('a[href*="http"]')||el;var h=a.getAttribute('href');if(h)dom=cleanDomain(h);if(!dom){var p=el.closest('a[href*="http"]');if(p)dom=cleanDomain(p.getAttribute('href'))}add(t,dom)});document.querySelectorAll('a[href*="http"]').forEach(function(a){var h=a.getAttribute('href');var dom=cleanDomain(h);if(!dom)return;var t=(a.innerText||a.textContent||'').trim();if(!t)t=a.getAttribute('title')||'';if(!t)t=a.getAttribute('data-name')||'';if(!t)t=a.getAttribute('data-company')||'';add(t,dom)});try{document.querySelectorAll('script').forEach(function(sc){var c=sc.innerHTML||sc.textContent||'';if(!c)return;var ms=c.match(/\\{[\\s\\S]*?(?:company|exhibitor|name|website|domain|url)[\\s\\S]*?\\}/gi);if(ms){ms.forEach(function(m){try{var o=JSON.parse(m);if(o&&typeof o==='object'){var n=o.companyName||o.company||o.name||o.exhibitorName||o.title||'';var d=o.website||o.websiteUrl||o.domain||o.url||o.link||'';if(typeof d==='string')d=cleanDomain(d);if(!d&&o.url)d=cleanDomain(o.url);add(n,d)}}catch(e){}}})}})}catch(e){}try{Object.keys(window).filter(function(k){return k.toLowerCase().includes('exhibit')||k.toLowerCase().includes('company')||k.toLowerCase().includes('show')}).forEach(function(k){try{var v=window[k];if(v&&typeof v==='object'){var str=JSON.stringify(v);var ps=str.match(/"(?:companyName|company|name|exhibitorName)":"([^"]+)".{0,200}?"(?:website|websiteUrl|domain|url|link)":"([^"]+)"/gi);if(ps){ps.forEach(function(p){var m=p.match(/"(?:companyName|company|name|exhibitorName)":"([^"]+)".{0,200}?"(?:website|websiteUrl|domain|url|link)":"([^"]+)"/i);if(m)add(m[1],cleanDomain(m[2]))}})}}catch(e){}})}catch(e){}try{document.querySelectorAll('a[href]').forEach(function(l){var h=l.getAttribute('href');if(!h)return;if(h.includes('exhibitor')||h.includes('company')||h.includes('booth')){var dom=cleanDomain(h);var t=(l.innerText||l.textContent||'').trim();if(t&&dom)add(t,dom)}})}catch(e){}var u=results.filter(function(v,i,self){return self.indexOf(v)===i});if(u.length===0){alert('No exhibitors found. Make sure you are on an exhibition directory page (e.g., MapYourShow Floor Plan or Exhibitor Gallery).');return}navigator.clipboard.writeText(u.join('\\n')).then(function(){alert('Extracted '+u.length+' exhibitors (Name | domain.com) copied to clipboard!');})})();`;

const isExportJunkEmail = (email: string): boolean => {
  const lower = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(lower)) return true;
  if (lower.includes('not publicly listed')) return true;
  const [localPart = '', dom = ''] = lower.split('@');
  if (!localPart || !dom) return true;
  if (['company.com', 'example.com', 'domain.com', 'yourdomain.com', 'yourbrand.com', 'yoursite.com', 'placeholder.com'].includes(dom)) {
    return true;
  }
  return EXPORT_JUNK_PREFIXES.some(p => localPart === p || localPart.startsWith(`${p}.`) || localPart.startsWith(`${p}+`));
};

const scoreExportEmail = (email: string): number => {
  const lower = email.trim().toLowerCase();
  if (!lower || isExportJunkEmail(lower)) return -1;
  const [localPart = ''] = lower.split('@');
  const baseToken = localPart.split(/[+.]/)[0];

  if (['ceo', 'owner', 'founder', 'founders', 'president', 'director', 'exec', 'executive', 'partner'].includes(localPart)) return 90;
  if (['sales', 'marketing', 'growth', 'bd', 'business', 'partnerships', 'wholesale', 'commercial', 'export'].includes(localPart)) return 80;
  if (['info', 'contact', 'contactus', 'hello', 'hi', 'office', 'admin', 'team', 'inquiries', 'enquiries', 'general', 'mail'].includes(localPart)) return 65;
  if (['support', 'customerservice', 'customer-service', 'service', 'help', 'helps', 'care', 'orders', 'order'].includes(localPart)) return 40;
  if (['press', 'media', 'pr', 'news', 'events', 'legal', 'dp', 'investors', 'investor', 'hr', 'careers', 'jobs', 'billing', 'accounting', 'invoices', 'finance', 'maintprog', 'special_markets'].includes(localPart)) return 15;
  if (EXPORT_GENERIC_PREFIXES.has(localPart) || EXPORT_GENERIC_PREFIXES.has(baseToken)) return 50;
  return localPart.includes('.') || localPart.includes('_') ? 105 : 100;
};

const normalizeAndSortEmails = (rawList: string[]): string[] => {
  const seen = new Set<string>();
  const cleanList: string[] = [];
  for (const raw of rawList) {
    if (!raw) continue;
    for (const part of raw.split(/[;,|\n]+/)) {
      const candidate = part.trim().toLowerCase();
      if (!candidate || isExportJunkEmail(candidate) || seen.has(candidate)) continue;
      seen.add(candidate);
      cleanList.push(candidate);
    }
  }
  return cleanList.sort((a, b) => {
    const diff = scoreExportEmail(b) - scoreExportEmail(a);
    return diff !== 0 ? diff : a.localeCompare(b);
  });
};

const classifyEmailCategory = (email: string): string => {
  if (!email) return 'None';
  const score = scoreExportEmail(email);
  if (score >= 100) return 'Personal / Direct';
  if (score >= 90) return 'Executive Inbox';
  if (score >= 80) return 'Sales / Marketing';
  if (score >= 65) return 'General Contact';
  if (score >= 40) return 'Support';
  return 'Department';
};

const LeadCard: React.FC<{ lead: Lead }> = ({ lead }) => {
  const safeUrl = sanitizeExternalUrl(lead.sourceUrl);
  const safeLinkedinUrl = sanitizeExternalUrl(lead.linkedinUrl);
  const emailBadge =
    lead.email_type === 'VERIFIED'
      ? { label: 'VERIFIED', cls: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10' }
      : lead.email_type === 'PATTERN'
        ? { label: 'PATTERN', cls: 'text-gold-400 border-gold-500/30 bg-gold-500/10' }
        : { label: 'UNLISTED', cls: 'text-slate-500 border-slate-500/20 bg-slate-500/5' };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-card p-4 mb-3 border border-white/5"
    >
      <div>
        <div className="flex justify-between items-start mb-3 gap-2">
          <div>
            <h4 className="font-medium text-white text-base">{lead.name}</h4>
            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
               <span className="text-[10px] font-mono text-gold-500/80 uppercase tracking-tighter">{lead.role}</span>
               {(lead.verifiedOnLinkedIn || safeLinkedinUrl) && (
                 <span className="text-[8px] font-mono px-1.5 py-0.5 rounded border border-sky-500/30 bg-sky-500/10 text-sky-300 uppercase tracking-wider">
                   LinkedIn
                 </span>
               )}
               {lead.enrichment_source && (
                 <span
                   className={cn(
                     "text-[8px] font-mono px-1.5 py-0.5 rounded border uppercase tracking-wider",
                     lead.enrichment_source === 'Apollo'
                       ? "border-violet-500/30 bg-violet-500/10 text-violet-300"
                       : lead.enrichment_source === 'Snov'
                         ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                         : lead.enrichment_source === 'QuickEnrich'
                           ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                           : "border-cyan-500/30 bg-cyan-500/10 text-cyan-300",
                   )}
                 >
                   {lead.enrichment_source}
                 </span>
               )}
            </div>
          </div>
          <div
            className={cn(
              "h-5 w-5 rounded-full flex items-center justify-center shrink-0",
              safeUrl || safeLinkedinUrl ? "bg-gold-500/10" : "bg-slate-800/60"
            )}
            title={safeLinkedinUrl ? "LinkedIn & Source Verified" : safeUrl ? "Verified External Source" : "No External Source"}
          >
             <ShieldCheck className={cn("w-3 h-3", safeUrl || safeLinkedinUrl ? "text-gold-400" : "text-slate-600")} />
          </div>
        </div>
        <div className="space-y-2 mt-4 pt-4 border-t border-white/5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 font-mono">
            <div className="flex items-center gap-2 min-w-0">
              <Mail className="w-3 h-3 text-gold-600 shrink-0" />
              <span className="truncate">{lead.email_placeholder}</span>
            </div>
            <span className={cn("text-[8px] px-1.5 py-0.5 rounded border uppercase tracking-wider shrink-0", emailBadge.cls)}>
              {emailBadge.label}
            </span>
            {lead.email_verified_status && (
              <span
                className={cn(
                  "text-[8px] px-1.5 py-0.5 rounded border uppercase tracking-wider shrink-0",
                  lead.email_verified_status === "VALID"
                    ? "text-emerald-400 border-emerald-500/30 bg-emerald-500/10"
                    : lead.email_verified_status === "MX_OK"
                      ? "text-sky-400 border-sky-500/30 bg-sky-500/10"
                      : lead.email_verified_status === "CATCH_ALL"
                        ? "text-gold-400 border-gold-500/30 bg-gold-500/10"
                        : "text-rose-400 border-rose-500/30 bg-rose-500/10"
                )}
              >
                {lead.email_verified_status}
              </span>
            )}
          </div>
        </div>
      </div>
      
      <div className="mt-4 flex gap-2">
        {safeLinkedinUrl && (
          <a
            href={safeLinkedinUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-sky-500/10 border border-sky-500/20 rounded-lg text-[10px] text-sky-300 uppercase font-bold tracking-widest hover:bg-sky-500/20 hover:border-sky-400/40 transition-all"
          >
            <ExternalLink className="w-3 h-3" />
            LinkedIn
          </a>
        )}
        {safeUrl ? (
          <a 
            href={safeUrl} 
            target="_blank" 
            rel="noopener noreferrer"
            className="flex-1 flex items-center justify-center gap-2 py-2 bg-black/40 border border-white/5 rounded-lg text-[10px] text-slate-400 uppercase font-bold tracking-widest hover:text-gold-400 hover:border-gold-500/30 transition-all group/link"
          >
            <Link2 className="w-3 h-3 group-hover/link:animate-pulse" />
            Verified Source
          </a>
        ) : !safeLinkedinUrl ? (
          <div className="flex-1 flex items-center justify-center gap-2 py-2 bg-black/20 border border-white/5 rounded-lg text-[10px] text-slate-600 uppercase font-bold tracking-widest cursor-not-allowed">
            <Link2 className="w-3 h-3" />
            Source Unavailable
          </div>
        ) : null}
      </div>
    </motion.div>
  );
};

interface TargetStatus {
  name: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  error?: string;
}

interface ApiAlert {
  type: 'quota' | 'auth' | 'error';
  title: string;
  message: string;
}

const escapeCsvCell = (val: unknown) => {
  if (val === null || val === undefined) return '';
  const str = String(val).replace(/"/g, '""');
  return /[",\n\r]/.test(str) ? `"${str}"` : str;
};

const LeadFinder = () => {
  const [discoveryMode, setDiscoveryMode] = useState<'companies' | 'speakers'>('companies');
  const [eventContext, setEventContext] = useState('');
  const [speakerNameInput, setSpeakerNameInput] = useState('');
  const [speakerCompanyInput, setSpeakerCompanyInput] = useState('');
  const [speakerDomainInput, setSpeakerDomainInput] = useState('');
  const [providers, setProviders] = useState<WaterfallProviderStatus | null>(null);
  const [bulkInput, setBulkInput] = useState('');
  const [roles, setRoles] = useState('CEO, Owner, Marketing Manager');
  const [researcherEmail, setResearcherEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [targetError, setTargetError] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<LeadGenResult[]>([]);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [statuses, setStatuses] = useState<TargetStatus[]>([]);
  const [roleFilter, setRoleFilter] = useState('ALL_PROTOCOLS');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'WITH_LEADS' | 'VERIFIED_CONTACTS' | 'UNVERIFIED'>('ALL');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [apiMode, setApiMode] = useState<ApiTierMode>('auto');
  const [activeTierInfo, setActiveTierInfo] = useState<string | null>(null);
  const [batchIndustry, setBatchIndustry] = useState<string>('');
  const [analyzingIndustry, setAnalyzingIndustry] = useState(false);
  const [apiAlert, setApiAlert] = useState<ApiAlert | null>(null);
  const abortRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const exhibitorFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    void leadGenService.getProviderStatus().then((st) => {
      if (active) setProviders(st);
    });
    return () => { active = false; };
  }, []);

  // Exhibitor Extractor state
  const [showExhibitorExtractor, setShowExhibitorExtractor] = useState(false);
  const [exhibitorRawText, setExhibitorRawText] = useState('');
  const [exhibitorParsed, setExhibitorParsed] = useState<{ company: string; domain: string }[]>([]);
  const [exhibitorError, setExhibitorError] = useState('');

  const availableRoles = useMemo(() => {
    const rolesSet = new Set<string>();
    results.forEach(res => {
      if (res && res.leads) {
        res.leads.forEach(l => {
          if (l && l.role) rolesSet.add(l.role);
        });
      }
    });
    return Array.from(rolesSet).sort();
  }, [results]);

  const isValidEmail = (email: string) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  };

  const handleStopBatch = () => {
    abortRef.current = true;
  };

  const handleTargetFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const lower = file.name.toLowerCase();
      const extracted: string[] = [];
      if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
        const buffer = await file.arrayBuffer();
        const workbook = XLSX.read(buffer, { type: 'array' });
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json<unknown[]>(firstSheet, { header: 1 });
        for (const row of rows) {
          if (!Array.isArray(row)) continue;
          const firstCell = typeof row[0] === 'string' || typeof row[0] === 'number' ? String(row[0]).trim() : '';
          if (firstCell && !/^(company|name|domain|target)$/i.test(firstCell)) {
            extracted.push(firstCell);
          }
        }
      } else {
        const text = await file.text();
        const lines = text.split(/\r?\n/);
        for (const line of lines) {
          const firstCol = line.split(',')[0]?.replace(/^["']|["']$/g, '').trim();
          if (firstCol && !/^(company|name|domain|target)$/i.test(firstCol)) {
            extracted.push(firstCol);
          }
        }
      }
      if (extracted.length > 0) {
        const merged = Array.from(
          new Set([
            ...bulkInput.split('\n').map(t => t.trim()).filter(Boolean),
            ...extracted,
          ])
        ).join('\n');
        setBulkInput(merged);
        setTargetError('');
      }
    } catch {
      setTargetError('INVALID_TARGET_FILE');
    }
  };

  // ---------- Exhibitor Extractor: Smart List Parser ----------

  const parseExhibitorPairs = (text: string): { company: string; domain: string }[] => {
    const pairs: { company: string; domain: string }[] = [];
    const seen = new Set<string>();

    text.split(/[\r\n]+/).forEach((rawLine) => {
      const line = rawLine.trim();
      if (!line) return;

      // Handle "Company | domain.com" pipe format
      if (line.includes('|')) {
        const [companyPart, domainPart] = line.split('|').map((s) => s.trim());
        if (companyPart && domainPart) {
          const key = `${companyPart.toLowerCase()}|${domainPart.toLowerCase()}`;
          if (!seen.has(key)) {
            seen.add(key);
            pairs.push({ company: companyPart, domain: domainPart });
          }
        }
      } else if (line.includes('.') && !line.includes(' ')) {
        // Bare domain: domain.com
        const key = `|${line.toLowerCase()}`;
        if (!seen.has(key)) {
          seen.add(key);
          pairs.push({ company: line.split('.')[0], domain: line });
        }
      } else {
        // Bare company name: Acme Corp
        const key = `${line.toLowerCase()}|`;
        if (!seen.has(key)) {
          seen.add(key);
          pairs.push({ company: line, domain: '' });
        }
      }
    });

    return pairs;
  };

  const handleExhibitorPaste = () => {
    if (!exhibitorRawText.trim()) {
      setExhibitorError('PASTE_TEXT_REQUIRED');
      return;
    }
    try {
      const pairs = parseExhibitorPairs(exhibitorRawText);
      if (pairs.length === 0) {
        setExhibitorError('NO_VALID_PAIRS_FOUND');
        return;
      }
      setExhibitorParsed(pairs);
      setExhibitorError('');
    } catch {
      setExhibitorError('PARSE_ERROR');
    }
  };

  const handleExhibitorFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const lower = file.name.toLowerCase();
      let text = '';

      if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
        const buffer = await file.arrayBuffer();
        const workbook = XLSX.read(buffer, { type: 'array' });
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json<unknown[]>(firstSheet, { header: 1 });
        const lines: string[] = [];
        for (const row of rows) {
          if (!Array.isArray(row)) continue;
          lines.push(row.map((cell) => (cell == null ? '' : String(cell))).join(' | '));
        }
        text = lines.join('\n');
      } else {
        text = await file.text();
      }

      const pairs = parseExhibitorPairs(text);
      if (pairs.length === 0) {
        setExhibitorError('NO_VALID_PAIRS_FOUND');
        return;
      }
      setExhibitorParsed(pairs);
      setExhibitorRawText(text);
      setExhibitorError('');
    } catch {
      setExhibitorError('INVALID_EXHIBITOR_FILE');
    }
  };

  const copyToClipboard = (text: string, successMsg: string) => {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setExhibitorError(successMsg);
        setTimeout(() => setExhibitorError(''), 2000);
      })
      .catch(() => setExhibitorError('COPY_FAILED'));
  };

  const addParsedToBatch = () => {
    if (exhibitorParsed.length === 0) return;
    const newLines = exhibitorParsed.map((p) =>
      p.domain ? `${p.company} | ${p.domain}` : p.company
    );
    const merged = Array.from(
      new Set([
        ...bulkInput.split('\n').map((t) => t.trim()).filter(Boolean),
        ...newLines,
      ])
    ).join('\n');
    setBulkInput(merged);
    setShowExhibitorExtractor(false);
    setExhibitorParsed([]);
    setExhibitorRawText('');
  };

  const runBatchTargets = async (
    targets: string[],
    modeType: 'fresh' | 'retry_failed' | 'reverify_incomplete' = 'fresh'
  ) => {
    setLoading(true);
    setApiAlert(null);
    abortRef.current = false;
    const isFresh = modeType === 'fresh';

    if (isFresh) {
      setResults([]);
      setActiveTierInfo(null);
      setBatchIndustry('');
      setStatuses(targets.map(t => ({ name: t, status: 'PENDING' })));
    } else {
      const targetSet = new Set(targets.map(t => t.toLowerCase()));
      setStatuses(prev => {
        const existingKeys = new Set(prev.map(s => s.name.toLowerCase()));
        const updated = prev.map(s =>
          targetSet.has(s.name.toLowerCase()) ? { ...s, status: 'PENDING' as const, error: undefined } : s
        );
        const missing = targets
          .filter(t => !existingKeys.has(t.toLowerCase()))
          .map(t => ({ name: t, status: 'PENDING' as const }));
        return [...updated, ...missing];
      });
    }

    const rolesArray = roles.split(',').map(r => r.trim()).filter(r => r !== '');
    let detectedIndustry = isFresh ? '' : batchIndustry;

    if (targets.length > 0 && discoveryMode === 'companies' && (isFresh || !detectedIndustry)) {
      setAnalyzingIndustry(true);
      try {
        const ctx = await leadGenService.analyzeBatchContext(targets.slice(0, 12), rolesArray, apiMode);
        if (ctx.batchIndustry) {
          detectedIndustry = ctx.batchIndustry;
          setBatchIndustry(ctx.batchIndustry);
        }
      } catch {
        // Non-blocking industry inference
      } finally {
        setAnalyzingIndustry(false);
      }
    }

    const currentResults: LeadGenResult[] = [];
    const CHUNK_SIZE = 3;

    const parseTargetInput = (target: string): TargetInput => {
      const pipeIdx = target.indexOf('|');
      if (pipeIdx !== -1) {
        return {
          company: target.slice(0, pipeIdx).trim(),
          domain: target.slice(pipeIdx + 1).trim(),
        };
      }
      const looksLikeDomain = target.includes('.') && !target.includes(' ');
      return {
        company: looksLikeDomain ? target.split('.')[0] : target,
        domain: looksLikeDomain ? target : '',
      };
    };

    const parseSpeakerInput = (line: string): SpeakerInput => {
      const cleaned = line.trim();
      if (cleaned.includes('|')) {
        const parts = cleaned.split('|').map((p) => p.trim());
        return {
          name: parts[0] || cleaned,
          companyHint: parts[1] || '',
          urlHint: parts[2] || '',
          eventHint: eventContext.trim() || undefined,
        };
      }
      // Support "Name (Company)" format, e.g. "Adrienne Uphoff (Everpure)"
      const parenMatch = cleaned.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
      if (parenMatch) {
        return {
          name: parenMatch[1].trim(),
          companyHint: parenMatch[2].trim(),
          urlHint: '',
          eventHint: eventContext.trim() || undefined,
        };
      }
      // Support "Name - Company" format
      const dashMatch = cleaned.match(/^(.+?)\s+[-–—]\s+(.+)$/);
      if (dashMatch) {
        return {
          name: dashMatch[1].trim(),
          companyHint: dashMatch[2].trim(),
          urlHint: '',
          eventHint: eventContext.trim() || undefined,
        };
      }
      return {
        name: cleaned,
        companyHint: '',
        urlHint: '',
        eventHint: eventContext.trim() || undefined,
      };
    };

    const setChunkStatus = (chunkNames: string[], status: TargetStatus['status'], error?: string) => {
      const nameSet = new Set(chunkNames.map(n => n.toLowerCase()));
      setStatuses(prev =>
        prev.map(s => (nameSet.has(s.name.toLowerCase()) ? { ...s, status, error } : s))
      );
    };

    const sleepWithCountdown = async (seconds: number, chunkNames: string[], label: string) => {
      for (let remaining = seconds; remaining > 0; remaining--) {
        if (abortRef.current) return;
        setChunkStatus(chunkNames, 'PROCESSING', `${label} (${remaining}s)`);
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    };

    const fetchChunkWithRetry = async (
      chunkTargets: TargetInput[],
      chunkNames: string[],
      maxRetries = 3
    ) => {
      let attempts = 0;
      while (attempts <= maxRetries) {
        if (abortRef.current) {
          throw new Error('BATCH_ABORTED');
        }
        try {
          const response = discoveryMode === 'speakers'
            ? await leadGenService.discoverSpeakersBatch(chunkNames.map(parseSpeakerInput), eventContext.trim(), apiMode)
            : await leadGenService.findLeadsBatch(chunkTargets, rolesArray, apiMode, detectedIndustry);
          if (response.meta) {
            if (response.meta.providers) setProviders(response.meta.providers);
            setActiveTierInfo(
              response.meta.grounded
                ? `${response.meta.modelUsed} · Grounded Waterfall`
                : `${response.meta.modelUsed} · Waterfall Verified`
            );
          }
          return response.results;
        } catch (err: any) {
          attempts++;
          const errMessage = typeof err?.message === 'string' ? err.message : '';
          const errStatus = err?.status;
          const isQuotaExhausted = Boolean(err?.isQuotaExhausted);
          const isRateLimit = errStatus === 429 || errMessage.includes('429') || errMessage.includes('RESOURCE_EXHAUSTED');
          const isTransient = errStatus === 500 || errStatus === 502 || errStatus === 503 || errStatus === 504;

          if (isQuotaExhausted && !err?.retryAfterSeconds && attempts > 1) {
            throw err;
          }

          if ((isRateLimit || isTransient) && attempts <= maxRetries && !abortRef.current) {
            const retrySec =
              typeof err?.retryAfterSeconds === 'number' && err.retryAfterSeconds > 0
                ? Math.min(err.retryAfterSeconds + 1, 45)
                : isRateLimit
                  ? 12 * attempts
                  : 4 * attempts;

            await sleepWithCountdown(retrySec, chunkNames, `Rate Cooldown ${attempts}/${maxRetries}`);
            continue;
          }
          throw err;
        }
      }
      return [];
    };

    let haltReason: 'quota' | 'auth' | 'aborted' | null = null;

    for (let start = 0; start < targets.length; start += CHUNK_SIZE) {
      if (abortRef.current) {
        haltReason = 'aborted';
        break;
      }

      const end = Math.min(start + CHUNK_SIZE, targets.length);
      const chunkRaw = targets.slice(start, end);
      const chunkInputs = chunkRaw.map(parseTargetInput);

      setCurrentIndex(start);
      setChunkStatus(chunkRaw, 'PROCESSING');

      try {
        const batchResults = await fetchChunkWithRetry(chunkInputs, chunkRaw);
        currentResults.push(...batchResults);
        // Server handles deduplicated persistence to extracted_leads via service role key.
        setResults(prev => {
          if (modeType !== 'reverify_incomplete') {
            return [...prev, ...batchResults];
          }
          const updated = [...prev];
          for (const nextItem of batchResults) {
            const matchIdx = updated.findIndex(existing => {
              if (!existing) return false;
              if (nextItem.domain && existing.domain) {
                return existing.domain.toLowerCase() === nextItem.domain.toLowerCase();
              }
              return existing.companyName.toLowerCase() === nextItem.companyName.toLowerCase();
            });
            if (matchIdx !== -1) {
              updated[matchIdx] = nextItem;
            } else {
              updated.push(nextItem);
            }
          }
          return updated;
        });
        setChunkStatus(chunkRaw, 'COMPLETED');

        if (end < targets.length && !abortRef.current) {
          const paceMs = apiMode === 'free' ? 3000 : 2000;
          await new Promise(resolve => setTimeout(resolve, paceMs));
        }
      } catch (err: any) {
        const remainingTargets = targets.slice(start);
        if (err?.message === 'BATCH_ABORTED' || abortRef.current) {
          haltReason = 'aborted';
          setChunkStatus(remainingTargets, 'FAILED', 'Stopped by user');
          break;
        }

        const msg = typeof err?.message === 'string' && err.message ? err.message : 'Extraction Error';
        const isQuota = err?.status === 429 || msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED');
        const isAuth =
          err?.status === 403 ||
          err?.code === 'MISSING_API_KEY' ||
          msg.includes('API_KEY') ||
          msg.includes('API key');

        if (isQuota) {
          haltReason = 'quota';
          setApiAlert({
            type: 'quota',
            title: 'Gemini API Quota Limit Reached (429)',
            message:
              'All available free & grounded tiers reached your current API key quota limit. Wait briefly before resuming, or select a billing-enabled API key in Settings > Secrets for higher limits.',
          });
          setChunkStatus(chunkRaw, 'FAILED', 'Quota Exceeded');
          setChunkStatus(targets.slice(end), 'FAILED', 'Halted (Quota Limit)');
          break;
        }

        if (isAuth) {
          haltReason = 'auth';
          setApiAlert({
            type: 'auth',
            title: 'API Key Configuration Required',
            message: 'Verify your Gemini API key in Settings > Secrets and try again.',
          });
          setChunkStatus(remainingTargets, 'FAILED', 'API Key Error');
          break;
        }

        setApiAlert({
          type: 'error',
          title: 'Batch Chunk Error',
          message: msg,
        });
        setChunkStatus(chunkRaw, 'FAILED', msg);
      }
    }

    if (haltReason === 'aborted') {
      setStatuses(prev =>
        prev.map(s => (s.status === 'PENDING' || s.status === 'PROCESSING' ? { ...s, status: 'FAILED', error: 'Stopped' } : s))
      );
    }

    if (currentResults.length > 0) {
      try {
        await persistenceService.saveLeadBatch(targets, currentResults);
      } catch {
        // Persistence optional when Supabase is unconfigured
      }
    }

    setLoading(false);
    setCurrentIndex(-1);
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setHasSubmitted(true);

    if (!isValidEmail(researcherEmail)) {
      setEmailError('VALID_EMAIL_REQUIRED');
      return;
    } else {
      setEmailError('');
    }

    const buildSpeakerLine = (name: string, company: string, domain: string): string => {
      const parts = [name.trim()];
      if (company.trim() || domain.trim()) parts.push(company.trim());
      if (domain.trim()) parts.push(domain.trim());
      return parts.join(' | ');
    };

    const rawLines = bulkInput.split('\n').map(t => t.trim()).filter(Boolean);
    if (discoveryMode === 'speakers' && speakerNameInput.trim()) {
      rawLines.unshift(buildSpeakerLine(speakerNameInput, speakerCompanyInput, speakerDomainInput));
    }

    const seen = new Set<string>();
    const targets = rawLines
      .filter(t => {
        if (!t) return false;
        const key = t.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });

    if (targets.length === 0) {
      setTargetError('AT_LEAST_ONE_TARGET_REQUIRED');
      return;
    } else {
      setTargetError('');
    }

    await runBatchTargets(targets, 'fresh');
  };

  const handleRetryFailed = async () => {
    const failedTargets = statuses.filter(s => s.status === 'FAILED').map(s => s.name);
    if (failedTargets.length === 0 || loading) return;
    await runBatchTargets(failedTargets, 'retry_failed');
  };

  const incompleteTargetsCount = useMemo(
    () =>
      results.filter(
        r => r && r.companyIntel?.verificationStage !== 'SITE_AND_LINKEDIN_VERIFIED'
      ).length,
    [results]
  );

  const handleReverifyIncomplete = async () => {
    if (loading) return;
    const targetsToReverify: string[] = Array.from(
      new Set<string>(
        results
          .filter(r => r && r.companyIntel?.verificationStage !== 'SITE_AND_LINKEDIN_VERIFIED')
          .map(r => (r.domain || r.companyName || '').trim())
          .filter((val): val is string => Boolean(val))
      )
    );
    if (targetsToReverify.length === 0) return;
    await runBatchTargets(targetsToReverify, 'reverify_incomplete');
  };

  const buildExportRows = (applyFilter: boolean) => {
    interface CompanyExportGroup {
      bestScore: number;
      hasValidEmail: boolean;
      companySortKey: string;
      rows: Array<{
        rowOrderScore: number;
        record: Record<string, string>;
      }>;
    }

    const groups: CompanyExportGroup[] = [];

    for (const res of results) {
      if (!res) continue;
      const cleanedCompanyEmails = normalizeAndSortEmails(res.companyIntel?.emails || []);
      const hasContacts = Boolean(
        res.domain ||
        cleanedCompanyEmails.length > 0 ||
        (res.companyIntel?.phones?.length || 0) > 0
      );
      if (applyFilter) {
        if (statusFilter === 'WITH_LEADS' && (res.leads?.length || 0) === 0) continue;
        if (statusFilter === 'VERIFIED_CONTACTS' && !hasContacts && (res.leads?.length || 0) === 0) continue;
        if (statusFilter === 'UNVERIFIED' && (hasContacts || (res.leads?.length || 0) > 0)) continue;
      }

      const brandName = res.companyIntel?.brandName || '';
      const redirectedSite = res.companyIntel?.redirectedDomain || '';
      const industry = res.companyIntel?.industry || batchIndustry || '';
      const linkedinCompany = res.companyIntel?.linkedinCompanyUrl || '';
      const verificationStage = res.companyIntel?.verificationStage || '';
      const missingRoles = res.companyIntel?.rolesMissing?.join(', ') || '';
      const phones = res.companyIntel?.phones?.join(' | ') || '';
      const location = res.companyIntel?.location || '';
      const socials = res.companyIntel?.socialLinks?.join(' | ') || '';

      const leads = res.leads || [];
      const selectedLeads =
        !applyFilter || roleFilter === 'ALL_PROTOCOLS'
          ? leads
          : leads.filter(l => l && l.role === roleFilter);

      const emittedEmails = new Set<string>();
      const companyRows: Array<{ rowOrderScore: number; record: Record<string, string> }> = [];

      // 1. Named decision-maker rows (each row carries strictly 1 single email)
      for (const lead of selectedLeads) {
        const singleLeadEmail = normalizeAndSortEmails([lead.email_placeholder || ''])[0] || '';
        if (singleLeadEmail) emittedEmails.add(singleLeadEmail.toLowerCase());
        const emailScore = singleLeadEmail ? scoreExportEmail(singleLeadEmail) : -1;

        companyRows.push({
          rowOrderScore: (lead.email_type === 'VERIFIED' ? 1000 : 500) + Math.max(0, emailScore),
          record: {
            'Company': res.companyName || 'N/A',
            'Brand Name': brandName,
            'Domain': res.domain || 'Not Verified',
            'Email': singleLeadEmail || 'N/A',
            'Email Category': singleLeadEmail ? classifyEmailCategory(singleLeadEmail) : 'Unavailable',
            'Email Type': singleLeadEmail ? (lead.email_type || 'VERIFIED') : 'UNAVAILABLE',
            'Email Verification Status': lead.email_verified_status || '',
            'Enrichment Source': lead.enrichment_source || '',
            'Lead Name': lead.name || '',
            'Role': lead.role || '',
            'Lead LinkedIn': lead.linkedinUrl || '',
            'Phones': phones,
            'Location': location,
            'Industry': industry,
            'Verification Stage': verificationStage,
            'Missing Roles': missingRoles,
            'Redirected Website': redirectedSite,
            'LinkedIn Company': linkedinCompany,
            'Source': lead.sourceUrl || (res.domain ? `https://${res.domain}` : ''),
            'Social Links': socials,
          },
        });
      }

      // 2. Company-level verified emails: put EACH email on its OWN separate row, ordered by priority
      if (!applyFilter || roleFilter === 'ALL_PROTOCOLS') {
        for (const singleEmail of cleanedCompanyEmails) {
          if (emittedEmails.has(singleEmail.toLowerCase())) continue;
          emittedEmails.add(singleEmail.toLowerCase());
          const emailScore = scoreExportEmail(singleEmail);

          companyRows.push({
            rowOrderScore: 700 + Math.max(0, emailScore),
            record: {
              'Company': res.companyName || 'N/A',
              'Brand Name': brandName,
              'Domain': res.domain || 'Not Verified',
              'Email': singleEmail,
              'Email Category': classifyEmailCategory(singleEmail),
              'Email Type': 'VERIFIED_PUBLIC',
              'Email Verification Status': '',
              'Enrichment Source': 'Google Grounding',
              'Lead Name': '',
              'Role': '',
              'Lead LinkedIn': '',
              'Phones': phones,
              'Location': location,
              'Industry': industry,
              'Verification Stage': verificationStage,
              'Missing Roles': missingRoles,
              'Redirected Website': redirectedSite,
              'LinkedIn Company': linkedinCompany,
              'Source': res.domain ? `https://${res.domain}` : '',
              'Social Links': socials,
            },
          });
        }
      }

      // 3. Fallback single tracking row only if no leads and no public emails exist
      if (companyRows.length === 0) {
        if (applyFilter && roleFilter !== 'ALL_PROTOCOLS') continue;
        companyRows.push({
          rowOrderScore: -1,
          record: {
            'Company': res.companyName || 'N/A',
            'Brand Name': brandName,
            'Domain': res.domain || 'Not Verified',
            'Email': 'N/A',
            'Email Category': 'None',
            'Email Type': 'UNAVAILABLE',
            'Email Verification Status': '',
            'Enrichment Source': '',
            'Lead Name': '',
            'Role': '',
            'Lead LinkedIn': '',
            'Phones': phones,
            'Location': location,
            'Industry': industry,
            'Verification Stage': verificationStage,
            'Missing Roles': missingRoles,
            'Redirected Website': redirectedSite,
            'LinkedIn Company': linkedinCompany,
            'Source': res.domain ? `https://${res.domain}` : '',
            'Social Links': socials,
          },
        });
      }

      companyRows.sort((a, b) => b.rowOrderScore - a.rowOrderScore);
      const bestRowScore = companyRows[0]?.rowOrderScore ?? -1;
      const hasValidEmail = companyRows.some(r => r.record['Email'] && r.record['Email'] !== 'N/A');

      groups.push({
        bestScore: bestRowScore,
        hasValidEmail,
        companySortKey: (res.companyName || res.domain || '').toLowerCase(),
        rows: companyRows,
      });
    }

    // Order companies cleanly: companies with verified emails first (highest priority first), N/A companies at the bottom
    groups.sort((a, b) => {
      if (a.hasValidEmail !== b.hasValidEmail) return a.hasValidEmail ? -1 : 1;
      if (b.bestScore !== a.bestScore) return b.bestScore - a.bestScore;
      return a.companySortKey.localeCompare(b.companySortKey);
    });

    return groups.flatMap(g => g.rows.map(r => r.record));
  };

  const EXPORT_HEADERS = [
    'Company',
    'Brand Name',
    'Domain',
    'Email',
    'Email Category',
    'Email Type',
    'Email Verification Status',
    'Enrichment Source',
    'Lead Name',
    'Role',
    'Lead LinkedIn',
    'Phones',
    'Location',
    'Industry',
    'Verification Stage',
    'Missing Roles',
    'Redirected Website',
    'LinkedIn Company',
    'Source',
    'Social Links',
  ] as const;

  const downloadExcel = () => {
    if (results.length === 0) return;
    const filteredData = buildExportRows(true);
    if (filteredData.length === 0) return;

    const worksheet = XLSX.utils.json_to_sheet(filteredData, {
      header: [...EXPORT_HEADERS],
    });

    // Auto-size columns so email addresses, names, and domains are cleanly readable in Excel
    worksheet['!cols'] = EXPORT_HEADERS.map((header) => {
      const maxLen = filteredData.reduce((max, row) => {
        const val = row[header] ? String(row[header]) : '';
        return Math.max(max, Math.min(val.length, 48));
      }, header.length);
      return { wch: Math.max(maxLen + 3, 14) };
    });

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Leads");
    const suffix = roleFilter === 'ALL_PROTOCOLS' ? 'Full' : roleFilter.replace(/\s+/g, '_');
    XLSX.writeFile(workbook, `LeadGen_Pro_${suffix}_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const downloadAggregateCSV = () => {
    if (results.length === 0) return;
    const allRows = buildExportRows(false);
    if (allRows.length === 0) return;

    const csvRows = [
      EXPORT_HEADERS.join(','),
      ...allRows.map(item => EXPORT_HEADERS.map(h => escapeCsvCell(item[h])).join(','))
    ];

    // Prepend UTF-8 BOM so Microsoft Excel preserves international characters cleanly
    const csvContent = '\uFEFF' + csvRows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `LeadGen_Aggregate_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const downloadAggregateJSON = () => {
    if (results.length === 0) return;

    const payload = {
      timestamp: new Date().toISOString(),
      total_processed: results.length,
      total_leads: results.reduce((acc, r) => acc + (r && r.leads ? r.leads.length : 0), 0),
      data: results
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'LeadGen_Aggregate_' + new Date().toISOString().split('T')[0] + '.json');
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const downloadValidOnlyCSV = () => {
    if (results.length === 0) return;
    const allRows = buildExportRows(false);
    if (allRows.length === 0) return;

    const validRows = allRows.filter(row => {
      const email = (row['Email'] || '').toString().trim();
      const status = (row['Email Verification Status'] || '').toString().toUpperCase();
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return false;
      if (status === 'VALID' || status === 'MX_OK') return true;
      return false;
    });
    if (validRows.length === 0) return;

    const csvRows = [
      EXPORT_HEADERS.join(','),
      ...validRows.map(item => EXPORT_HEADERS.map(h => escapeCsvCell(item[h])).join(','))
    ];

    const csvContent = '\uFEFF' + csvRows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'LeadGen_ValidOnly_' + new Date().toISOString().split('T')[0] + '.csv');
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const totalTargets = bulkInput.split('\n').filter(t => t.trim()).length;

  return (
    <div className="grid grid-cols-12 gap-6 items-start h-full">
      {/* Left Search Sidebar */}
      <aside className="col-span-12 lg:col-span-3 space-y-6 lg:max-h-[calc(100vh-148px)] lg:overflow-y-auto custom-scrollbar lg:pr-1 lg:sticky lg:top-24">
        <div className="glass-panel p-5 space-y-4">
           <div className="flex items-center justify-between gap-2">
             <h3 className="text-xs font-bold text-white uppercase tracking-[0.2em]">
               {discoveryMode === 'speakers' ? 'Speaker Discovery' : 'Waterfall Discovery'}
             </h3>
           </div>

           {/* Discovery Mode Toggle */}
           <div role="tablist" aria-label="LeadGen discovery mode" className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-black/40 border border-white/10">
             <button
               type="button"
               role="tab"
               aria-selected={discoveryMode === 'companies'}
               onClick={() => setDiscoveryMode('companies')}
               className={cn(
                 "py-1.5 px-2 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-1.5",
                 discoveryMode === 'companies'
                   ? "bg-gold-500/20 text-gold-300 border border-gold-400/40"
                   : "text-slate-400 hover:text-white border border-transparent",
               )}
             >
               <Briefcase className="w-3 h-3" /> Companies
             </button>
             <button
               type="button"
               role="tab"
               aria-selected={discoveryMode === 'speakers'}
               onClick={() => setDiscoveryMode('speakers')}
               className={cn(
                 "py-1.5 px-2 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-1.5",
                 discoveryMode === 'speakers'
                   ? "bg-cyan-500/20 text-cyan-300 border border-cyan-400/40"
                   : "text-slate-400 hover:text-white border border-transparent",
               )}
             >
               <Mic className="w-3 h-3" /> Speakers
             </button>
           </div>

           {/* Live Waterfall Provider Status */}
           <div className="flex flex-wrap gap-1.5 pt-0.5">
             {[
               { label: 'Google Grounding', on: providers?.googleGrounding ?? false },
               { label: 'Apollo', on: providers?.apollo ?? false },
               { label: 'Snov', on: providers?.snov ?? false },
               { label: 'QuickEnrich', on: providers?.quickEnrich ?? false },
               { label: 'DNS/MX', on: providers?.dnsMx ?? true },
             ].map((p) => (
               <span
                 key={p.label}
                 className={cn(
                   "inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[8px] font-mono uppercase tracking-wider",
                   p.on
                     ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                     : "border-white/10 bg-white/[0.02] text-slate-500",
                 )}
                 title={p.on ? `${p.label} active` : `${p.label} env key not configured`}
               >
                 <span className={cn("w-1 h-1 rounded-full", p.on ? "bg-emerald-400" : "bg-slate-600")} />
                 {p.label}
               </span>
             ))}
           </div>

           <form onSubmit={handleSearch} className="space-y-4">
              <div>
                <label className="text-[10px] text-slate-500 uppercase block mb-1.5 font-mono">Researcher Identity (Email)</label>
                <div className="relative group">
                  <input 
                    type="text"
                    value={researcherEmail}
                    onChange={e => {
                      setResearcherEmail(e.target.value);
                      if (hasSubmitted) {
                        if (isValidEmail(e.target.value)) setEmailError('');
                        else setEmailError('VALID_EMAIL_REQUIRED');
                      }
                    }}
                    placeholder="identity@protocol.io"
                    className={cn(
                      "w-full input-dark input-dark-icon transition-all",
                      emailError && "border-rose-500/50 bg-rose-500/5 focus:border-rose-500"
                    )}
                  />
                  <Mail className={cn(
                    "absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 pointer-events-none transition-colors",
                    emailError ? "text-rose-500" : "text-slate-500 group-hover:text-gold-400"
                  )} />
                </div>
                <AnimatePresence>
                  {emailError && (
                    <motion.p 
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="text-[9px] text-rose-500 mt-1.5 font-mono uppercase tracking-tighter"
                    >
                      {emailError}
                    </motion.p>
                  )}
                </AnimatePresence>
              </div>

              {discoveryMode === 'speakers' && (
                <div className="space-y-3">
                  <div>
                    <label className="text-[10px] text-slate-400 uppercase block mb-1.5 font-mono">Event / URL Context (Optional)</label>
                    <input
                      type="text"
                      value={eventContext}
                      onChange={(e) => setEventContext(e.target.value)}
                      placeholder="e.g. GreenBiz 27 or https://event.com/speakers"
                      className="w-full input-dark text-xs font-mono"
                    />
                  </div>
                  <div className="p-3 rounded-xl border border-cyan-500/20 bg-cyan-500/[0.04] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[9px] font-mono font-bold uppercase tracking-widest text-cyan-300">
                        Quick Add Speaker
                      </span>
                      <span className="text-[8px] font-mono text-slate-400">Separate Fields</span>
                    </div>
                    <div>
                      <label htmlFor="speaker-name-input" className="text-[9px] text-slate-400 uppercase block mb-1 font-mono">
                        Speaker Name
                      </label>
                      <input
                        id="speaker-name-input"
                        type="text"
                        value={speakerNameInput}
                        onChange={(e) => {
                          setSpeakerNameInput(e.target.value);
                          if (hasSubmitted && e.target.value.trim()) setTargetError('');
                        }}
                        placeholder="e.g. Anne Kelly"
                        className="w-full input-dark text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="speaker-company-input" className="text-[9px] text-slate-400 uppercase block mb-1 font-mono">
                        Company Name
                      </label>
                      <input
                        id="speaker-company-input"
                        type="text"
                        value={speakerCompanyInput}
                        onChange={(e) => setSpeakerCompanyInput(e.target.value)}
                        placeholder="e.g. Ceres"
                        className="w-full input-dark text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="speaker-domain-input" className="text-[9px] text-slate-400 uppercase block mb-1 font-mono">
                        Company Domain or LinkedIn URL
                      </label>
                      <input
                        id="speaker-domain-input"
                        type="text"
                        value={speakerDomainInput}
                        onChange={(e) => setSpeakerDomainInput(e.target.value)}
                        placeholder="e.g. ceres.org or linkedin.com/in/..."
                        className="w-full input-dark text-xs font-mono"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={loading || !speakerNameInput.trim()}
                      onClick={() => {
                        const parts = [speakerNameInput.trim()];
                        if (speakerCompanyInput.trim() || speakerDomainInput.trim()) parts.push(speakerCompanyInput.trim());
                        if (speakerDomainInput.trim()) parts.push(speakerDomainInput.trim());
                        const line = parts.join(' | ');
                        const merged = Array.from(
                          new Set([...bulkInput.split('\n').map(t => t.trim()).filter(Boolean), line])
                        ).join('\n');
                        setBulkInput(merged);
                        setSpeakerNameInput('');
                        setSpeakerCompanyInput('');
                        setSpeakerDomainInput('');
                        setTargetError('');
                      }}
                      className="w-full py-1.5 rounded-lg border border-cyan-400/35 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 text-[10px] font-mono font-bold uppercase tracking-wider disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      + Add Speaker to Batch
                    </button>
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[10px] text-slate-400 uppercase font-mono">
                    {discoveryMode === 'speakers' ? 'Batch Queue (Optional / Bulk)' : 'Targets (One per line)'}
                  </label>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={loading}
                    className="text-[9px] font-mono uppercase tracking-wider text-gold-400 hover:text-gold-300 flex items-center gap-1 disabled:opacity-40"
                    title="Import .txt, .csv, or .xlsx target list"
                  >
                    <Upload className="w-2.5 h-2.5" />
                    Import List
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".txt,.csv,.xlsx,.xls"
                    onChange={handleTargetFileUpload}
                    className="hidden"
                  />
                </div>
                <textarea
                  rows={discoveryMode === 'speakers' ? 3 : 5}
                  value={bulkInput}
                  onChange={e => {
                    setBulkInput(e.target.value);
                    if (hasSubmitted && e.target.value.trim()) setTargetError('');
                  }}
                  placeholder={discoveryMode === 'speakers' ? "Adrienne Uphoff (Everpure)\nJane Doe | Acme Corp | acme.com\nJohn Smith - Event Name" : "google.com\nMicrosoft\napple.io"}
                  className={cn(
                    "w-full input-dark resize-none custom-scrollbar",
                    targetError && "border-rose-500/50 bg-rose-500/5 focus:border-rose-500"
                  )}
                />
                <AnimatePresence>
                  {targetError && (
                    <motion.p 
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="text-[9px] text-rose-500 mt-1 font-mono uppercase tracking-tighter"
                    >
                      {targetError}
                    </motion.p>
                  )}
                </AnimatePresence>
              </div>

              {/* Exhibitor Extractor toggle */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <button
                    type="button"
                    onClick={() => setShowExhibitorExtractor(!showExhibitorExtractor)}
                    disabled={loading}
                    className={cn(
                      "text-[9px] font-mono uppercase tracking-wider flex items-center gap-1 disabled:opacity-40",
                      showExhibitorExtractor ? "text-emerald-400" : "text-gold-400 hover:text-gold-300"
                    )}
                    title="Exhibitor List Importer"
                  >
                    <Download className="w-2.5 h-2.5" />
                    {showExhibitorExtractor ? 'HIDE_EXHIBITOR_EXTRACTOR' : 'EXHIBITOR_EXTRACTOR'}
                  </button>
                </div>
              </div>

              {showExhibitorExtractor && (
                <div className="glass-panel p-3 border-emerald-500/20 bg-emerald-500/5 mt-2 space-y-3">
                  <div>
                    <label className="text-[9px] text-emerald-400/70 uppercase block mb-1 font-mono">1. Bookmarklet (One-Click Extract)</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        readOnly
                        value={EXHIBITOR_BOOKMARKLET}
                        className="flex-1 input-dark text-[8px] font-mono text-emerald-300"
                        onClick={(e) => e.target.select()}
                      />
                      <button
                        type="button"
                        onClick={() => copyToClipboard(EXHIBITOR_BOOKMARKLET, 'BOOKMARKLET_COPIED')}
                        disabled={loading}
                        className="text-[9px] font-mono uppercase text-emerald-400 hover:text-emerald-300 disabled:opacity-40 px-2"
                      >
                        COPY
                      </button>
                    </div>
                    <p className="text-[8px] text-slate-500 mt-1 font-mono uppercase tracking-tighter">
                      Drag to bookmarks bar → click on exhibition site → extracts "Name | domain.com" to clipboard
                    </p>
                  </div>

                  <div>
                    <label className="text-[9px] text-emerald-400/70 uppercase block mb-1 font-mono">2. Paste Raw Text or Upload List</label>
                    <textarea
                      rows={3}
                      value={exhibitorRawText}
                      onChange={e => setExhibitorRawText(e.target.value)}
                      placeholder="Paste exhibitor list here…\nAcme Corp | acme.com\nMicrosoft | microsoft.com\nShopify"
                      className="w-full input-dark text-[9px] resize-none custom-scrollbar"
                    />
                    <div className="flex gap-2 mt-2">
                      <button
                        type="button"
                        onClick={handleExhibitorPaste}
                        disabled={loading}
                        className="flex-1 py-1.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[9px] font-bold uppercase rounded hover:bg-emerald-500/20 disabled:opacity-40 transition-all"
                      >
                        PARSE_PASTED_TEXT
                      </button>
                      <button
                        type="button"
                        onClick={() => exhibitorFileRef.current?.click()}
                        disabled={loading}
                        className="text-[9px] font-mono uppercase tracking-wider text-gold-400 hover:text-gold-300 flex items-center gap-1 disabled:opacity-40 px-2"
                        title="Import .txt or .csv exhibitor list"
                      >
                        <Upload className="w-2.5 h-2.5" />
                        Upload List
                      </button>
                      <input
                        ref={exhibitorFileRef}
                        type="file"
                        accept=".txt,.csv"
                        onChange={handleExhibitorFileUpload}
                        className="hidden"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[9px] text-emerald-400/70 uppercase block mb-1 font-mono">3. Parsed Pairs (Name | domain.com)</label>
                    <div className="max-h-24 overflow-y-auto custom-scrollbar space-y-1 mb-2">
                      {exhibitorParsed.map((p, i) => (
                        <div key={i} className="text-[9px] font-mono text-slate-300 flex justify-between">
                          <span className="text-gold-300">{p.company}</span>
                          <span>{p.domain ? ` | ${p.domain}` : '<no domain>'}</span>
                        </div>
                      ))}
                      {exhibitorParsed.length === 0 && (
                        <p className="text-[9px] text-slate-500 font-mono italic">No pairs parsed yet.</p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={addParsedToBatch}
                        disabled={loading || exhibitorParsed.length === 0}
                        className="flex-1 py-2 bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 text-[9px] font-bold uppercase rounded hover:bg-emerald-500/30 disabled:opacity-40 transition-all"
                      >
                        ADD_TO_BATCH ({exhibitorParsed.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => { setExhibitorParsed([]); setExhibitorRawText(''); setExhibitorError(''); }}
                        className="text-[9px] text-rose-500 hover:text-rose-400 font-mono uppercase px-2"
                      >
                        CLEAR
                      </button>
                    </div>
                  </div>
                  {exhibitorError && (
                    <motion.p
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="text-[9px] text-rose-500 mt-1 font-mono uppercase tracking-tighter"
                    >
                      {exhibitorError}
                    </motion.p>
                  )}
                </div>
              )}
              <div>
                <label htmlFor="leadgen-target-roles" className="text-[10px] text-slate-400 uppercase block mb-1.5 font-mono">
                  Target Decision-Maker Roles
                </label>
                <input
                  id="leadgen-target-roles"
                  value={roles}
                  onChange={e => setRoles(e.target.value)}
                  placeholder="CEO, Owner, Marketing Manager"
                  className="w-full input-dark"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400 uppercase block mb-1.5 font-mono">API Execution Mode</label>
                <select
                  value={apiMode}
                  disabled={loading}
                  onChange={e => setApiMode(e.target.value as ApiTierMode)}
                  className="w-full input-dark text-xs font-mono text-gold-300 disabled:opacity-50"
                >
                  <option value="auto">Auto (Free + Grounded)</option>
                  <option value="free">Free Safe (High Quota)</option>
                  <option value="paid">Grounded (Live Web Search)</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 mt-3 btn-gradient text-[#0a0800] flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {loading ? (
                  <span className="flex flex-col items-center">
                    <Activity className="w-4 h-4 animate-spin mb-0.5" />
                    <span className="text-[9px] animate-pulse">
                      Processing {Math.min(currentIndex + 1, statuses.length || totalTargets)} of {statuses.length || totalTargets}
                    </span>
                  </span>
                ) : (
                  <>
                    <Search className="w-3.5 h-3.5" />
                    <span>{discoveryMode === 'speakers' ? 'Discover Speakers' : 'Start Lead Discovery'}</span>
                  </>
                )}
              </button>
              {loading && (
                <button
                  type="button"
                  onClick={handleStopBatch}
                  className="w-full h-9 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-400 rounded-lg flex items-center justify-center gap-2 text-[10px] font-bold uppercase tracking-widest transition-all font-mono"
                >
                  <Square className="w-3 h-3 fill-current" />
                  STOP_BATCH
                </button>
              )}
           </form>
        </div>

        {results.length > 0 && (
          <div className="glass-panel p-5 border-gold-500/20 bg-gold-500/5">
             <h3 className="text-xs font-bold text-white mb-4 uppercase tracking-[0.2em] flex items-center gap-2">
               <ShieldCheck className="w-3 h-3 text-emerald-400" />
               Consolidated Data
             </h3>
             <div className="space-y-1 mb-4">
                <p className="text-[10px] font-mono text-slate-400">
                  Visible: <span className="text-gold-400">
                    {results.reduce((acc, r) => acc + (r && r.leads ? (roleFilter === 'ALL_PROTOCOLS' ? r.leads.length : r.leads.filter(l => l && l.role === roleFilter).length) : 0), 0)}
                  </span> identities
                </p>
                <p className="text-[10px] font-mono text-slate-600">
                  Total: {results.reduce((acc, r) => acc + (r && r.leads ? r.leads.length : 0), 0)} identities
                </p>
             </div>
             <button 
               onClick={downloadExcel}
               className="w-full py-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-bold uppercase tracking-widest text-[10px] flex items-center justify-center gap-2 hover:bg-emerald-500/20 transition-all rounded-lg"
             >
               <Upload className="w-3 h-3 rotate-180" />
               DOWNLOAD_EXCEL_SHEET
             </button>
          </div>
        )}

        <div className="glass-panel p-5">
          <div className="mb-4 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-xs font-bold text-white uppercase tracking-[0.2em] flex items-center gap-2">
                <Activity className="w-3 h-3 text-gold-400" />
                Batch Progress
              </h3>
              {analyzingIndustry && (
                <p className="text-[9px] font-mono text-amber-300/90 mt-1 animate-pulse">
                  Detecting bulk industry context...
                </p>
              )}
              {!analyzingIndustry && batchIndustry && (
                <p className="text-[9px] font-mono text-emerald-400/90 mt-1 truncate" title={batchIndustry}>
                  Industry: {batchIndustry}
                </p>
              )}
              {activeTierInfo && (
                <p className="text-[9px] font-mono text-gold-400/80 mt-0.5 truncate">
                  {activeTierInfo}
                </p>
              )}
            </div>
            {!loading && (statuses.some(s => s.status === 'FAILED') || incompleteTargetsCount > 0) && (
              <div className="flex flex-col gap-1.5 shrink-0 items-end">
                {statuses.some(s => s.status === 'FAILED') && (
                  <button
                    type="button"
                    onClick={handleRetryFailed}
                    className="px-2 py-1 rounded bg-amber-500/10 border border-amber-500/30 text-[9px] font-mono uppercase text-amber-300 hover:bg-amber-500/20 flex items-center gap-1 transition-colors"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                    Retry
                  </button>
                )}
                {incompleteTargetsCount > 0 && (
                  <button
                    type="button"
                    onClick={handleReverifyIncomplete}
                    className="px-2 py-1 rounded bg-gold-500/10 border border-gold-500/30 text-[9px] font-mono uppercase text-gold-300 hover:bg-gold-500/20 flex items-center gap-1 transition-colors"
                    title="Re-run LinkedIn & Industry Verification for companies with missing roles"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                    Re-Verify ({incompleteTargetsCount})
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="space-y-2 max-h-[300px] overflow-y-auto custom-scrollbar pr-2">
            {statuses.length > 0 ? statuses.map((s, idx) => (
              <div key={idx} className="flex flex-col gap-1 p-2 rounded bg-white/5 border border-white/5">
                <div className="flex items-center justify-between gap-3 text-[10px] font-mono">
                  <span className={cn(
                    "truncate max-w-[120px]",
                    s.status === 'PROCESSING' ? "text-gold-400" : 
                    s.status === 'COMPLETED' ? "text-emerald-400" :
                    s.status === 'FAILED' ? "text-rose-400" : "text-slate-500"
                  )}>
                    {s.name}
                  </span>
                  <span className={cn(
                    "uppercase tracking-tighter text-[8px] font-bold px-1.5 py-0.5 rounded border leading-none",
                    s.status === 'PENDING' && "text-slate-500 border-slate-500/20",
                    s.status === 'PROCESSING' && "text-gold-400 border-gold-400/20 bg-gold-400/10 animate-pulse",
                    s.status === 'COMPLETED' && "text-emerald-400 border-emerald-400/20 bg-emerald-400/10",
                    s.status === 'FAILED' && "text-rose-400 border-rose-400/20 bg-rose-400/10"
                  )}>
                    {s.status}
                  </span>
                </div>
                {s.error && (
                  <span className="text-[7px] font-mono text-slate-500 uppercase italic tracking-widest">{s.error}</span>
                )}
              </div>
            )) : (
              <p className="text-[10px] italic text-slate-600">No active batch sequence...</p>
            )}
          </div>
        </div>
      </aside>

      {/* Main Results Area */}
      <main className="col-span-12 lg:col-span-9 space-y-8">
        <AnimatePresence>
          {apiAlert && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className={cn(
                "glass-panel p-4 border flex items-start justify-between gap-4",
                apiAlert.type === 'quota'
                  ? "border-amber-500/30 bg-amber-500/10"
                  : "border-rose-500/30 bg-rose-500/10"
              )}
            >
              <div className="flex items-start gap-3">
                <AlertTriangle
                  className={cn(
                    "w-5 h-5 shrink-0 mt-0.5",
                    apiAlert.type === 'quota' ? "text-amber-400" : "text-rose-400"
                  )}
                />
                <div className="space-y-1">
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider font-mono">
                    {apiAlert.title}
                  </h4>
                  <p className="text-xs text-slate-300 leading-relaxed">{apiAlert.message}</p>
                  {apiAlert.type === 'quota' && (
                    <a
                      href="https://ai.dev/rate-limit"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block text-[10px] font-mono text-amber-300 underline hover:text-amber-200 mt-1"
                    >
                      Monitor API Usage &amp; Rate Limits
                    </a>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setApiAlert(null)}
                className="text-slate-400 hover:text-white transition-colors p-1"
                aria-label="Dismiss alert"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {results.length > 0 && (
          <div className="space-y-3">
            {batchIndustry && (
              <div className="glass-panel px-4 py-2.5 border-emerald-500/20 bg-emerald-500/5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-mono text-emerald-300">
                  <Briefcase className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="text-slate-400 uppercase text-[10px]">Detected Bulk Industry:</span>
                  <span className="font-semibold text-white">{batchIndustry}</span>
                </div>
                {!loading && incompleteTargetsCount > 0 && (
                  <button
                    type="button"
                    onClick={handleReverifyIncomplete}
                    className="px-3 py-1 rounded-lg bg-gold-500/10 border border-gold-500/30 text-[10px] font-mono uppercase tracking-wider text-gold-300 hover:bg-gold-500/20 flex items-center gap-1.5 transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Re-Verify Incomplete ({incompleteTargetsCount})
                  </button>
                )}
              </div>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="glass-panel px-4 py-3 border-white/5">
                <p className="text-[9px] font-mono uppercase tracking-widest text-slate-500">Processed</p>
                <p className="text-lg font-mono text-white mt-0.5">{results.length}</p>
              </div>
              <div className="glass-panel px-4 py-3 border-gold-500/15">
                <p className="text-[9px] font-mono uppercase tracking-widest text-slate-500">Verified Domains</p>
                <p className="text-lg font-mono text-gold-400 mt-0.5">
                  {results.filter(r => Boolean(r?.domain)).length}
                </p>
              </div>
              <div className="glass-panel px-4 py-3 border-emerald-500/15">
                <p className="text-[9px] font-mono uppercase tracking-widest text-slate-500">Named Leads</p>
                <p className="text-lg font-mono text-emerald-400 mt-0.5">
                  {results.reduce((acc, r) => acc + (r?.leads?.length || 0), 0)}
                </p>
              </div>
              <div className="glass-panel px-4 py-3 border-white/5">
                <p className="text-[9px] font-mono uppercase tracking-widest text-slate-500">Public Contacts</p>
                <p className="text-lg font-mono text-slate-200 mt-0.5">
                  {results.filter(r => (r?.companyIntel?.emails?.length || 0) > 0 || (r?.companyIntel?.phones?.length || 0) > 0).length}
                </p>
              </div>
            </div>

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 glass-panel p-4 border-gold-500/10">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-gold-500/10 rounded-lg">
                  <Search className="w-4 h-4 text-gold-400" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-white uppercase tracking-widest">Active View Filter</h3>
                  <p className="text-[10px] font-mono text-slate-500">Live identity &amp; verification refinement</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <label className="text-[10px] font-mono text-slate-500 uppercase">Status:</label>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                    className="bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-[10px] font-mono text-gold-400 uppercase tracking-widest focus:outline-none focus:border-gold-500/50 transition-all outline-none"
                  >
                    <option value="ALL">ALL_TARGETS</option>
                    <option value="WITH_LEADS">WITH_NAMED_LEADS</option>
                    <option value="VERIFIED_CONTACTS">VERIFIED_DOMAIN_OR_CONTACTS</option>
                    <option value="UNVERIFIED">UNVERIFIED_ONLY</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <label className="text-[10px] font-mono text-slate-500 uppercase">Protocol:</label>
                  <select 
                    value={roleFilter}
                    onChange={(e) => setRoleFilter(e.target.value)}
                    className="bg-black/40 border border-white/10 rounded-lg px-4 py-2 text-[10px] font-mono text-gold-400 uppercase tracking-widest focus:outline-none focus:border-gold-500/50 transition-all custom-scrollbar outline-none"
                  >
                    <option value="ALL_PROTOCOLS">ALL_PROTOCOLS</option>
                    {availableRoles.map(role => (
                      <option key={role} value={role}>{role}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>
        )}

        <AnimatePresence mode="popLayout">
          {results.length > 0 ? (
            results.map((result, resIdx) => {
              if (!result || !result.leads) return null;

              const hasContacts = Boolean(
                result.domain ||
                (result.companyIntel?.emails?.length || 0) > 0 ||
                (result.companyIntel?.phones?.length || 0) > 0
              );
              if (statusFilter === 'WITH_LEADS' && result.leads.length === 0) return null;
              if (statusFilter === 'VERIFIED_CONTACTS' && !hasContacts && result.leads.length === 0) return null;
              if (statusFilter === 'UNVERIFIED' && (hasContacts || result.leads.length > 0)) return null;
              
              const filteredLeads = roleFilter === 'ALL_PROTOCOLS' 
                ? result.leads 
                : result.leads.filter(l => l && l.role === roleFilter);

              if (roleFilter !== 'ALL_PROTOCOLS' && filteredLeads.length === 0) return null;

              return (
                <motion.div 
                  key={result.companyName + resIdx}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="glass-panel p-6"
                >
                  <div className="flex justify-between items-start mb-4 pb-4 border-b border-white/5 gap-4">
                    <div>
                      <h2 className="text-xl font-light text-white tracking-tight flex items-center gap-3 flex-wrap">
                        {result.companyName}
                        {result.companyIntel?.brandName &&
                          result.companyIntel.brandName.toLowerCase() !== result.companyName.toLowerCase() && (
                            <span className="text-xs font-mono text-slate-400 font-normal">
                              ({result.companyIntel.brandName})
                            </span>
                          )}
                        <span className="text-[8px] font-mono bg-gold-400/10 text-gold-400 px-2 py-0.5 rounded border border-gold-400/20 uppercase tracking-widest leading-none">
                          TARGET_{resIdx + 1}
                        </span>
                        {result.companyIntel?.verificationStage === 'SITE_AND_LINKEDIN_VERIFIED' && (
                          <span className="text-[8px] font-mono bg-emerald-500/10 text-emerald-300 px-2 py-0.5 rounded border border-emerald-500/25 uppercase tracking-widest leading-none inline-flex items-center gap-1">
                            <CheckCircle2 className="w-2.5 h-2.5" />
                            Verified
                          </span>
                        )}
                        {result.companyIntel?.verificationStage === 'SITE_VERIFIED_ROLES_MISSING' && (
                          <span className="text-[8px] font-mono bg-amber-500/10 text-amber-300 px-2 py-0.5 rounded border border-amber-500/25 uppercase tracking-widest leading-none">
                            Site Verified · Roles Pending
                          </span>
                        )}
                        {result.companyIntel?.secondPassExecuted && (
                          <span className="text-[8px] font-mono bg-sky-500/10 text-sky-300 px-2 py-0.5 rounded border border-sky-500/25 uppercase tracking-widest leading-none">
                            2nd Pass Checked
                          </span>
                        )}
                      </h2>
                      <div className="text-[10px] text-slate-500 mt-1.5 uppercase tracking-widest font-bold flex items-center gap-3 flex-wrap">
                        <span className="inline-flex items-center gap-1.5">
                          Domain:{' '}
                          {result.domain ? (
                            <a
                              href={`https://${result.domain.replace(/^https?:\/\//i, '')}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-gold-400 hover:underline lowercase font-mono inline-flex items-center gap-1"
                            >
                              {result.domain}
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          ) : (
                            <span className="text-slate-500 italic">Not Verified</span>
                          )}
                        </span>
                        {result.companyIntel?.redirectedDomain &&
                          result.companyIntel.redirectedDomain.toLowerCase() !== result.domain.toLowerCase() && (
                            <a
                              href={`https://${result.companyIntel.redirectedDomain.replace(/^https?:\/\//i, '')}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[9px] font-mono lowercase px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/25 text-amber-300 hover:bg-amber-500/20 inline-flex items-center gap-1"
                            >
                              Redirects → {result.companyIntel.redirectedDomain}
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                        {result.companyIntel?.industry && (
                          <span className="text-[9px] font-mono normal-case px-2 py-0.5 rounded bg-white/5 border border-white/10 text-slate-300 inline-flex items-center gap-1">
                            <Briefcase className="w-2.5 h-2.5 text-gold-400" />
                            {result.companyIntel.industry}
                          </span>
                        )}
                      </div>
                      {result.companyIntel?.rolesMissing && result.companyIntel.rolesMissing.length > 0 && (
                        <p className="text-[10px] font-mono text-amber-300/80 mt-1.5">
                          Missing target roles: {result.companyIntel.rolesMissing.join(', ')}
                        </p>
                      )}
                      {result.statusDetail && filteredLeads.length > 0 && (
                        <p className="text-[10px] font-mono text-slate-400 mt-1">{result.statusDetail}</p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                       <span className="text-[9px] font-mono text-gold-500/60 uppercase">Found: {filteredLeads.length}</span>
                    </div>
                  </div>

                  {/* Verified Company Intelligence Bar */}
                  {result.companyIntel && (
                    result.companyIntel.emails.length > 0 ||
                    result.companyIntel.phones.length > 0 ||
                    result.companyIntel.location ||
                    result.companyIntel.linkedinCompanyUrl ||
                    result.companyIntel.socialLinks.length > 0
                  ) && (
                    <div className="mb-5 p-3.5 rounded-xl bg-black/30 border border-white/5 flex flex-wrap gap-x-6 gap-y-2 text-[11px] font-mono">
                      {result.companyIntel.emails.length > 0 && (
                        <div className="flex items-center gap-2 text-emerald-300">
                          <Mail className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span>{result.companyIntel.emails.join(' · ')}</span>
                        </div>
                      )}
                      {result.companyIntel.phones.length > 0 && (
                        <div className="flex items-center gap-2 text-slate-300">
                          <Phone className="w-3.5 h-3.5 text-gold-400 shrink-0" />
                          <span>{result.companyIntel.phones.join(' · ')}</span>
                        </div>
                      )}
                      {result.companyIntel.location && (
                        <div className="flex items-center gap-2 text-slate-400">
                          <MapPin className="w-3.5 h-3.5 text-gold-500/70 shrink-0" />
                          <span>{result.companyIntel.location}</span>
                        </div>
                      )}
                      {(result.companyIntel.linkedinCompanyUrl || result.companyIntel.socialLinks.length > 0) && (
                        <div className="flex items-center gap-2 flex-wrap">
                          {result.companyIntel.linkedinCompanyUrl && sanitizeExternalUrl(result.companyIntel.linkedinCompanyUrl) && (
                            <a
                              href={sanitizeExternalUrl(result.companyIntel.linkedinCompanyUrl)!}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2 py-0.5 rounded bg-sky-500/10 border border-sky-500/30 text-[10px] text-sky-300 hover:bg-sky-500/20 transition-colors inline-flex items-center gap-1"
                            >
                              LinkedIn Company
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                          {result.companyIntel.socialLinks.slice(0, 3).map((sUrl, sIdx) => {
                            const safeSocial = sanitizeExternalUrl(sUrl);
                            if (!safeSocial || safeSocial === result.companyIntel?.linkedinCompanyUrl) return null;
                            const label = safeSocial.includes('linkedin')
                              ? 'LinkedIn'
                              : safeSocial.includes('facebook')
                                ? 'Facebook'
                                : safeSocial.includes('instagram')
                                  ? 'Instagram'
                                  : 'Social';
                            return (
                              <a
                                key={sIdx}
                                href={safeSocial}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[10px] text-gold-300 hover:border-gold-500/40 transition-colors"
                              >
                                {label}
                              </a>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {filteredLeads.map((lead, i) => (
                      <LeadCard key={i} lead={lead} />
                    ))}
                    {filteredLeads.length === 0 && (
                      <div className="col-span-full py-6 px-4 text-center text-slate-400 font-mono text-[11px] bg-white/[0.02] rounded-xl border border-white/5">
                        {result.statusDetail || "No verified decision-maker profiles found for selected protocols."}
                      </div>
                    )}
                  </div>

                  {result.companyIntel?.groundingSources && result.companyIntel.groundingSources.length > 0 && (
                    <div className="mt-5 pt-3 border-t border-white/5 flex flex-wrap items-center gap-2">
                      <span className="text-[9px] font-mono uppercase tracking-widest text-slate-500">Web Sources:</span>
                      {result.companyIntel.groundingSources.slice(0, 4).map((src, idx) => (
                        <a
                          key={idx}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[10px] font-mono text-gold-400/80 hover:text-gold-300 underline truncate max-w-[220px]"
                          title={src.title}
                        >
                          {src.title}
                        </a>
                      ))}
                    </div>
                  )}
                </motion.div>
              );
            })
          ) : !loading && (
            <div className="glass-panel p-10 min-h-[420px] flex flex-col items-center justify-center text-center border border-white/10">
              <div className="w-14 h-14 rounded-2xl border border-gold-400/25 bg-gold-500/10 flex items-center justify-center mb-4">
                <Globe className="w-7 h-7 text-gold-400" />
              </div>
              <h3 className="text-base font-semibold text-white">
                {discoveryMode === 'speakers' ? 'Ready for Speaker Discovery' : 'Ready for Lead Discovery'}
              </h3>
              <p className="text-xs text-slate-400 max-w-md mt-2 leading-relaxed">
                {discoveryMode === 'speakers'
                  ? 'Paste speaker names (optionally with company or event hint) on the left to discover verified emails and LinkedIn profiles.'
                  : 'Enter company names or domains (or import a CSV/XLSX list) on the left. Results include verified contacts, MX status, and one-click Excel/CSV export.'}
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-2 text-[10px] font-mono text-slate-300">
                <span className="px-2.5 py-1 rounded-lg border border-white/10 bg-white/[0.03]">1. Paste targets</span>
                <span className="px-2.5 py-1 rounded-lg border border-white/10 bg-white/[0.03]">2. Set decision-maker roles</span>
                <span className="px-2.5 py-1 rounded-lg border border-white/10 bg-white/[0.03]">3. Run &amp; export Valid Only</span>
              </div>
            </div>
          )}
          
          {loading && (
             <motion.div 
               initial={{ opacity: 0 }}
               animate={{ opacity: 1 }}
               className="glass-panel p-6 border-dashed border-gold-500/30 animate-pulse flex items-center justify-center py-20"
             >
                <div className="text-center space-y-4">
                   <Activity className="w-8 h-8 text-gold-400 mx-auto animate-spin" />
                   <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-gold-400">Exfiltrating Data for Target {currentIndex + 1}...</p>
                </div>
             </motion.div>
          )}
        </AnimatePresence>

        {/* Console-style summary at top of results if multiple */}
        {results.length > 0 && (
          <div className="bg-black/60 border border-white/10 rounded-2xl overflow-hidden mt-8">
            <div className="flex items-center px-4 py-2 border-b border-white/10 justify-between bg-white/[0.02]">
              <span className="text-[10px] font-mono text-emerald-400 uppercase tracking-widest flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                Aggregate Data stream
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={downloadAggregateCSV}
                  className="flex items-center gap-1.5 px-3 py-1 rounded bg-emerald-500/10 border border-emerald-500/20 text-[9px] font-mono font-bold uppercase tracking-wider text-emerald-400 hover:bg-emerald-500/20 hover:border-emerald-500/40 transition-all cursor-pointer"
                  title="Download as structured CSV"
                >
                  <FileSpreadsheet className="w-3 h-3" />
                  Save CSV
                </button>
                <button
                  onClick={downloadAggregateJSON}
                  className="flex items-center gap-1.5 px-3 py-1 rounded bg-gold-500/10 border border-gold-500/20 text-[9px] font-mono font-bold uppercase tracking-wider text-gold-400 hover:bg-gold-500/20 hover:border-gold-500/40 transition-all cursor-pointer"
                  title="Download raw JSON"
                >
                  <Download className="w-3 h-3" />
                  Save JSON
                </button>
                <button
                  onClick={downloadValidOnlyCSV}
                  className="flex items-center gap-1.5 px-3 py-1 rounded bg-blue-500/10 border border-blue-500/20 text-[9px] font-mono font-bold uppercase tracking-wider text-blue-400 hover:bg-blue-500/20 hover:border-blue-500/40 transition-all cursor-pointer"
                  title="Download only VALID and MX_OK leads as CSV"
                >
                  <Mail className="w-3 h-3" />
                  Export Valid Only (CSV)
                </button>
              </div>
            </div>
            <div className="p-4">
              <pre className="terminal-text whitespace-pre-wrap max-h-48 overflow-y-auto custom-scrollbar">
                {JSON.stringify({
                  timestamp: new Date().toISOString(),
                  total_processed: results.length,
                  total_leads: results.reduce((acc, r) => acc + (r && r.leads ? r.leads.length : 0), 0),
                  data: results
                }, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};


const KEEP_ALIVE_FALLBACK = (
  <div className="flex justify-center py-20">
    <Activity className="h-8 w-8 animate-spin text-gold-400" />
  </div>
);

interface SectionViewProps {
  id: SectionId;
  role?: string | null;
  allowedSections: SectionId[];
}

const SectionView = ({ id, role, allowedSections }: SectionViewProps) => {
  switch (id) {
    case 'digitaloffice':
      return (
        <React.Suspense fallback={KEEP_ALIVE_FALLBACK}>
          <DigitalOffice />
        </React.Suspense>
      );
    case 'leadgen':
      return <LeadFinder />;
    case 'showops':
      return (
        <React.Suspense fallback={KEEP_ALIVE_FALLBACK}>
          <ShowOperations />
        </React.Suspense>
      );
    case 'pricing':
      return (
        <React.Suspense fallback={KEEP_ALIVE_FALLBACK}>
          <PricingRates />
        </React.Suspense>
      );
    case 'agents':
      return (
        <React.Suspense fallback={KEEP_ALIVE_FALLBACK}>
          <AgentsSkills />
        </React.Suspense>
      );
    case 'superadmin':
      return (
        <React.Suspense fallback={KEEP_ALIVE_FALLBACK}>
          <SuperAdmin role={role} allowedSections={allowedSections} />
        </React.Suspense>
      );
  }
};

export default function App() {
  const [officeAuthed, setOfficeAuthed] = useState(false);
  const [officeAuthChecked, setOfficeAuthChecked] = useState(false);
  const [officeRole, setOfficeRole] = useState<string>('');
  const [officeAllowedSections, setOfficeAllowedSections] = useState<SectionId[]>([]);
  const [officeUserEmail, setOfficeUserEmail] = useState<string | null>(null);
  const [officeUserName, setOfficeUserName] = useState<string | null>(null);
  const [officeLoginError, setOfficeLoginError] = useState('');
  const [officeLoginBusy, setOfficeLoginBusy] = useState(false);
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [screenSharingAdmin, setScreenSharingAdmin] = useState(false);
  const adminShareStreamRef = useRef<MediaStream | null>(null);
  const adminShareTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopAdminScreenShare = async () => {
    if (adminShareTimerRef.current) {
      clearInterval(adminShareTimerRef.current);
      adminShareTimerRef.current = null;
    }
    adminShareStreamRef.current?.getTracks().forEach((t) => t.stop());
    adminShareStreamRef.current = null;
    setScreenSharingAdmin(false);
    try {
      await fetch('/api/office/screen-share/stop', { method: 'POST', credentials: 'include' });
    } catch {
      // Ignore cleanup network errors
    }
  };

  const toggleAdminScreenShare = async () => {
    if (screenSharingAdmin) {
      await stopAdminScreenShare();
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) return;
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      adminShareStreamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      track?.addEventListener('ended', () => { void stopAdminScreenShare(); });

      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      await video.play();

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const sendFrame = () => {
        if (!ctx || !video.videoWidth || !video.videoHeight) return;
        const scale = Math.min(1, 960 / video.videoWidth);
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.52);
        void fetch('/api/office/screen-share/frame', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            dataUrl,
            name: officeUserName || officeRole || 'Team Member',
            email: officeUserEmail || '',
            section: activeSection,
          }),
        }).catch(() => undefined);
      };

      setScreenSharingAdmin(true);
      sendFrame();
      adminShareTimerRef.current = setInterval(sendFrame, 2000);
    } catch {
      setScreenSharingAdmin(false);
    }
  };

  useEffect(() => () => {
    if (adminShareTimerRef.current) clearInterval(adminShareTimerRef.current);
    adminShareStreamRef.current?.getTracks().forEach((t) => t.stop());
  }, []);

  const subdomainSection = useMemo(() => getSubdomainSection(), []);
  const pathSection = useMemo(() => getPathSection(), []);
  const pathSectionForAuth = useMemo(() => pathSection ?? subdomainSection, [pathSection, subdomainSection]);
  const [activeSection, setActiveSection] = useState<SectionId>(pathSection ?? subdomainSection ?? 'digitaloffice');
  const [sidebarOpen, setSidebarOpen] = useState(true);

  useEffect(() => {
    let active = true;
    const checkSession = async () => {
      try {
        const response = await fetch('/api/office/me', {
          cache: 'no-store',
          credentials: 'include',
        });
        if (!response.ok) throw new Error(`Unable to verify office session (${response.status})`);
        const payload = await response.json();
        if (active) {
          setOfficeAuthed(payload.authenticated === true);
          setOfficeRole(typeof payload.role === 'string' ? payload.role : '');
          setOfficeAllowedSections(mapBackendToFrontendSections(payload.allowed_sections));
          setOfficeUserEmail(typeof payload.email === 'string' ? payload.email : null);
          setOfficeUserName(typeof payload.name === 'string' ? payload.name : null);
        }
      } catch {
        if (active) setOfficeAuthed(false);
      } finally {
        if (active) setOfficeAuthChecked(true);
      }
    };
    void checkSession();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!officeAuthed) return;
    const pingPresence = () => {
      void fetch('/api/office/presence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          section: activeSection,
          name: officeUserName || (officeRole === 'super_admin' ? 'Super Admin' : 'Team Member'),
          email: officeUserEmail || '',
        }),
      }).catch(() => undefined);
    };
    pingPresence();
    const timer = setInterval(pingPresence, 20_000);
    return () => clearInterval(timer);
  }, [officeAuthed, activeSection, officeUserName, officeUserEmail, officeRole]);

  const effectiveAllowedSections = useMemo<SectionId[]>(() => {
    if (officeRole === 'super_admin') return SECTION_IDS;
    return officeAllowedSections.filter((s) => s !== 'superadmin');
  }, [officeRole, officeAllowedSections]);

  const pathAuthorized =
    !pathSectionForAuth || effectiveAllowedSections.includes(pathSectionForAuth);

  // Redirect legacy subdomain URLs (e.g. agents.qgstore.shop) to the unified path
  // (e.g. qgstore.shop/agents) so all modules share one app instance and one env set.
  useEffect(() => {
    const host = window.location.hostname.toLowerCase();
    const parts = host.split('.');
    const isSubdomain = parts.length >= 3 && parts.slice(-2).join('.') === 'qgstore.shop' && parts[0] && parts[0] !== 'www';
    if (isSubdomain && pathSection) {
      const target = `https://qgstore.shop/${pathSection === 'digitaloffice' ? 'office' : Object.entries(PATH_SECTION_MAP).find(([, v]) => v === pathSection)?.[0] ?? ''}${window.location.pathname}${window.location.search}`;
      if (target && !target.includes('//')) {
        window.location.replace(target);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!officeAuthed) return;
    if (effectiveAllowedSections.length > 0 && !effectiveAllowedSections.includes(activeSection)) {
      setActiveSection(effectiveAllowedSections[0]);
    }
  }, [officeAuthed, effectiveAllowedSections, activeSection]);

  useEffect(() => {
    const onPopState = () => {
      const next = getPathSection() ?? getSubdomainSection();
      if (next && effectiveAllowedSections.includes(next)) {
        setActiveSection(next);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [effectiveAllowedSections]);

  const handleOfficeLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setOfficeLoginBusy(true);
    setOfficeLoginError('');
    try {
      const response = await fetch('/api/office/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        cache: 'no-store',
        body: JSON.stringify({ username: loginUsername, password: loginPassword }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Unable to sign in.');
      if (payload.authenticated !== true) throw new Error('Invalid username or password.');
      setOfficeAuthed(true);
      setOfficeRole(typeof payload.role === 'string' ? payload.role : '');
      setOfficeAllowedSections(mapBackendToFrontendSections(payload.allowed_sections));
      setOfficeUserEmail(typeof payload.email === 'string' ? payload.email : null);
      setOfficeUserName(typeof payload.name === 'string' ? payload.name : null);
      setLoginUsername('');
      setLoginPassword('');
    } catch (error) {
      setOfficeLoginError(error instanceof Error ? error.message : 'Unable to sign in.');
    } finally {
      setOfficeLoginBusy(false);
    }
  };

  const handleOfficeLogout = async () => {
    try {
      const response = await fetch('/api/office/logout', {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
      });
      if (!response.ok) throw new Error(`Logout failed (${response.status})`);
    } catch {
      // Ignore logout errors; local state is cleared regardless.
    }
    setOfficeAuthed(false);
    setOfficeRole('');
    setOfficeAllowedSections([]);
    setOfficeUserEmail(null);
    setOfficeUserName(null);
    setLoginUsername('');
    setLoginPassword('');
    setOfficeLoginError('');
  };

  const isOfficePath = Boolean(pathSection || subdomainSection) || window.location.pathname.replace(/\/+$/, '') === OFFICE_ROUTE;

  return (
    <div className="min-h-screen relative overflow-x-hidden font-sans selection:bg-gold-500/30 selection:text-white">
      {/* Immersive Atmosphere Blobs */}
      <div className="fixed top-[-10%] left-[-10%] w-[40%] h-[40%] bg-gold-900/20 rounded-full blur-[140px] pointer-events-none animate-pulse" />
      <div className="fixed bottom-[-5%] right-[-5%] w-[30%] h-[30%] bg-gold-900/15 rounded-full blur-[100px] pointer-events-none" />
      <div className="fixed top-[40%] right-[10%] w-[20%] h-[20%] bg-gold-500/5 rounded-full blur-[120px] pointer-events-none" />

      {/* Public root route: clean, no Sidebar, no admin/agent chrome */}
      {!isOfficePath && (
        <>
          <main className="pt-24 pb-20 px-8 max-w-screen-2xl mx-auto min-h-screen">
            <div className="text-center py-32">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/5 px-4 py-1.5 border border-white/10 mb-6">
                <span className="w-2 h-2 rounded-full bg-gold-500 animate-pulse" />
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Public Gateway</span>
              </div>
              <h1 className="text-5xl md:text-6xl font-bold text-white tracking-tight mb-6">
                LeadGen <span className="text-gold-400 italic">Pro</span>
              </h1>
              <p className="text-lg text-slate-400 max-w-2xl mx-auto mb-10 leading-relaxed">
                Enterprise-grade lead generation agent with AI search grounding and brand architecture intelligence.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                <a
                  href={OFFICE_ROUTE}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-gold-500 text-black font-bold rounded-lg text-sm tracking-wide hover:bg-gold-400 transition-colors"
                >
                  <LockKeyhole size={16} /> Admin access
                </a>
              </div>
            </div>
          </main>
        </>
      )}

      {isOfficePath && !officeAuthChecked && (
        <main className="pt-20 px-8 max-w-screen-2xl mx-auto min-h-screen flex items-center justify-center">
          <div className="text-center">
            <Activity className="h-8 w-8 animate-spin text-gold-400 mb-3" />
            <p className="text-slate-400 text-sm">Verifying administrator session…</p>
          </div>
        </main>
      )}
      {isOfficePath && officeAuthChecked && !officeAuthed && (
        <section className="fixed inset-0 z-50 flex items-center justify-center bg-[#0a0800]/90 backdrop-blur-sm">
          <div className="w-full max-w-sm p-6 rounded-lg border border-white/10 bg-[#0a0800]/60 text-center shadow-2xl">
            <div className="office-auth-mark"><LockKeyhole size={24} /></div>
            <h2 className="mt-4 text-xl font-bold text-white tracking-widest">Admin <em className="text-gold-400">access</em></h2>
            <p className="text-slate-400 text-sm mb-6">Sign in to enter the Digital Office. This workspace is private.</p>
            <form className="space-y-3" onSubmit={handleOfficeLogin}>
              <label className="text-[10px] uppercase tracking-wider text-slate-400 font-bold flex flex-col gap-1">
                <span>Username</span>
                <input
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-gold-500"
                  autoComplete="off"
                  required
                  maxLength={128}
                  value={loginUsername}
                  onChange={(event) => setLoginUsername(event.target.value)}
                  placeholder="Office username"
                />
              </label>
              <label className="text-[10px] uppercase tracking-wider text-slate-400 font-bold flex flex-col gap-1">
                <span>Password</span>
                <input
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-gold-500"
                  type="password"
                  autoComplete="new-password"
                  required
                  maxLength={1024}
                  value={loginPassword}
                  onChange={(event) => setLoginPassword(event.target.value)}
                  placeholder="Your password"
                />
              </label>
              {officeLoginError && <div className="text-[11px] text-red-400 mb-2">{officeLoginError}</div>}
              <button
                type="submit"
                className="w-full px-4 py-2 bg-gold-500 text-black font-bold rounded hover:bg-gold-400 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                disabled={officeLoginBusy}
              >
                {officeLoginBusy ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" /> Verifying…
                  </>
                ) : (
                  <>
                    <LockKeyhole size={15} /> Enter Office
                  </>
                )}
              </button>
              <div className="text-[10px] text-slate-500 mt-2">Session encrypted · Private access only</div>
            </form>
          </div>
        </section>
      )}

      {isOfficePath && officeAuthed && (
        <>
          {/* Top Navigation Rail (Immersive Branding) */}
          <nav className="fixed top-0 left-0 w-full h-20 px-5 sm:px-8 flex justify-between items-center z-50 bg-[#0a0800]/85 backdrop-blur-xl border-b border-white/10">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setSidebarOpen((prev) => !prev)}
                className="h-10 w-10 rounded-xl border border-white/10 bg-white/5 flex items-center justify-center text-slate-200 hover:text-gold-400 hover:border-gold-400/40 hover:bg-gold-500/10 transition-colors"
                title={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
                aria-label={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
              >
                {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
              <div className="h-10 w-10 bg-gradient-to-br from-gold-400 to-amber-600 rounded-xl flex items-center justify-center shadow-[0_0_25px_rgba(212,175,55,0.3)]">
                <Activity className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-lg sm:text-xl font-bold text-white tracking-widest uppercase flex items-baseline gap-1">
                  LeadGen <span className="text-gold-400 text-sm italic font-light tracking-[0.2em] relative top-[-2px]">Pro</span>
                </h1>
                <div className="flex items-center gap-2 text-[9px] uppercase tracking-[0.25em] text-slate-400 font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
                  {(() => {
                    const displaySub = Object.entries(SUBDOMAIN_SECTION_MAP).find(([, sec]) => sec === activeSection)?.[0];
                    return displaySub ? `${displaySub}.qgstore.shop` : 'qgstore.shop';
                  })()}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl border border-white/10 bg-white/[0.04]">
                <ShieldCheck className={cn('w-4 h-4', officeRole === 'super_admin' ? 'text-gold-400' : 'text-cyan-400')} />
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-white">
                  {officeRole === 'super_admin' ? 'Super Admin' : officeRole || 'Member'}
                </span>
                {(officeUserEmail || officeUserName) && (
                  <span className="text-[10px] text-slate-400 font-mono uppercase tracking-wider opacity-80">· {officeUserEmail || officeUserName}</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => void toggleAdminScreenShare()}
                title={screenSharingAdmin ? 'Stop sharing your screen with Super Admin support' : 'Share your screen with Super Admin for live support (consent-based)'}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-[11px] font-mono font-bold uppercase tracking-wider transition-colors cursor-pointer',
                  screenSharingAdmin
                    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300 animate-pulse'
                    : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-gold-400/40 hover:text-gold-300',
                )}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span className="hidden md:inline">{screenSharingAdmin ? 'Sharing · Stop' : 'Share Screen'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleOfficeLogout()}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 hover:text-white text-xs font-mono font-bold uppercase tracking-wider transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </nav>
        </>
      )}

      {isOfficePath && officeAuthed && (
        <>
          {/* Primary Command Viewport */}
          <main className="pt-20 pb-16 relative z-10 min-h-screen flex">
            <Sidebar
              active={activeSection}
              onSelect={setActiveSection}
              open={sidebarOpen}
              onToggle={() => setSidebarOpen((prev) => !prev)}
              role={officeRole}
              allowedSections={effectiveAllowedSections}
            />
            <div
              className={cn(
                'flex-1 min-w-0 relative min-h-screen px-5 sm:px-8 py-6 transition-all duration-300',
                sidebarOpen ? 'lg:ml-72' : 'ml-0',
              )}
            >
              {!pathAuthorized ? (
                <div className="max-w-md mx-auto mt-20 p-6 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-center">
                  <LockKeyhole className="w-8 h-8 text-rose-400 mx-auto mb-3" />
                  <h2 className="text-lg font-bold text-white">Access Restricted</h2>
                  <p className="text-xs text-slate-300 mt-2">
                    Your account role does not have permission to open this workspace module.
                  </p>
                </div>
              ) : (
                <div className="flex-1 min-h-screen w-full">
                  {effectiveAllowedSections.map((id) => (
                    <div
                      key={id}
                      className={cn(
                        'w-full flex-1 min-w-0',
                        activeSection === id ? '' : 'hidden',
                      )}
                    >
                      <SectionView
                        id={id}
                        role={officeRole}
                        allowedSections={effectiveAllowedSections}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </main>
        </>
      )}

      {isOfficePath && officeAuthed && (
        <>
          {/* Bottom Status Ticker (Immersive Theme) */}
          <footer className="fixed bottom-0 left-0 w-full px-8 py-4 bg-black/60 backdrop-blur-2xl border-t border-white/5 flex justify-between items-center z-50">
        <div className="flex gap-10">
          <div className="flex items-center gap-3">
             <div className="w-1.5 h-1.5 bg-gold-400 rounded-full shadow-[0_0_8px_cyan]" />
             <div className="flex flex-col">
               <span className="text-[8px] uppercase tracking-widest text-slate-500 font-bold font-mono">Telemetry_Latency</span>
               <span className="text-[10px] text-white font-mono">42ms_Synchronized</span>
             </div>
          </div>
          <div className="flex items-center gap-3">
             <div className="w-1.5 h-1.5 bg-emerald-400 rounded-full shadow-[0_0_8px_#10b981]" />
             <div className="flex flex-col">
               <span className="text-[8px] uppercase tracking-widest text-slate-500 font-bold font-mono">Protocol_Encryption</span>
               <span className="text-[10px] text-white font-mono">AES-256_RSA_Bit</span>
             </div>
          </div>
          <div className="hidden md:flex items-center gap-3">
             <Activity className="w-3 h-3 text-slate-600" />
             <div className="flex flex-col">
               <span className="text-[8px] uppercase tracking-widest text-slate-500 font-bold font-mono">Search_Grounding</span>
               <span className="text-[10px] text-white font-mono uppercase italic tracking-tighter">Verified</span>
             </div>
          </div>
        </div>

        <div className="text-[9px] font-mono text-slate-500 uppercase tracking-widest font-bold opacity-30 select-none">
          Secure_Command_Shell_01 // Sess_ID: AI_LGEN_884P
        </div>
          </footer>
        </>
      )}
    </div>
  );
}


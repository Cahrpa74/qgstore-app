const ITALIAN_PEC_DOMAINS = [
  'pec.it',
  'legalmail.it',
  'postecert.it',
  'arubapec.it',
  'pec.aruba.it',
  'cert.legalmail.it',
];

const SYSTEM_NOISE_PATTERNS = [
  'webseite_kontakt',
  'applikation',
  'noreply',
  'no-reply',
  'donotreply',
  'sentry',
  'mailer-daemon',
  'postmaster',
];

const GENERIC_ROLE_REGEX =
  /^(info|sales|contact|support|admin|office|hello|hr|hrm|export|import|inquiry|inquiries|accounts|accounting|billing|marketing|ir|investor|international|aftersales|acquisti|achizitii|finance|legal|press|media|jobs|careers|team|service|help|mail|webmaster|postmaster)([._-]?[a-z0-9]{0,12})?$/i;

export function decodeRawTextForEmails(raw: string): string {
  if (!raw) return '';
  let text = raw
    // فك تشفير Unicode مثل \u003e و \u003c
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    // فك تشفير HTML entities الشائعة
    .replace(/&#64;|&#x40;/gi, '@')
    .replace(/&#46;|&#x2e;/gi, '.')
    .replace(/&nbsp;|&amp;|&lt;|&gt;|&quot;/gi, ' ')
    // فك تشفير المسافات %20
    .replace(/%20/gi, ' ');

  try {
    text = decodeURIComponent(text);
  } catch {
    // تجاهل لو النص فيه % غير صالحة
  }

  // استبدال فواصل HTML و JSON بمسافات عشان ما تلزقش في الإيميل
  return text.replace(/[<>"'\\;,()[\]{}]/g, ' ');
}

export function sanitizeAndFilterEmail(email: string): string | null {
  if (!email) return null;

  let cleaned = email
    .trim()
    .toLowerCase()
    .replace(/^(mailto:|email\.|mail\.|%20|u003e|u003c)+/gi, '')
    .replace(/[.,;:!?)]+$/, '')
    .trim();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned)) return null;

  const [localPart, domain] = cleaned.split('@');
  if (!localPart || !domain) return null;

  // رفض أكواد الهاش الطويلة (مثل MD5)
  if (/^[0-9a-f]{16,}$/i.test(localPart)) return null;

  // رفض إيميلات التوجيه البرمجي والسبام الداخلي
  if (SYSTEM_NOISE_PATTERNS.some((p) => localPart.includes(p))) return null;

  // رفض الإيميلات الطويلة جداً التي تحتوي على 3 شرطات سفلية أو أكثر
  if (localPart.length > 35 && (localPart.match(/_/g) || []).length >= 3) return null;

  // رفض دومينات البريد القانوني الإيطالي (PEC)
  if (ITALIAN_PEC_DOMAINS.some((pec) => domain === pec || domain.endsWith('.' + pec))) {
    return null;
  }

  return cleaned;
}

export function isGenericRoleEmail(email: string): boolean {
  if (!email) return false;
  const [localPart = ''] = email.trim().toLowerCase().split('@');
  return GENERIC_ROLE_REGEX.test(localPart);
}
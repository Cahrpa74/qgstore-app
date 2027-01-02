import { FormEvent, KeyboardEvent, MouseEvent as ReactMouseEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Bot,
  Check,
  Crosshair,
  ExternalLink,
  FileText,
  MessageSquare,
  Mic,
  MicOff,
  Monitor,
  Paperclip,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import type { BrowserSpeechRecognition } from '../../types';

type AgentName =
  | 'App Builder'
  | 'UI & 3D Designer'
  | 'Security & Deploy'
  | 'AI Architect & Scout'
  | 'LeadGen & Verify'
  | 'Locator'
  | 'Pricing'
  | 'Sales Agent'
  | 'Client Closer & Follow-Up';

type AgentStatus = 'idle' | 'working' | 'error' | 'done';

interface AgentState {
  agent_name: AgentName;
  status: AgentStatus;
  current_task: string;
  updated_at: string;
}

interface ActionPreview {
  id: string;
  type: string;
  agent: string;
  summary: string;
  payload_preview: Record<string, unknown>;
  required_scope: string;
  missing_env: string[];
  expires_at: string;
}

interface DraftAttachment {
  id: string;
  kind: 'image' | 'text';
  name: string;
  size: number;
  mime?: string;
  data?: string; // base64 (images)
  text?: string; // extracted text
  preview?: string; // data URL thumbnail
  note?: string; // appended to the message text
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  provider?: string;
  attachmentNames?: string[];
  actions?: ActionPreview[];
}

const MAX_ATTACHMENTS = 4;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_TOTAL_IMAGE_BYTES = 9 * 1024 * 1024; // keeps the JSON body under the server's 15mb limit
const MAX_TEXT_CHARS = 20000;
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const TEXT_EXTS = ['csv', 'txt', 'md', 'json', 'css', 'html', 'htm', 'js', 'jsx', 'ts', 'tsx', 'java', 'xml', 'yml', 'yaml'];
const ACCEPT_ATTR = '.png,.jpg,.jpeg,.webp,.csv,.xlsx,.docx,.txt,.css,.html,.js,.ts,.java,.json';

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Unable to read file.'));
    reader.readAsDataURL(file);
  });
}

/** Extracts text from a .docx (zip) using the built-in DecompressionStream; no fake output. */
async function extractDocxText(file: File): Promise<string> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DOCX is not supported in this browser (no DecompressionStream). Export as TXT instead.');
  }
  const buf = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(buf.buffer);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Not a valid DOCX file.');
  const entries = view.getUint16(eocd + 10, true);
  let ptr = view.getUint32(eocd + 16, true);
  for (let n = 0; n < entries; n++) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break;
    const method = view.getUint16(ptr + 10, true);
    const compSize = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localOffset = view.getUint32(ptr + 42, true);
    const entryName = new TextDecoder().decode(buf.subarray(ptr + 46, ptr + 46 + nameLen));
    if (entryName === 'word/document.xml') {
      const lhNameLen = view.getUint16(localOffset + 26, true);
      const lhExtraLen = view.getUint16(localOffset + 28, true);
      const start = localOffset + 30 + lhNameLen + lhExtraLen;
      const raw = buf.subarray(start, start + compSize);
      let xmlBytes: Uint8Array;
      if (method === 0) xmlBytes = raw;
      else if (method === 8) {
        const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        xmlBytes = new Uint8Array(await new Response(stream).arrayBuffer());
      } else throw new Error('Unsupported DOCX compression method.');
      const xml = new TextDecoder().decode(xmlBytes);
      return xml
        .replace(/<w:tab\/>/g, '\t')
        .replace(/<\/w:p>/g, '\n')
        .replace(/<w:br\/>/g, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
        .trim();
    }
    ptr += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error('DOCX has no readable document body.');
}

interface AgentMeta {
  name: AgentName;
  short: string;
  role: string;
  mission: string;
  accentBadge: string;
  accentBorder: string;
  starterPrompts: string[];
  skillRefs?: string[];
}

const AGENTS_META: AgentMeta[] = [
  {
    name: 'App Builder',
    short: 'AB',
    role: 'Application Engineer',
    mission: 'React dashboard architecture, TypeScript, Express APIs, and safe builds.',
    accentBadge: 'bg-section-office/15 text-section-office border-section-office/30',
    accentBorder: 'border-section-office/40',
    starterPrompts: [
      'Review our latest auth session flow and list any edge cases.',
      'Suggest the cleanest way to add a new protected API endpoint.',
    ],
  },
  {
    name: 'UI & 3D Designer',
    short: 'UI',
    role: 'UI/UX & 3D Designer (Full-Site)',
    mission: 'Full-site design & code scope across Cahrpa74/qgstore-app (CSS, Tailwind, components, 2D/3D office, all subdomains), enforcing Impeccable anti-slop craft & Obsidian & Gold tokens.',
    accentBadge: 'bg-gold-300/15 text-gold-300 border-gold-300/30',
    accentBorder: 'border-gold-300/40',
    starterPrompts: [
      'Audit our dashboard spacing, contrast, and craft floor using Impeccable guidelines.',
      'Propose a targeted CSS or Tailwind refinement PR across the active layout.',
      'Review the 3D Executive Villa floor for hierarchy, lighting, and WebGL fallback compliance.',
    ],
    skillRefs: ['impeccable', 'ui-ux-design-system', 'ui-ux-pro-max'],
  },
  {
    name: 'Security & Deploy',
    short: 'SD',
    role: 'Security & Deploy Specialist',
    mission: 'Hostinger deployments, subdomain SSL, RBAC isolation, and cookie security.',
    accentBadge: 'bg-section-admin/15 text-section-admin border-section-admin/30',
    accentBorder: 'border-section-admin/40',
    starterPrompts: [
      'Verify our subdomain cookie and RBAC checklist for *.qgstore.shop.',
      'Give me a pre-deploy verification checklist for Hostinger.',
    ],
  },
  {
    name: 'AI Architect & Scout',
    short: 'AI',
    role: 'AI Architect & Scout',
    mission: 'Model routing (Gemini / Groq / Mistral), skills orchestration, and agent workflows.',
    accentBadge: 'bg-section-agents/15 text-section-agents border-section-agents/30',
    accentBorder: 'border-section-agents/40',
    starterPrompts: [
      'Recommend the best fallback chain across Gemini, Groq, and Mistral.',
      'How should we structure reusable skills for our team workflows?',
    ],
  },
  {
    name: 'LeadGen & Verify',
    short: 'LV',
    role: 'LeadGen & Email Verification',
    mission: 'QuickEnrich extraction, role filtering, and strict valid-only Mailshake hygiene.',
    accentBadge: 'bg-section-radar/15 text-section-radar border-section-radar/30',
    accentBorder: 'border-section-radar/40',
    starterPrompts: [
      'What decision-maker titles should we prioritize for European trade shows?',
      'Outline our quarantine rules for risky vs invalid emails before Mailshake.',
    ],
  },
  {
    name: 'Locator',
    short: 'LO',
    role: '24/7 Trade-Show Intake',
    mission: 'Extract show dates, venues, official links, and exhibitor signals into Show Briefs.',
    accentBadge: 'bg-section-ops/15 text-section-ops border-section-ops/30',
    accentBorder: 'border-section-ops/40',
    starterPrompts: [
      'Give me a clean Show Brief template ready for handoff to Pricing.',
      'What signals confirm an exhibitor list is worth scraping first?',
    ],
  },
  {
    name: 'Pricing',
    short: 'PR',
    role: 'Hotel Pricing Analyst',
    mission: 'Compare Convention vs Direct rates, distances, and TBO / Travellanda wholesale inventory.',
    accentBadge: 'bg-section-pricing/15 text-section-pricing border-section-pricing/30',
    accentBorder: 'border-section-pricing/40',
    starterPrompts: [
      'How should we structure a Con vs TBO vs Exclusive rate comparison sheet?',
      'Flag the key cancellation deadline checks before quoting a corporate block.',
    ],
  },
  {
    name: 'Sales Agent',
    short: 'SA',
    role: 'Outreach & Mailshake Specialist',
    mission: 'Exhibitor outreach campaigns, follow-up cadences, and warm lead qualification.',
    accentBadge: 'bg-warning/15 text-warning border-warning/30',
    accentBorder: 'border-warning/40',
    starterPrompts: [
      'Draft a concise cold outreach email for trade-show exhibitors needing rooms.',
      'Suggest a 3-step follow-up sequence for exhibitors who opened twice.',
    ],
  },
  {
    name: 'Client Closer & Follow-Up',
    short: 'CC',
    role: 'Client Closer & Follow-Up',
    mission: 'Tailored warm replies, TBO/Travellanda deadline tracking, and SignNow closeouts.',
    accentBadge: 'bg-brand-teal/15 text-brand-teal border-brand-teal/30',
    accentBorder: 'border-brand-teal/40',
    starterPrompts: [
      'Draft a warm reply confirming room availability and SignNow next steps.',
      'Give me a closeout checklist before a free-cancellation deadline expires.',
    ],
  },
];

const STORAGE_KEY = 'qgstore_agent_chats_v1';

function loadStoredChats(): Record<string, ChatMessage[]> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function formatFreshness(updatedAt: string, now: number): string {
  const timestamp = Date.parse(updatedAt);
  if (!Number.isFinite(timestamp)) return 'ready';
  const seconds = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (seconds < 5) return 'just now';
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  return `${Math.floor(minutes / 60)}h ago`;
}

function statusChip(status: AgentStatus): string {
  if (status === 'working') return 'bg-success/15 text-success border-success/40';
  if (status === 'done') return 'bg-info/15 text-info border-info/40';
  if (status === 'error') return 'bg-danger/15 text-danger border-danger/40';
  return 'bg-surface-elev-2/50 text-ink-secondary border-border';
}

export default function AgentsSkills() {
  const [agents, setAgents] = useState<AgentState[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<AgentName>('App Builder');
  const [chatsByAgent, setChatsByAgent] = useState<Record<string, ChatMessage[]>>(() => loadStoredChats());
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState('');
  const [statusError, setStatusError] = useState('');
  const [statusNotice, setStatusNotice] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [now, setNow] = useState(Date.now());
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [attachments, setAttachments] = useState<DraftAttachment[]>([]);
  const [attachError, setAttachError] = useState('');
  const [sharing, setSharing] = useState(false);
  const [supportMode, setSupportMode] = useState(false);
  const [actionStates, setActionStates] = useState<Record<string, { status: 'running' | 'done' | 'error' | 'dismissed'; text: string }>>({});
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const voiceBaseDraftRef = useRef('');
  const [listening, setListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState<'en-US' | 'ar-EG'>(() => {
    try {
      return window.localStorage.getItem('qgstore_voice_lang') === 'ar-EG' ? 'ar-EG' : 'en-US';
    } catch {
      return 'en-US';
    }
  });

  const stopVoice = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore stop errors if already stopped.
    }
    recognitionRef.current = null;
    setListening(false);
  }, []);

  const toggleVoiceLang = () => {
    const next: 'en-US' | 'ar-EG' = voiceLang === 'en-US' ? 'ar-EG' : 'en-US';
    if (listening) stopVoice();
    setVoiceLang(next);
    try {
      window.localStorage.setItem('qgstore_voice_lang', next);
    } catch {
      // Ignore storage errors.
    }
  };

  const toggleVoice = () => {
    if (listening) {
      stopVoice();
      return;
    }
    setAttachError('');
    const SpeechCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechCtor) {
      setAttachError('Voice recognition is not supported in this browser. Use Chrome or Edge.');
      return;
    }
    try {
      const recognition = new SpeechCtor();
      recognition.lang = voiceLang;
      recognition.continuous = true;
      recognition.interimResults = true;
      voiceBaseDraftRef.current = draft.trim() ? `${draft.trim()} ` : '';
      recognition.onresult = (event) => {
        let finalChunk = '';
        let interimChunk = '';
        for (let i = 0; i < event.results.length; i += 1) {
          const piece = event.results[i]?.[0]?.transcript ?? '';
          if (event.results[i]?.isFinal) finalChunk += piece;
          else interimChunk += piece;
        }
        const combined = `${voiceBaseDraftRef.current}${finalChunk}${interimChunk}`.slice(0, 4000);
        setDraft(combined);
      };
      recognition.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setAttachError('Microphone permission denied. Enable mic access in your browser.');
        } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
          setAttachError(`Voice input error: ${event.error}`);
        }
        setListening(false);
        recognitionRef.current = null;
      };
      recognition.onend = () => {
        setListening(false);
        recognitionRef.current = null;
      };
      recognitionRef.current = recognition;
      setListening(true);
      recognition.start();
    } catch {
      setListening(false);
      recognitionRef.current = null;
      setAttachError('Unable to start voice recognition.');
    }
  };

  const stopShare = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    window.__qgLiveScreenActive = false;
    setSharing(false);
    setSupportMode(false);
  }, []);

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    window.__qgLiveScreenActive = false;
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore unmount stop errors.
    }
    recognitionRef.current = null;
  }, []);

  useEffect(() => {
    if (sharing && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      void videoRef.current.play().catch(() => undefined);
    }
  }, [sharing]);

  const startShare = async () => {
    setAttachError('');
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setAttachError('Screen sharing is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = stream;
      stream.getVideoTracks()[0]?.addEventListener('ended', stopShare);
      window.__qgLiveScreenActive = true;
      setSharing(true);
    } catch (err) {
      const denied = err instanceof DOMException && (err.name === 'NotAllowedError' || err.name === 'AbortError');
      setAttachError(denied ? 'Screen share was cancelled or permission was denied.' : 'Unable to start screen share.');
    }
  };

  const addAttachment = (item: DraftAttachment): boolean => {
    let ok = true;
    setAttachments((prev) => {
      const imageBytes = prev.filter((a) => a.kind === 'image').reduce((sum, a) => sum + a.size, 0);
      if (prev.length >= MAX_ATTACHMENTS) {
        setAttachError(`You can attach at most ${MAX_ATTACHMENTS} files per message.`);
        ok = false;
        return prev;
      }
      if (item.kind === 'image' && imageBytes + item.size > MAX_TOTAL_IMAGE_BYTES) {
        setAttachError('Total image size per message is limited to 9 MB.');
        ok = false;
        return prev;
      }
      return [...prev, item];
    });
    return ok;
  };

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files) return;
    setAttachError('');
    for (const file of Array.from(files)) {
      const ext = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : '';
      if (file.size > MAX_FILE_BYTES) {
        setAttachError(`${file.name} is larger than 5 MB.`);
        continue;
      }
      try {
        const id = `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        if (IMAGE_TYPES.includes(file.type)) {
          const dataUrl = await readAsDataUrl(file);
          addAttachment({ id, kind: 'image', name: file.name, size: file.size, mime: file.type, data: dataUrl.split(',')[1] || '', preview: dataUrl });
        } else if (ext === 'xlsx') {
          const XLSX = await import('xlsx');
          const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
          const text = wb.SheetNames.slice(0, 3)
            .map((sheet) => `## Sheet: ${sheet}\n${XLSX.utils.sheet_to_csv(wb.Sheets[sheet])}`)
            .join('\n\n')
            .slice(0, MAX_TEXT_CHARS);
          if (!text.trim()) throw new Error('Spreadsheet has no readable cells.');
          addAttachment({ id, kind: 'text', name: file.name, size: file.size, text });
        } else if (ext === 'docx') {
          const text = (await extractDocxText(file)).slice(0, MAX_TEXT_CHARS);
          if (!text) throw new Error('DOCX has no readable text.');
          addAttachment({ id, kind: 'text', name: file.name, size: file.size, text });
        } else if (TEXT_EXTS.includes(ext)) {
          const text = (await file.text()).slice(0, MAX_TEXT_CHARS);
          if (!text.trim()) throw new Error('File is empty.');
          addAttachment({ id, kind: 'text', name: file.name, size: file.size, text });
        } else {
          setAttachError(`${file.name}: unsupported file type.`);
        }
      } catch (err) {
        setAttachError(`${file.name}: ${err instanceof Error ? err.message : 'could not be read.'}`);
      }
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handlePreviewClick = async (event: ReactMouseEvent<HTMLVideoElement>) => {
    if (!supportMode) return;
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const rect = video.getBoundingClientRect();
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const scale = Math.min(rect.width / vw, rect.height / vh); // object-contain
    const offsetX = (rect.width - vw * scale) / 2;
    const offsetY = (rect.height - vh * scale) / 2;
    const sx = (event.clientX - rect.left - offsetX) / scale;
    const sy = (event.clientY - rect.top - offsetY) / scale;
    if (sx < 0 || sy < 0 || sx > vw || sy > vh) return;
    const x = Math.round(sx);
    const y = Math.round(sy);
    const k = Math.min(1, 1280 / vw);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(vw * k);
    canvas.height = Math.round(vh * k);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const cx = x * k;
    const cy = y * k;
    const r = Math.max(14, canvas.width * 0.015);
    ctx.lineWidth = Math.max(3, canvas.width * 0.003);
    ctx.strokeStyle = '#facc15';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.moveTo(cx - r * 1.6, cy);
    ctx.lineTo(cx + r * 1.6, cy);
    ctx.moveTo(cx, cy - r * 1.6);
    ctx.lineTo(cx, cy + r * 1.6);
    ctx.stroke();
    ctx.shadowBlur = 0;
    const label = `(${x}, ${y})`;
    ctx.font = `bold ${Math.max(14, Math.round(canvas.width * 0.014))}px monospace`;
    const tw = ctx.measureText(label).width;
    const lx = Math.min(cx + r + 6, canvas.width - tw - 10);
    const ly = Math.max(cy - r - 6, 22);
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillRect(lx - 4, ly - 16, tw + 8, 22);
    ctx.fillStyle = '#facc15';
    ctx.fillText(label, lx, ly);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    const base64 = dataUrl.split(',')[1] || '';
    const size = Math.floor((base64.length * 3) / 4);
    if (size > MAX_FILE_BYTES) {
      setAttachError('Captured frame is too large; share a smaller window.');
      return;
    }
    setAttachError('');
    addAttachment({
      id: `att-${Date.now()}`,
      kind: 'image',
      name: `screen-point-${x}x${y}.jpg`,
      size,
      mime: 'image/jpeg',
      data: base64,
      preview: dataUrl,
      note: `User pointed at (${x}, ${y}) of ${vw}x${vh} screen`,
    });
  };

  const handleActionDecision = async (action: ActionPreview, dismiss: boolean) => {
    setActionStates((prev) => ({ ...prev, [action.id]: { status: 'running', text: dismiss ? 'Dismissing…' : 'Executing…' } }));
    try {
      const response = await fetch('/api/office/agent-execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action_id: action.id, dismiss }),
      });
      const payload = await response.json().catch(() => ({}));
      if (dismiss) {
        setActionStates((prev) => ({ ...prev, [action.id]: { status: 'dismissed', text: 'Dismissed.' } }));
        return;
      }
      if (!response.ok) throw new Error(payload.error || `Execution failed (${response.status}).`);
      setActionStates((prev) => ({ ...prev, [action.id]: { status: 'done', text: String(payload.result || 'Executed.') } }));
    } catch (err) {
      setActionStates((prev) => ({ ...prev, [action.id]: { status: 'error', text: err instanceof Error ? err.message : 'Execution failed.' } }));
    }
  };

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(chatsByAgent));
    } catch {
      // Ignore storage quota errors.
    }
  }, [chatsByAgent]);

  const fetchAgents = useCallback(async () => {
    setStatusError('');
    try {
      const response = await fetch('/api/agent-status', {
        cache: 'no-store',
        credentials: 'include',
      });
      if (response.status === 401) {
        setStatusError('Session expired. Please sign in again.');
        return;
      }
      if (!response.ok) throw new Error(`Unable to load agent roster (${response.status}).`);
      const payload = await response.json();
      const rows = Array.isArray(payload.agents) ? payload.agents : [];
      setAgents(
        AGENTS_META.map((meta) => {
          const row = rows.find((r: Record<string, unknown>) => r.agent_name === meta.name) || {};
          return {
            agent_name: meta.name,
            status: (row.status as AgentStatus) || 'idle',
            current_task: String(row.current_task || ''),
            updated_at: String(row.updated_at || new Date().toISOString()),
          };
        }),
      );
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unable to load agent roster.');
    }
  }, []);

  useEffect(() => {
    void fetchAgents();
  }, [fetchAgents]);

  const activeMeta = useMemo(
    () => AGENTS_META.find((m) => m.name === selectedAgent) ?? AGENTS_META[0],
    [selectedAgent],
  );
  const activeState = useMemo(
    () => agents.find((a) => a.agent_name === selectedAgent),
    [agents, selectedAgent],
  );
  const activeMessages = useMemo(
    () => chatsByAgent[selectedAgent] ?? [],
    [chatsByAgent, selectedAgent],
  );

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [selectedAgent, activeMessages.length, sending]);

  const handleStatusTrigger = async (status: AgentStatus) => {
    setUpdatingStatus(true);
    setStatusNotice('');
    try {
      const response = await fetch('/api/agent-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          agent_name: selectedAgent,
          status,
          current_task: `Status updated to ${status}`,
        }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || `Update failed (${response.status})`);
      }
      setStatusNotice(`${selectedAgent} marked ${status}.`);
      setTimeout(() => setStatusNotice(''), 2500);
      await fetchAgents();
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unable to update status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const sendMessage = async (textToSend: string) => {
    if (listening) stopVoice();
    const sendAttachments = attachments;
    const notes = sendAttachments.map((a) => a.note).filter(Boolean).join('. ');
    const trimmed = [textToSend.trim(), notes].filter(Boolean).join('\n\n').slice(0, 4000);
    if ((!trimmed && sendAttachments.length === 0) || sending) return;

    const targetAgent = selectedAgent;
    const priorHistory = (chatsByAgent[targetAgent] ?? []).slice(-14).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed || 'Please review the attached file(s).',
      createdAt: new Date().toISOString(),
      attachmentNames: sendAttachments.length ? sendAttachments.map((a) => a.name) : undefined,
    };

    setChatsByAgent((prev) => ({
      ...prev,
      [targetAgent]: [...(prev[targetAgent] ?? []), userMsg],
    }));
    setDraft('');
    setAttachments([]);
    setAttachError('');
    setChatError('');
    setSending(true);

    try {
      const response = await fetch('/api/office/agent-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          agent_name: targetAgent,
          message: trimmed,
          history: priorHistory,
          attachments: sendAttachments.map((a) =>
            a.kind === 'image'
              ? { kind: 'image', name: a.name, mime: a.mime, data: a.data }
              : { kind: 'text', name: a.name, text: a.text },
          ),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (response.status === 401) {
        throw new Error('Session expired. Please sign in again.');
      }
      if (!response.ok) {
        throw new Error(payload.error || `Agent chat failed (${response.status}).`);
      }
      const replyText = String(payload.reply || payload.message || payload.response || '').trim();
      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: replyText || 'Received. Share more specifics so I can execute the next step.',
        createdAt: new Date().toISOString(),
        provider: typeof payload.provider === 'string' ? payload.provider : undefined,
        actions: Array.isArray(payload.action_previews) ? (payload.action_previews as ActionPreview[]) : undefined,
      };
      setChatsByAgent((prev) => ({
        ...prev,
        [targetAgent]: [...(prev[targetAgent] ?? []), assistantMsg],
      }));
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Failed to reach agent.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void sendMessage(draft);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void sendMessage(draft);
    }
  };

  const handleClearChat = () => {
    setChatsByAgent((prev) => ({ ...prev, [selectedAgent]: [] }));
    setChatError('');
  };

  const activeCount = agents.filter((a) => a.status === 'working').length;

  return (
    <section className="space-y-4">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-border bg-glass backdrop-blur-xl px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-section-agents/15 border border-section-agents/30 flex items-center justify-center text-section-agents">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-ink tracking-wide">Agents &amp; Skills Chat Hub</h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono uppercase bg-gold-500/15 text-gold-300 border border-gold-400/30">
                UI/UX Skill Active
              </span>
            </div>
            <p className="text-xs text-ink-secondary">
              Private 1-on-1 channels for all {AGENTS_META.length} specialists in a single unified tab.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border bg-surface/60 text-[11px] font-mono text-ink-secondary">
            <span className={cn('w-2 h-2 rounded-full', activeCount > 0 ? 'bg-success animate-pulse' : 'bg-ink-muted')} />
            {activeCount} Working
          </span>
          <button
            type="button"
            onClick={() => void fetchAgents()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-surface-elev-2/50 text-[11px] font-mono text-ink-secondary hover:border-border-hover hover:text-ink transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Sync
          </button>
        </div>
      </header>

      {statusError && (
        <div className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-2.5 text-xs font-mono text-danger flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" /> {statusError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[310px_minmax(0,1fr)] gap-4 min-h-[640px]">
        <aside className="rounded-2xl border border-border bg-surface-elev/90 backdrop-blur-xl flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between">
            <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-ink-secondary">
              Direct Channels
            </span>
            <span className="text-[10px] font-mono text-ink-muted">{AGENTS_META.length} Agents</span>
          </div>

          <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-1">
            {AGENTS_META.map((meta) => {
              const state = agents.find((a) => a.agent_name === meta.name);
              const status: AgentStatus = state?.status || 'idle';
              const isSelected = selectedAgent === meta.name;
              const msgCount = (chatsByAgent[meta.name] ?? []).length;

              return (
                <button
                  key={meta.name}
                  type="button"
                  onClick={() => {
                    setSelectedAgent(meta.name);
                    setChatError('');
                  }}
                  className={cn(
                    'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border text-left transition-all',
                    isSelected
                      ? cn('bg-surface-elev-2/80 text-ink shadow-md', meta.accentBorder)
                      : 'bg-transparent border-transparent text-ink-secondary hover:bg-surface-elev-2/40 hover:border-border',
                  )}
                >
                  <div
                    className={cn(
                      'w-9 h-9 rounded-lg border flex items-center justify-center text-xs font-mono font-bold shrink-0',
                      meta.accentBadge,
                    )}
                  >
                    {meta.short}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold truncate">{meta.name}</span>
                      {msgCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-surface-elev-3 text-[10px] font-mono text-ink-secondary">
                          {msgCount}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <span className="text-[10px] text-ink-muted truncate">{meta.role}</span>
                      <span
                        className={cn(
                          'w-2 h-2 rounded-full shrink-0',
                          status === 'working'
                            ? 'bg-success animate-pulse'
                            : status === 'error'
                              ? 'bg-danger'
                              : status === 'done'
                                ? 'bg-info'
                                : 'bg-ink-muted',
                        )}
                        title={status}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        <div className="rounded-2xl border border-border bg-surface-elev/90 backdrop-blur-xl flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-border bg-gradient-to-r from-surface-elev-2/50 to-transparent flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className={cn(
                  'w-10 h-10 rounded-xl border flex items-center justify-center text-xs font-mono font-bold shrink-0',
                  activeMeta.accentBadge,
                )}
              >
                {activeMeta.short}
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-bold text-ink">{activeMeta.name}</h3>
                  <span className={cn('px-2 py-0.5 rounded-full border text-[10px] font-mono uppercase', statusChip(activeState?.status || 'idle'))}>
                    {activeState?.status || 'idle'}
                  </span>
                  {activeMeta.skillRefs?.length && (
                    <span className="px-2 py-0.5 rounded-full border border-gold-400/30 bg-gold-500/10 text-[9px] font-mono text-gold-300 uppercase tracking-tighter">
                      Impeccable Active
                    </span>
                  )}
                  <span className="text-[10px] font-mono text-ink-muted">
                    {formatFreshness(activeState?.updated_at || '', now)}
                  </span>
                </div>
                <p className="text-xs text-ink-secondary mt-0.5">{activeMeta.mission}</p>
                {activeMeta.skillRefs?.length && (
                  <div className="mt-1.5 flex items-center gap-1.5 text-[9px] font-mono text-ink-muted">
                    <span className="w-0.5 h-0.5 rounded-full bg-gold-400/50" />
                    {activeMeta.skillRefs.join(' · ')}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => void handleStatusTrigger('working')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-success/30 bg-success/10 text-[10px] font-mono text-success hover:bg-success/20 disabled:opacity-50"
              >
                <Activity className="w-3 h-3" /> Working
              </button>
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => void handleStatusTrigger('done')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-info/30 bg-info/10 text-[10px] font-mono text-info hover:bg-info/20 disabled:opacity-50"
              >
                <Check className="w-3 h-3" /> Done
              </button>
              <button
                type="button"
                onClick={() => window.open(window.location.href, 'qg_agent_chat', 'width=520,height=820')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-surface-elev-2/50 text-[10px] font-mono text-ink-secondary hover:border-border-hover hover:text-gold-300 transition-colors"
                title="Open chat in a pop-out window"
              >
                <ExternalLink className="w-3 h-3" /> Pop-Out
              </button>
              <button
                type="button"
                disabled={activeMessages.length === 0}
                onClick={handleClearChat}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-surface-elev-2/50 text-[10px] font-mono text-ink-secondary hover:border-danger/40 hover:text-danger disabled:opacity-40"
                title="Clear private chat"
              >
                <Trash2 className="w-3 h-3" /> Clear
              </button>
            </div>
          </div>

          {statusNotice && (
            <div className="px-5 py-2 bg-success/10 border-b border-success/20 text-[11px] font-mono text-success">
              {statusNotice}
            </div>
          )}

          <div className="flex-1 overflow-y-auto custom-scrollbar px-5 py-5 space-y-4 max-h-[460px]">
            {activeMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-10 max-w-lg mx-auto">
                <div className={cn('w-12 h-12 rounded-2xl border flex items-center justify-center mb-3', activeMeta.accentBadge)}>
                  <MessageSquare className="w-5 h-5" />
                </div>
                <h4 className="text-sm font-bold text-ink">Direct Chat with {activeMeta.name}</h4>
                <p className="text-xs text-ink-secondary mt-1 mb-5">
                  This conversation is isolated to <strong className="text-ink">{activeMeta.name}</strong>. Switch to any other agent on the left anytime without losing this thread.
                </p>
                <div className="w-full space-y-2">
                  {activeMeta.starterPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="w-full text-left px-3.5 py-2.5 rounded-xl border border-border bg-surface-elev-2/40 hover:bg-surface-elev-2/80 hover:border-border-hover text-xs text-ink-secondary hover:text-ink transition-colors flex items-center gap-2"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-gold-400 shrink-0" />
                      <span>{prompt}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              activeMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={cn('flex flex-col', msg.role === 'user' ? 'items-end' : 'items-start')}
                >
                  <div
                    className={cn(
                      'max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-relaxed whitespace-pre-wrap border',
                      msg.role === 'user'
                        ? 'bg-gold-500/15 border-gold-400/35 text-ink rounded-br-sm'
                        : 'bg-surface-elev-2/60 border-border text-ink rounded-bl-sm',
                    )}
                  >
                    {msg.content}
                  </div>
                  {msg.attachmentNames?.length ? (
                    <div className="mt-1 flex flex-wrap gap-1 justify-end">
                      {msg.attachmentNames.map((n, i) => (
                        <span key={`${n}-${i}`} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-gold-400/25 bg-gold-500/10 text-[10px] font-mono text-gold-300">
                          <Paperclip className="w-2.5 h-2.5" /> {n}
                        </span>
                      ))}
                    </div>
                  ) : null}
                  {msg.actions?.map((action) => {
                    const st = actionStates[action.id];
                    const blocked = action.missing_env.length > 0;
                    return (
                      <div key={action.id} className="mt-2 max-w-[85%] w-full rounded-xl border border-gold-400/30 bg-gold-500/[0.06] p-3 text-[11px] text-ink-secondary">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold uppercase tracking-wider text-gold-300">Action preview · {action.type}</span>
                          <span className="font-mono text-[10px] text-ink-muted">scope: {action.required_scope}</span>
                        </div>
                        <p className="mt-1.5 text-ink">{action.summary}</p>
                        <pre className="mt-2 max-h-40 overflow-auto custom-scrollbar rounded-lg bg-surface/70 border border-border p-2 text-[10px] font-mono whitespace-pre-wrap break-words text-ink-secondary">
                          {JSON.stringify(action.payload_preview, null, 2)}
                        </pre>
                        {blocked && (
                          <p className="mt-2 text-[10px] font-mono text-warning">
                            Not configured on server: {action.missing_env.join(', ')}. Execution will fail until set.
                          </p>
                        )}
                        {st && st.status !== 'running' ? (
                          <p className={cn('mt-2 text-[11px] font-mono', st.status === 'done' ? 'text-success' : st.status === 'error' ? 'text-danger' : 'text-ink-muted')}>
                            {st.text}
                          </p>
                        ) : (
                          <div className="mt-2.5 flex gap-2">
                            <button
                              type="button"
                              disabled={st?.status === 'running'}
                              onClick={() => void handleActionDecision(action, false)}
                              className="px-3 py-1.5 rounded-lg bg-gold-500 text-surface font-bold text-[11px] hover:bg-gold-400 disabled:opacity-50"
                            >
                              {st?.status === 'running' ? 'Working…' : 'Approve & Execute'}
                            </button>
                            <button
                              type="button"
                              disabled={st?.status === 'running'}
                              onClick={() => void handleActionDecision(action, true)}
                              className="px-3 py-1.5 rounded-lg border border-border-strong bg-surface-elev-2/50 text-[11px] text-ink-secondary hover:border-danger/40 hover:text-danger disabled:opacity-50"
                            >
                              Dismiss
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  <span className="mt-1 px-1 text-[10px] font-mono text-ink-muted">
                    {msg.role === 'user' ? 'You' : activeMeta.name}
                    {msg.provider ? ` · ${msg.provider}` : ''}
                  </span>
                </div>
              ))
            )}

            {sending && (
              <div className="flex items-center gap-2 text-xs font-mono text-gold-300">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                {activeMeta.name} is thinking…
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {chatError && (
            <div className="mx-5 mb-2 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2 text-xs font-mono text-danger">
              {chatError}
            </div>
          )}

          <form onSubmit={handleSubmit} className="p-4 border-t border-border bg-surface/60">
            {sharing && (
              <div className="mb-3 rounded-xl border border-gold-400/30 bg-surface/80 p-2">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase text-success">
                    <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" /> Live screen
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSupportMode((v) => !v)}
                      className={cn(
                        'inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-mono',
                        supportMode ? 'border-gold-400/60 bg-gold-500/20 text-gold-200' : 'border-border bg-surface-elev-2/50 text-ink-secondary',
                      )}
                    >
                      <Crosshair className="w-3 h-3" /> Support Mode (Click to Point): {supportMode ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={stopShare}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-danger/40 bg-danger/10 text-[10px] font-mono text-danger"
                    >
                      <X className="w-3 h-3" /> Stop Share
                    </button>
                  </div>
                </div>
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  onClick={(e) => void handlePreviewClick(e)}
                  className={cn('w-full max-h-48 rounded-lg bg-surface object-contain', supportMode ? 'cursor-crosshair ring-1 ring-gold-400/60' : '')}
                />
              </div>
            )}
            {attachments.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-2">
                {attachments.map((a) => (
                  <span key={a.id} className="inline-flex items-center gap-2 pl-1.5 pr-1 py-1 rounded-lg border border-border bg-surface-elev-2/60 text-[10px] font-mono text-ink-secondary max-w-[220px]">
                    {a.kind === 'image' && a.preview ? (
                      <img src={a.preview} alt={a.name} className="w-8 h-8 rounded object-cover shrink-0" />
                    ) : (
                      <FileText className="w-4 h-4 text-gold-300 shrink-0" />
                    )}
                    <span className="truncate">
                      {a.name}
                      <span className="text-ink-muted"> · {formatBytes(a.size)}</span>
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${a.name}`}
                      onClick={() => setAttachments((prev) => prev.filter((x) => x.id !== a.id))}
                      className="p-0.5 rounded hover:bg-surface-elev-3 text-ink-muted hover:text-danger"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            {attachError && <p className="mb-2 text-[11px] font-mono text-danger">{attachError}</p>}
            <div className="flex items-end gap-2.5">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={ACCEPT_ATTR}
                className="hidden"
                onChange={(e) => void handleFilesSelected(e.target.files)}
              />
              <div className="flex flex-col gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-[19px] px-2.5 rounded-lg border border-border bg-surface-elev-2/50 text-[10px] font-mono text-ink-secondary inline-flex items-center gap-1 hover:border-border-hover hover:text-ink"
                  title="Images (PNG/JPG/WEBP), CSV, XLSX, DOCX, TXT, CSS, HTML, JS, TS, JAVA, JSON — up to 5 MB, 4 files"
                >
                  <Paperclip className="w-3 h-3" /> Attach File / Screenshot
                </button>
                <button
                  type="button"
                  disabled={sharing}
                  onClick={() => void startShare()}
                  className="h-[19px] px-2.5 rounded-lg border border-border bg-surface-elev-2/50 text-[10px] font-mono text-ink-secondary inline-flex items-center gap-1 hover:border-border-hover hover:text-ink disabled:opacity-40"
                >
                  <Monitor className="w-3 h-3" /> Live Screen
                </button>
              </div>
              <textarea
                rows={2}
                value={draft}
                onChange={(e) => setDraft(e.target.value.slice(0, 4000))}
                onKeyDown={handleKeyDown}
                dir={voiceLang === 'ar-EG' ? 'auto' : 'ltr'}
                placeholder={listening ? `Listening (${voiceLang})… speak your order clearly` : `Message ${activeMeta.name} directly… (Enter to send, Shift+Enter for new line)`}
                className={cn(
                  'flex-1 resize-none rounded-xl border bg-surface-elev-2/40 px-3.5 py-2.5 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-border-hover focus:ring-1 focus:ring-gold-400/30',
                  listening ? 'border-success/60 ring-1 ring-success/30' : 'border-border',
                )}
              />
              <div className="flex flex-col gap-1 shrink-0">
                <button
                  type="button"
                  onClick={toggleVoice}
                  aria-pressed={listening}
                  title={listening ? 'Stop voice dictation' : `Speak prompt (${voiceLang})`}
                  className={cn(
                    'h-[24px] px-2.5 rounded-lg border text-[10px] font-mono font-bold inline-flex items-center justify-center gap-1 transition-colors',
                    listening
                      ? 'border-success/60 bg-success/20 text-success animate-pulse'
                      : 'border-border bg-surface-elev-2/50 text-ink-secondary hover:border-border-hover hover:text-gold-300',
                  )}
                >
                  {listening ? <MicOff className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
                  {listening ? 'Stop' : 'Mic'}
                </button>
                <button
                  type="button"
                  onClick={toggleVoiceLang}
                  title="Toggle voice recognition language (English US / Egyptian Arabic)"
                  className="h-[18px] px-2 rounded border border-border bg-surface/60 text-[9px] font-mono uppercase tracking-wider text-gold-300 hover:border-border-hover transition-colors"
                >
                  {voiceLang === 'ar-EG' ? 'AR-EG' : 'EN-US'}
                </button>
              </div>
              <button
                type="submit"
                disabled={sending || (!draft.trim() && attachments.length === 0)}
                className="h-10 px-4 rounded-xl bg-gold-500 text-surface font-bold text-xs inline-flex items-center gap-1.5 hover:bg-gold-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0"
              >
                <Send className="w-3.5 h-3.5" /> Send
              </button>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}

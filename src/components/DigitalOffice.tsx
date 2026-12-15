import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent, ReactNode } from 'react';
import { Activity, AlertTriangle, CalendarDays, Check, Coffee, Copy, FileUp, Link, LockKeyhole, LogOut, MapPin, Monitor, Plus, Radio, RefreshCw, RotateCcw, Send, Sofa, Sprout, Trash2, Volume2, VolumeX, Wifi, WifiOff, X } from 'lucide-react';
import './DigitalOffice.css';

type AgentName =
  | 'App Builder'
  | 'Security & Deploy'
  | 'UI & 3D Designer'
  | 'AI Architect & Scout'
  | 'LeadGen & Verify'
  | 'Locator'
  | 'Pricing'
  | 'Sales Agent'
  | 'Client Closer & Follow-Up';
type AgentStatus = 'idle' | 'working' | 'error' | 'done';
type CameraPreset = 'overview' | 'desks' | 'lounge';

interface AgentState {
  agent_name: AgentName;
  status: AgentStatus;
  current_task: string;
  updated_at: string;
}

interface ActivityItem {
  id: number;
  agent_name: AgentName;
  status: AgentStatus;
  detail: string;
  timestamp: string;
  kind: 'order' | 'status';
}

interface AgentChatMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  provider?: 'gemini' | 'groq' | 'fallback';
}

interface OfficeShow {
  id: string;
  show_name: string;
  venue: string | null;
  city: string | null;
  start_date: string | null;
  end_date: string | null;
  cancellation_deadline: string | null;
  cancellation_provider: 'TBO' | 'Travellanda' | null;
  hotel_name: string | null;
  hotel_address: string | null;
  hotel_rating: string | null;
  hotel_distance: string | null;
  con_rate: number | null;
  tbo_rate: number | null;
  exclusive_rate: number | null;
  regular_rate: number | null;
  nights: number | null;
  pricing_status: string;
  mailshake_status: string;
  mailshake_campaign_id: string | null;
  mailshake_copy: string | null;
  signnow_link: string | null;
  signnow_status: string | null;
  days_until_show: number | null;
  days_until_cancellation: number | null;
  urgency: 'critical' | 'warning' | 'normal';
  is_unworked: boolean;
}

interface OfficeIntegrationFlags {
  gmail: boolean;
  outlook: boolean;
  mailshake: boolean;
  signnow: boolean;
}

interface OfficeSyncWarning {
  source: string;
  reason: string;
}

type ShowFilter = 'all' | 'unworked' | 'alarm' | 'cancellation' | 'mailshake';

const SCENE_WIDTH = 1600;
const SCENE_HEIGHT = 720;
const DigitalOffice3D = lazy(() => import('./DigitalOffice3D'));
const DESK_XS = [220, 606, 994, 1380, 220, 606, 994, 1380];
const DESK_YS = [84, 84, 84, 84, 279, 279, 279, 279];
const LOUNGE_XS = [140, 320, 500, 620, 985, 1100, 1210, 1430];
const AGENT_NAMES: AgentName[] = [
  'App Builder',
  'Security & Deploy',
  'UI & 3D Designer',
  'AI Architect & Scout',
  'LeadGen & Verify',
  'Locator',
  'Pricing',
  'Sales Agent',
  'Client Closer & Follow-Up',
];
const INITIAL_AGENTS: AgentState[] = AGENT_NAMES.map((agent_name) => ({
  agent_name,
  status: 'idle',
  current_task: '',
  updated_at: new Date().toISOString(),
}));

const AVATARS = [
  { coat: '#e5a84b', trim: '#ffda82', hair: '#263447', skin: '#f0bd91', accent: '#ffb84d' },
  { coat: '#58b8a5', trim: '#a3f0d7', hair: '#30304b', skin: '#d99b76', accent: '#5ee4c3' },
  { coat: '#9a82dd', trim: '#c4b5ff', hair: '#452f33', skin: '#e5b496', accent: '#c2a2ff' },
  { coat: '#5489c9', trim: '#a8d7ff', hair: '#26364c', skin: '#e8b494', accent: '#75c5ff' },
  { coat: '#438564', trim: '#c5e28d', hair: '#382d25', skin: '#c98567', accent: '#9bdd84' },
  { coat: '#bd7045', trim: '#f0c879', hair: '#342934', skin: '#e4ad85', accent: '#ffb46f' },
  { coat: '#bd8b38', trim: '#f3d37d', hair: '#28242b', skin: '#d99c7d', accent: '#f0c75b' },
  { coat: '#416d91', trim: '#9ac9da', hair: '#302b31', skin: '#e2ae90', accent: '#7fc7d6' },
];

const STATUS_COLORS: Record<AgentStatus, string> = {
  idle: '#8fa5a4',
  working: '#5ee4c3',
  error: '#ff6b68',
  done: '#a8e68a',
};

const AGENT_ROLES: Record<AgentName, string> = {
  'App Builder': 'application engineer',
  'Security & Deploy': 'security and deployment specialist',
  'UI & 3D Designer': 'interface and 3D designer',
  'AI Architect & Scout': 'AI ecosystem architect and scout',
  'LeadGen & Verify': 'lead generation and email verification specialist',
  'Locator': 'show details intake and verification specialist',
  'Pricing': 'pricing analyst for Convention Rates vs Direct Rates',
  'Sales Agent': 'lead list gathering and campaign outreach specialist',
  'Client Closer & Follow-Up': 'client closing and follow-up specialist',
};

const VOICE_PROFILES: Record<AgentName, { pitch: number; rate: number }> = {
  'App Builder': { pitch: 1.08, rate: 1.02 },
  'Security & Deploy': { pitch: 0.78, rate: 0.92 },
  'UI & 3D Designer': { pitch: 1.24, rate: 1.06 },
  'AI Architect & Scout': { pitch: 1.16, rate: 0.98 },
  'LeadGen & Verify': { pitch: 0.92, rate: 1.04 },
  'Locator': { pitch: 0.88, rate: 1.14 },
  'Pricing': { pitch: 1.02, rate: 0.96 },
  'Sales Agent': { pitch: 0.94, rate: 1.05 },
  'Client Closer & Follow-Up': { pitch: 0.98, rate: 1.08 },
};

const ORDER_PRESETS: Record<AgentName, Array<{ label: string; order: string }>> = {
  'App Builder': [
    { label: 'Build UI', order: 'Implement a polished, responsive UI improvement in the relevant feature. Preserve existing behavior and verify the build.' },
    { label: 'Fix bug', order: 'Trace and fix the reported bug at its root cause. Add focused verification and preserve unrelated behavior.' },
    { label: 'Review code', order: 'Review the relevant implementation for correctness and maintainability. Report actionable findings with file references.' },
  ],
  'Sales Agent': [
    { label: 'Gather leads', order: 'Collect lead/email lists from Sales files, Discord, and AI LeadGen Pro exports. Exclude generic role and blocked system emails.' },
    { label: 'Clean lists', order: 'Verify email status (VERIFIED/PATTERN/UNAVAILABLE) and export clean, campaign-ready lead lists.' },
    { label: 'Prepare outreach', order: 'Prepare Mailshake-ready lead lists with verified contact information.' },
  ],
  'LeadGen & Verify': [
    { label: 'Enrich leads', order: 'Run QuickEnrich verification on lead list and filter for verified_valid contacts.' },
    { label: 'Clean lists', order: 'Verify email status and export clean, campaign-ready lead lists.' },
    { label: 'Prepare outreach', order: 'Prepare Mailshake-ready lead lists with verified contact information.' },
  ],
  'Security & Deploy': [
    { label: 'Check deployment', order: 'Review the latest deployment status and logs, identify actionable failures, and report evidence before changing anything.' },
    { label: 'Check headers', order: 'Verify the deployed site security headers and report any missing or misconfigured values.' },
    { label: 'Review dependencies', order: 'Review dependency advisories and recommend the smallest safe remediation without force upgrades.' },
  ],
  'UI & 3D Designer': [
    { label: 'Polish layout', order: 'Improve the visual hierarchy and responsive behavior of the relevant interface while preserving its existing interactions.' },
    { label: 'Design scene', order: 'Improve the relevant 3D scene with procedural geometry, disciplined lazy loading, and a graceful rendering fallback.' },
    { label: 'Review UX', order: 'Review the relevant user flow for usability and accessibility, then implement the most focused improvement.' },
  ],
  'AI Architect & Scout': [
    { label: 'Audit agents', order: 'Review .github/agents/*.md and the agent_status registry. Recommend focused workflow or prompt improvements, but do not modify any other agent profile without user approval.' },
    { label: 'Scout AI tools', order: 'Research practical AI tools, APIs, or integrations that fit the current project stack and constraints. Return source-backed recommendations before making changes.' },
    { label: 'Refine workflow', order: "Identify one measurable agent workflow improvement and present the proposed change for user approval before editing another agent's instructions." },
  ],
  'Locator': [
    { label: 'Intake show details', order: 'Review show threads, identify show details (name, dates, venue, official links, exhibitor/sponsor/speaker signals), and prepare structured show briefs for Pricing handoff.' },
    { label: 'Verify show data', order: 'Validate show details against official sources and surface any missing or inconsistent data fields.' },
    { label: 'Hand off to Pricing', order: 'Prepare and structure show brief with all required data fields for the Pricing agent to analyze hotel options.' },
  ],
  'Pricing': [
    { label: 'Compare rates', order: 'Compare Convention Rates (including Sold Out, hosted, or discounted show blocks) vs Direct Rates from TBO and Travellanda. Flag missing terms.' },
    { label: 'Check distance', order: 'Rank hotel offers by distance to the show venue while comparing their nightly rates and cancellation terms.' },
    { label: 'Check availability', order: 'Verify room availability via TBO and Travellanda; note cancellation deadlines and booking terms.' },
  ],
  'Client Closer & Follow-Up': [
    { label: 'Draft reply', order: 'Draft a tailored follow-up using the supplied Mailshake reply and show record. Keep it as a draft; do not send anything.' },
    { label: 'Closing checklist', order: 'Prepare a closing checklist for the matched show, including Mailshake status, hotel rate, TBO/Travellanda cancellation deadline, and SignNow status.' },
    { label: 'Prepare booking', order: 'Prepare a client-ready booking follow-up and identify the SignNow link and cancellation cutoff for review. Do not send, sign, or book.' },
  ],
};

const AGENT_BADGES: Record<AgentName, string> = {
  'App Builder': 'APP',
  'Security & Deploy': 'SEC',
  'UI & 3D Designer': '3D',
  'AI Architect & Scout': 'AI',
  'LeadGen & Verify': 'LV',
  'Locator': 'OPS',
  'Pricing': 'RATE',
  'Sales Agent': 'LEAD',
  'Client Closer & Follow-Up': 'CLOSE',
};

const AGENT_TEAMS: Record<AgentName, 'Tech' | 'Operations' | 'Sales'> = {
  'App Builder': 'Tech',
  'Security & Deploy': 'Tech',
  'UI & 3D Designer': 'Tech',
  'AI Architect & Scout': 'Tech',
  'LeadGen & Verify': 'Tech',
  'Locator': 'Operations',
  'Pricing': 'Operations',
  'Sales Agent': 'Sales',
  'Client Closer & Follow-Up': 'Sales',
};

function formatFreshness(updatedAt: string, now: number) {
  const timestamp = Date.parse(updatedAt);
  if (!Number.isFinite(timestamp)) return 'unknown';
  const seconds = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (seconds < 5) return 'just now';
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ago`;
}

function isAgentName(value: unknown): value is AgentName {
  return typeof value === 'string' && AGENT_NAMES.includes(value as AgentName);
}

function isAgentStatus(value: unknown): value is AgentStatus {
  return value === 'idle' || value === 'working' || value === 'error' || value === 'done';
}

function renderChatInline(text: string, keyPrefix: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={`${keyPrefix}-${index}`}>{part.slice(2, -2)}</strong>;
    }
    return <span key={`${keyPrefix}-${index}`}>{part}</span>;
  });
}

function renderChatMarkdown(content: string): ReactNode[] {
  const blocks: ReactNode[] = [];
  let paragraph: string[] = [];
  let listType: 'ordered' | 'unordered' | null = null;
  let listItems: string[] = [];
  let blockKey = 0;

  const flushParagraph = () => {
    if (!paragraph.length) return;
    blocks.push(<p key={`paragraph-${blockKey++}`}>{renderChatInline(paragraph.join(' '), `paragraph-${blockKey}`)}</p>);
    paragraph = [];
  };
  const flushList = () => {
    if (!listItems.length || !listType) return;
    const List = listType === 'ordered' ? 'ol' : 'ul';
    blocks.push(
      <List key={`list-${blockKey++}`}>
        {listItems.map((item, index) => (
          <li key={`list-item-${index}`}>{renderChatInline(item, `list-${blockKey}-${index}`)}</li>
        ))}
      </List>,
    );
    listItems = [];
    listType = null;
  };

  content.split(/\r?\n/).forEach((line) => {
    const heading = line.match(/^\s*###\s+(.+)$/);
    const unorderedItem = line.match(/^\s*[-*]\s+(.+)$/);
    const orderedItem = line.match(/^\s*\d+\.\s+(.+)$/);
    if (heading) {
      flushParagraph();
      flushList();
      blocks.push(<h4 key={`heading-${blockKey++}`}>{renderChatInline(heading[1], `heading-${blockKey}`)}</h4>);
      return;
    }
    if (unorderedItem || orderedItem) {
      flushParagraph();
      const nextType = orderedItem ? 'ordered' : 'unordered';
      if (listType && listType !== nextType) flushList();
      listType = nextType;
      listItems.push((orderedItem || unorderedItem)?.[1] || '');
      return;
    }
    if (!line.trim()) {
      flushParagraph();
      flushList();
      return;
    }
    flushList();
    paragraph.push(line.trim());
  });
  flushParagraph();
  flushList();
  return blocks;
}

function normalizeAgentRows(value: unknown): AgentState[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row): AgentState[] => {
    if (
      !row ||
      typeof row !== 'object' ||
      !isAgentName((row as AgentState).agent_name) ||
      !isAgentStatus((row as AgentState).status)
    ) return [];
    const agent = row as AgentState;
    return [{
      agent_name: agent.agent_name,
      status: agent.status,
      current_task: typeof agent.current_task === 'string' ? agent.current_task : '',
      updated_at: typeof agent.updated_at === 'string' ? agent.updated_at : new Date().toISOString(),
    }];
  });
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
}

function drawPlant(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 1) {
  ctx.fillStyle = '#7b553c';
  ctx.fillRect(x - 13 * scale, y, 26 * scale, 16 * scale);
  ctx.fillStyle = '#5c392c';
  ctx.fillRect(x - 16 * scale, y + 13 * scale, 32 * scale, 5 * scale);
  ctx.fillStyle = '#56a77c';
  ctx.fillRect(x - 3 * scale, y - 18 * scale, 6 * scale, 22 * scale);
  ctx.fillRect(x - 17 * scale, y - 17 * scale, 15 * scale, 7 * scale);
  ctx.fillRect(x + 2 * scale, y - 25 * scale, 15 * scale, 7 * scale);
  ctx.fillRect(x - 19 * scale, y - 8 * scale, 12 * scale, 7 * scale);
  ctx.fillRect(x + 7 * scale, y - 9 * scale, 13 * scale, 7 * scale);
  ctx.fillStyle = '#8ed9a2';
  ctx.fillRect(x - 1 * scale, y - 23 * scale, 4 * scale, 5 * scale);
  ctx.fillRect(x + 12 * scale, y - 22 * scale, 4 * scale, 3 * scale);
}

function drawScene(ctx: CanvasRenderingContext2D, agents: AgentState[], positions: Map<AgentName, { x: number; y: number }>, time: number) {
  ctx.clearRect(0, 0, SCENE_WIDTH, SCENE_HEIGHT);
  ctx.fillStyle = '#111923';
  ctx.fillRect(0, 0, SCENE_WIDTH, SCENE_HEIGHT);

  const floor = ctx.createLinearGradient(0, 55, 0, SCENE_HEIGHT);
  floor.addColorStop(0, '#202d37');
  floor.addColorStop(1, '#17232c');
  ctx.fillStyle = floor;
  ctx.fillRect(0, 55, SCENE_WIDTH, SCENE_HEIGHT - 55);

  ctx.fillStyle = '#0c121a';
  ctx.fillRect(0, 0, SCENE_WIDTH, 56);
  ctx.fillStyle = '#283945';
  ctx.fillRect(0, 54, SCENE_WIDTH, 4);
  ctx.fillStyle = '#101a22';
  ctx.fillRect(28, 17, 205, 20);
  ctx.fillStyle = '#5ee4c3';
  ctx.fillRect(40, 25, 5, 5);
  ctx.font = 'bold 12px monospace';
  ctx.fillText('QG / DIGITAL OPERATIONS', 56, 30);
  ctx.font = '10px monospace';
  ctx.fillStyle = '#80959b';
  ctx.textAlign = 'right';
  ctx.fillText('NIGHT SHIFT · 08 AGENTS', SCENE_WIDTH - 34, 30);
  ctx.textAlign = 'left';

  for (let x = 0; x < SCENE_WIDTH; x += 56) {
    for (let y = 60; y < SCENE_HEIGHT; y += 52) {
      ctx.fillStyle = ((x / 56 + y / 52) % 2 === 0) ? 'rgba(130, 170, 172, 0.035)' : 'rgba(3, 10, 15, 0.08)';
      ctx.fillRect(x, y, 54, 50);
      ctx.fillStyle = 'rgba(171, 209, 195, 0.035)';
      ctx.fillRect(x + 2, y + 2, 1, 1);
    }
  }

  ctx.strokeStyle = 'rgba(106, 154, 153, 0.14)';
  ctx.setLineDash([6, 8]);
  ctx.lineWidth = 1;
  ctx.strokeRect(46, 74, 1508, 622);
  ctx.setLineDash([]);

  agents.forEach((agent, index) => {
    const x = DESK_XS[index];
    const y = DESK_YS[index];
    const working = agent.status === 'working' || agent.status === 'done';
    const error = agent.status === 'error';
    const pulse = 0.45 + (Math.sin(time / 190) + 1) * 0.2;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    roundedRect(ctx, x - 112, y + 15, 224, 122, 8);
    ctx.fill();

    if (error) {
      ctx.strokeStyle = `rgba(255, 91, 94, ${pulse})`;
      ctx.lineWidth = 2;
      roundedRect(ctx, x - 118, y + 9, 236, 133, 10);
      ctx.stroke();
    }

    ctx.fillStyle = '#35434b';
    roundedRect(ctx, x - 106, y + 9, 212, 112, 7);
    ctx.fill();
    ctx.fillStyle = '#526069';
    ctx.fillRect(x - 104, y + 13, 208, 4);
    ctx.fillStyle = '#3d4d55';
    ctx.fillRect(x - 95, y + 119, 190, 8);
    ctx.fillStyle = '#25333b';
    ctx.fillRect(x - 42, y + 126, 84, 11);

    if (working) {
      ctx.shadowColor = error ? '#ff5b5e' : '#48dfbd';
      ctx.shadowBlur = error ? 14 + pulse * 8 : 18;
    }
    ctx.fillStyle = '#0b151d';
    roundedRect(ctx, x - 48, y + 20, 96, 59, 5);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = error ? '#6d3034' : working ? '#0e463f' : '#25333a';
    roundedRect(ctx, x - 43, y + 25, 86, 49, 3);
    ctx.fill();
    if (working) {
      ctx.fillStyle = error ? '#ff8b79' : '#7bffdc';
      ctx.fillRect(x - 34, y + 34, 24, 3);
      ctx.fillRect(x - 34, y + 43, 53, 2);
      ctx.fillRect(x - 34, y + 51, 42, 2);
      ctx.fillRect(x - 34, y + 59, 59, 2);
      ctx.fillStyle = '#f9d879';
      ctx.fillRect(x + 13, y + 43, 13, 2);
    } else {
      ctx.fillStyle = '#52636a';
      ctx.fillRect(x - 33, y + 38, 40, 2);
      ctx.fillRect(x - 33, y + 47, 57, 2);
      ctx.fillRect(x - 33, y + 56, 31, 2);
    }

    ctx.fillStyle = '#78858a';
    roundedRect(ctx, x - 43, y + 88, 86, 19, 3);
    ctx.fill();
    ctx.fillStyle = '#a4b1ac';
    for (let key = 0; key < 11; key += 1) {
      ctx.fillRect(x - 36 + key * 7, y + 92, 4, 3);
      ctx.fillRect(x - 36 + key * 7, y + 99, 4, 3);
    }

    ctx.fillStyle = '#101a21';
    ctx.fillRect(x - 105, y - 18, 210, 21);
    ctx.fillStyle = '#c9d1c8';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(agent.agent_name.toUpperCase(), x, y - 4);
    ctx.textAlign = 'left';

    if (error) {
      ctx.fillStyle = `rgba(255, 86, 89, ${pulse})`;
      ctx.fillRect(x - 6, y + 15, 12, 4);
      ctx.fillRect(x - 2, y + 19, 4, 7);
      ctx.fillStyle = '#fff1e8';
      ctx.fillRect(x - 2, y + 29, 4, 3);
    }
  });

  ctx.fillStyle = 'rgba(16, 33, 37, 0.78)';
  roundedRect(ctx, 60, 492, 1480, 196, 15);
  ctx.fill();
  ctx.strokeStyle = 'rgba(92, 195, 165, 0.28)';
  ctx.lineWidth = 1;
  roundedRect(ctx, 60, 492, 1480, 196, 15);
  ctx.stroke();
  ctx.fillStyle = '#7edbc0';
  ctx.font = 'bold 10px monospace';
  ctx.fillText('RESET LOUNGE', 82, 518);

  ctx.fillStyle = '#33464c';
  roundedRect(ctx, 650, 582, 300, 53, 8);
  ctx.fill();
  ctx.fillStyle = '#50646a';
  roundedRect(ctx, 667, 568, 266, 32, 9);
  ctx.fill();
  ctx.fillStyle = '#182a30';
  ctx.fillRect(670, 624, 9, 14);
  ctx.fillRect(921, 624, 9, 14);
  ctx.fillStyle = '#809092';
  ctx.fillRect(688, 613, 16, 4);
  ctx.fillRect(895, 613, 16, 4);
  ctx.fillStyle = '#9dd7b3';
  ctx.fillRect(701, 578, 4, 4);
  ctx.fillRect(895, 578, 4, 4);

  ctx.fillStyle = '#26363d';
  roundedRect(ctx, 1270, 553, 87, 94, 8);
  ctx.fill();
  ctx.fillStyle = '#718287';
  roundedRect(ctx, 1279, 544, 68, 34, 6);
  ctx.fill();
  ctx.fillStyle = '#182328';
  ctx.fillRect(1287, 549, 52, 22);
  ctx.fillStyle = '#75d9ba';
  ctx.fillRect(1300, 554, 25, 4);
  ctx.fillRect(1295, 568, 36, 5);
  ctx.fillStyle = '#d2ad71';
  ctx.fillRect(1303, 590, 20, 21);
  ctx.fillStyle = '#f1d49b';
  ctx.fillRect(1306, 593, 14, 14);
  ctx.fillStyle = '#42616a';
  ctx.fillRect(1293, 612, 41, 5);

  drawPlant(ctx, 112, 632, 1.15);
  drawPlant(ctx, 1490, 619, 1.35);
  drawPlant(ctx, 1532, 657, 0.78);

  ctx.fillStyle = '#8fa6a7';
  ctx.font = '9px monospace';
  ctx.fillText('COFFEE / HYDRATE', 1268, 673);
  ctx.fillText('RECHARGE', 770, 648);
  ctx.fillStyle = '#53676c';
  ctx.fillRect(1082, 554, 2, 95);
  ctx.fillStyle = '#aac8ba';
  ctx.fillRect(1077, 549, 12, 4);

  agents.forEach((agent, index) => {
    const current = positions.get(agent.agent_name) || { x: LOUNGE_XS[index], y: 635 };
    const palette = AVATARS[index];
    const walk = agent.status === 'idle'
      ? Math.sin(time / 140 + index) * 1.5
      : Math.sin(time / 80 + index) * 1.2;
    const bob = Math.sin(time / 210 + index * 2) * 1.2;
    const x = current.x;
    const y = current.y + bob;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.27)';
    ctx.beginPath();
    ctx.ellipse(x, y + 2, 17, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = palette.coat;
    ctx.fillRect(x - 11, y - 30, 22, 23);
    ctx.fillStyle = palette.trim;
    ctx.fillRect(x - 3, y - 29, 6, 17);
    ctx.fillStyle = '#313d46';
    ctx.fillRect(x - 9, y - 8, 7, 9 + Math.max(0, walk));
    ctx.fillRect(x + 3, y - 8, 7, 9 + Math.max(0, -walk));
    ctx.fillStyle = '#1b252c';
    ctx.fillRect(x - 11, y - 1 + Math.max(0, walk), 9, 3);
    ctx.fillRect(x + 2, y - 1 + Math.max(0, -walk), 9, 3);
    ctx.fillStyle = palette.skin;
    ctx.fillRect(x - 8, y - 48, 16, 17);
    ctx.fillStyle = palette.hair;
    ctx.fillRect(x - 9, y - 52, 18, 8);
    ctx.fillRect(x - 10, y - 47, 4, 6);
    ctx.fillStyle = '#24333b';
    ctx.fillRect(x - 5, y - 40, 2, 2);
    ctx.fillRect(x + 3, y - 40, 2, 2);
    ctx.fillStyle = palette.accent;
    ctx.fillRect(x - 12, y - 29, 3, 11);
    ctx.fillRect(x + 9, y - 29, 3, 11);

    if (agent.status === 'working') {
      ctx.fillStyle = '#0d1c20';
      roundedRect(ctx, x - 75, y - 84, 150, 25, 6);
      ctx.fill();
      ctx.fillStyle = '#69ecc7';
      ctx.fillRect(x - 67, y - 76, 4, 4);
      ctx.fillStyle = '#ddf7e9';
      ctx.font = '9px monospace';
      const task = agent.current_task || 'Working on active tasks';
      const displayTask = task.length > 23 ? `${task.slice(0, 21)}…` : task;
      ctx.fillText(displayTask, x - 58, y - 68);
      ctx.fillStyle = '#0d1c20';
      ctx.fillRect(x - 3, y - 59, 6, 5);
      ctx.fillStyle = '#69ecc7';
      ctx.fillRect(x - 6 + (time / 90 % 6), y - 32, 5, 5);
      ctx.fillRect(x + 5 - (time / 90 % 6), y - 31, 5, 5);
    } else if (agent.status === 'error') {
      ctx.fillStyle = '#461d24';
      ctx.beginPath();
      ctx.arc(x, y - 62, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ff7772';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y - 62, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fff0e9';
      ctx.font = 'bold 15px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('!', x, y - 57);
      ctx.textAlign = 'left';
    } else if (agent.status === 'done') {
      ctx.fillStyle = '#203b2c';
      roundedRect(ctx, x - 18, y - 77, 36, 24, 7);
      ctx.fill();
      ctx.strokeStyle = '#b3ee8d';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x - 8, y - 65);
      ctx.lineTo(x - 2, y - 59);
      ctx.lineTo(x + 9, y - 71);
      ctx.stroke();
    }
  });
}

export default function DigitalOffice() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const agentRef = useRef(INITIAL_AGENTS);
  const localOverrides = useRef<Partial<Record<AgentName, AgentState>>>({});
  const observedAgentStates = useRef(new Map<AgentName, AgentState>());
  const activitySequence = useRef(0);
  const chatSequence = useRef(0);
  const chatThreadRef = useRef<HTMLDivElement>(null);
  const [agents, setAgents] = useState(INITIAL_AGENTS);
  const [activityLog, setActivityLog] = useState<ActivityItem[]>([]);
  const [chatThreads, setChatThreads] = useState<Record<AgentName, AgentChatMessage[]>>({
    'App Builder': [],
    'Security & Deploy': [],
    'UI & 3D Designer': [],
    'AI Architect & Scout': [],
    'Locator': [],
    'Pricing': [],
    'Sales Agent': [],
    'Client Closer & Follow-Up': [],
  });
  const [chatDrafts, setChatDrafts] = useState<Record<AgentName, string>>({
    'App Builder': '',
    'Security & Deploy': '',
    'UI & 3D Designer': '',
    'AI Architect & Scout': '',
    'Locator': '',
    'Pricing': '',
    'Sales Agent': '',
    'Client Closer & Follow-Up': '',
  });
  const [chatSendingAgent, setChatSendingAgent] = useState<AgentName | null>(null);
  const [chatNotice, setChatNotice] = useState('');
  const [chatError, setChatError] = useState('');
  const [now, setNow] = useState(Date.now());
  const [authChecked, setAuthChecked] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [selectedAgent, setSelectedAgent] = useState<AgentName>(AGENT_NAMES[0]);
  const [task, setTask] = useState('');
  const [apiConnected, setApiConnected] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [floorMode, setFloorMode] = useState<'2d' | '3d'>('2d');
  const [floorFallbackMessage, setFloorFallbackMessage] = useState('');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [resetViewToken, setResetViewToken] = useState(0);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [commandNotice, setCommandNotice] = useState('');
  const [officeShows, setOfficeShows] = useState<OfficeShow[]>([]);
  const [integrations, setIntegrations] = useState<OfficeIntegrationFlags | null>(null);
  const [showFilter, setShowFilter] = useState<ShowFilter>('all');
  const [showLoading, setShowLoading] = useState(false);
  const [showSyncing, setShowSyncing] = useState(false);
  const [showNotice, setShowNotice] = useState('');
  const [showSyncWarnings, setShowSyncWarnings] = useState<OfficeSyncWarning[]>([]);
  const [showError, setShowError] = useState('');
  const [quickShowName, setQuickShowName] = useState('');
  const [quickShowVenue, setQuickShowVenue] = useState('');
  const [quickShowCity, setQuickShowCity] = useState('');
  const [quickShowDate, setQuickShowDate] = useState('');
  const [pastedEmail, setPastedEmail] = useState('');
  const [showSaving, setShowSaving] = useState(false);
  const [showUpdatingId, setShowUpdatingId] = useState('');

  useEffect(() => {
    agentRef.current = agents;
  }, [agents]);

  const recordActivity = useCallback((
    agent_name: AgentName,
    detail: string,
    status: AgentStatus,
    kind: ActivityItem['kind'],
  ) => {
    const item: ActivityItem = {
      id: ++activitySequence.current,
      agent_name,
      status,
      detail,
      timestamp: new Date().toISOString(),
      kind,
    };
    setActivityLog((current) => [item, ...current].slice(0, 40));
  }, []);

  useEffect(() => {
    let active = true;
    const checkSession = async () => {
      try {
        const response = await fetch('/api/office/me', {
          cache: 'no-store',
          credentials: 'same-origin',
        });
        if (!response.ok) {
          throw new Error(`Unable to verify office session (${response.status})`);
        }
        const payload = await response.json();
        if (active) setIsAuthenticated(payload.authenticated === true);
      } catch (error) {
        if (active) {
          setIsAuthenticated(false);
          setAuthError(error instanceof Error ? error.message : 'Unable to verify office session.');
        }
      } finally {
        if (active) setAuthChecked(true);
      }
    };

    void checkSession();
    return () => {
      active = false;
    };
  }, []);

  const expireOfficeSession = useCallback((message: string) => {
    setIsAuthenticated(false);
    setLoginUsername('');
    setLoginPassword('');
    setAgents(INITIAL_AGENTS);
    setChatThreads({
      'App Builder': [],
      'Security & Deploy': [],
      'UI & 3D Designer': [],
      'AI Architect & Scout': [],
      'Locator': [],
      'Pricing': [],
      'Sales Agent': [],
      'Client Closer & Follow-Up': [],
    });
    setChatDrafts({
      'App Builder': '',
      'Security & Deploy': '',
      'UI & 3D Designer': '',
      'AI Architect & Scout': '',
      'Locator': '',
      'Pricing': '',
      'Sales Agent': '',
      'Client Closer & Follow-Up': '',
    });
    setChatNotice('');
    setChatError('');
    localOverrides.current = {};
    setAuthError(message);
  }, []);

  const refreshStatuses = useCallback(async () => {
    try {
      const response = await fetch('/api/agent-status', {
        cache: 'no-store',
        credentials: 'same-origin',
      });
      if (response.status === 401) {
        expireOfficeSession('Your office session has expired. Please sign in again.');
        setApiConnected(false);
        return;
      }
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || `Status request failed (${response.status})`);
      }
      const payload = await response.json();
      const rows = normalizeAgentRows(payload.agents);
      rows.forEach((row) => {
        const previous = observedAgentStates.current.get(row.agent_name);
        if (previous && (
          previous.status !== row.status ||
          previous.current_task !== row.current_task
        )) {
          const taskChanged = row.current_task.trim() && previous.current_task !== row.current_task;
          recordActivity(
            row.agent_name,
            taskChanged ? row.current_task : `Status changed to ${row.status}`,
            row.status,
            taskChanged ? 'order' : 'status',
          );
        }
        observedAgentStates.current.set(row.agent_name, row);
      });
      setAgents((current) => current.map((agent) => (
        localOverrides.current[agent.agent_name] ||
        rows.find((row) => row.agent_name === agent.agent_name) ||
        agent
      )));
      setApiConnected(true);
      setSyncMessage('');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to reach the status API';
      setApiConnected(false);
      setSyncMessage(message);
    }
  }, [expireOfficeSession, recordActivity]);

  const refreshOfficeShows = useCallback(async () => {
    setShowLoading(true);
    setShowError('');
    try {
      const [showsResponse, integrationsResponse] = await Promise.all([
        fetch('/api/office/shows', { cache: 'no-store', credentials: 'same-origin' }),
        fetch('/api/office/integrations', { cache: 'no-store', credentials: 'same-origin' }),
      ]);
      if (showsResponse.status === 401 || integrationsResponse.status === 401) {
        expireOfficeSession('Your office session has expired. Please sign in again.');
        return false;
      }
      const [showsPayload, integrationsPayload] = await Promise.all([
        showsResponse.json().catch(() => ({})),
        integrationsResponse.json().catch(() => ({})),
      ]);
      if (!showsResponse.ok) throw new Error(showsPayload.error || `Show request failed (${showsResponse.status})`);
      if (!integrationsResponse.ok) {
        throw new Error(integrationsPayload.error || `Integration request failed (${integrationsResponse.status})`);
      }
      setOfficeShows(Array.isArray(showsPayload.shows) ? showsPayload.shows : []);
      setIntegrations(integrationsPayload as OfficeIntegrationFlags);
      return true;
    } catch (error) {
      setShowError(error instanceof Error ? error.message : 'Unable to load show operations.');
      return false;
    } finally {
      setShowLoading(false);
    }
  }, [expireOfficeSession]);

  useEffect(() => {
    if (!authChecked || !isAuthenticated) return undefined;
    void refreshOfficeShows();
    return undefined;
  }, [authChecked, isAuthenticated, refreshOfficeShows]);

  useEffect(() => {
    if (!authChecked || !isAuthenticated) return undefined;
    void refreshStatuses();
    const pollInterval = window.setInterval(() => {
      void refreshStatuses();
    }, 4000);
    return () => {
      window.clearInterval(pollInterval);
    };
  }, [authChecked, isAuthenticated, refreshStatuses]);

  useEffect(() => {
    if (!isAuthenticated) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isAuthenticated]);

  useEffect(() => {
    const thread = chatThreadRef.current;
    if (thread) thread.scrollTop = thread.scrollHeight;
  }, [chatThreads, selectedAgent]);

  useEffect(() => {
    if (!authChecked || !isAuthenticated || floorMode !== '2d') return undefined;
    const canvas = canvasRef.current;
    const container = canvas?.parentElement;
    const context = canvas?.getContext('2d');
    if (!canvas || !container || !context) return undefined;

    const positions = new Map<AgentName, { x: number; y: number }>(
      AGENT_NAMES.map((name, index) => [name, { x: LOUNGE_XS[index], y: 635 }]),
    );
    let frame = 0;
    let lastFrame = 0;
    let width = container.clientWidth;

    const resizeCanvas = () => {
      width = Math.max(320, container.clientWidth);
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(width * (SCENE_HEIGHT / SCENE_WIDTH) * ratio);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${width * (SCENE_HEIGHT / SCENE_WIDTH)}px`;
      context.setTransform(ratio * width / SCENE_WIDTH, 0, 0, ratio * width / SCENE_WIDTH, 0, 0);
      context.imageSmoothingEnabled = false;
    };

    const observer = new ResizeObserver(resizeCanvas);
    observer.observe(container);
    resizeCanvas();

    const animate = (time: number) => {
      const delta = Math.min(40, time - (lastFrame || time));
      lastFrame = time;
      agentRef.current.forEach((agent, index) => {
        const position = positions.get(agent.agent_name);
        if (!position) return;
        const target = agent.status === 'idle'
          ? { x: LOUNGE_XS[index], y: 635 }
          : { x: DESK_XS[index], y: DESK_YS[index] + 152 };
        const step = Math.min(1, delta * 0.0022);
        position.x += (target.x - position.x) * step;
        position.y += (target.y - position.y) * step;
      });
      drawScene(context, agentRef.current, positions, time);
      frame = window.requestAnimationFrame(animate);
    };

    frame = window.requestAnimationFrame(animate);
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(frame);
    };
  }, [authChecked, floorMode, isAuthenticated]);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    try {
      const response = await fetch('/api/office/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({ username: loginUsername, password: loginPassword }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Unable to sign in.');
      if (payload.authenticated !== true) throw new Error('Invalid username or password.');
      setIsAuthenticated(true);
      setLoginUsername('');
      setLoginPassword('');
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Unable to sign in.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    setAuthError('');
    try {
      const response = await fetch('/api/office/logout', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!response.ok) throw new Error(`Logout failed (${response.status})`);
      expireOfficeSession('');
      setApiConnected(false);
      setSyncMessage('');
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Unable to log out.');
    } finally {
      setLoggingOut(false);
    }
  };

  const simulateStatus = async (
    status: AgentStatus,
    onSaved?: () => void,
    agentName: AgentName = selectedAgent,
    taskOverride: string = task,
  ): Promise<boolean> => {
    const currentTask = taskOverride.trim().slice(0, 500);
    const updated: AgentState = {
      agent_name: agentName,
      status,
      current_task: currentTask,
      updated_at: new Date().toISOString(),
    };
    localOverrides.current[agentName] = updated;
    observedAgentStates.current.set(agentName, updated);
    setAgents((current) => current.map((agent) => (
      agent.agent_name === agentName ? updated : agent
    )));
    setSubmitting(true);

    try {
      const response = await fetch('/api/agent-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({
          agent_name: agentName,
          status,
          current_task: currentTask,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (response.status === 401) {
        expireOfficeSession('Your office session has expired. Please sign in again.');
        return false;
      }
      if (!response.ok) throw new Error(payload.error || `Status update failed (${response.status})`);
      delete localOverrides.current[agentName];
      let savedAgent = updated;
      if (payload.agent) {
        const [saved] = normalizeAgentRows([payload.agent]);
        if (saved) {
          savedAgent = saved;
          setAgents((current) => current.map((agent) => (
            agent.agent_name === saved.agent_name ? saved : agent
          )));
        }
      }
      observedAgentStates.current.set(agentName, savedAgent);
      recordActivity(
        agentName,
        status === 'working' ? (currentTask || 'Order started') : `Set status to ${status}`,
        status,
        status === 'working' ? 'order' : 'status',
      );
      setApiConnected(true);
      setSyncMessage('');
      onSaved?.();
      return true;
    } catch {
      setApiConnected(false);
      const message = 'Preview only — update could not be saved to Supabase.';
      setSyncMessage(message);
      recordActivity(
        agentName,
        status === 'working'
          ? `Preview only · ${currentTask || 'Order started'}`
          : `Preview only · status set to ${status}`,
        status,
        status === 'working' ? 'order' : 'status',
      );
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendOrder = () => {
    if (!task.trim()) {
      setCommandNotice('Enter an order before sending.');
      return;
    }
    const agentName = selectedAgent;
    setCommandNotice('');
    void simulateStatus('working', () => {
      setCommandNotice(`Order sent to ${agentName}.`);
      speakAgentText(
        agentName,
        `${agentName}, order received. I'll handle the ${AGENT_ROLES[agentName]} work.`,
      );
    }, agentName, task);
  };

  const speakAgentText = (agentName: AgentName, text: string) => {
    if (!voiceEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.pitch = VOICE_PROFILES[agentName].pitch;
      utterance.rate = VOICE_PROFILES[agentName].rate;
      window.speechSynthesis.speak(utterance);
    } catch {
      return;
    }
  };

  const handleSendChat = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const agentName = selectedAgent;
    const message = (chatDrafts[agentName] || '').trim();
    if (!message || chatSendingAgent) return;

    const previousMessages = chatThreads[agentName].slice(-16);
    const userMessage: AgentChatMessage = {
      id: ++chatSequence.current,
      role: 'user',
      content: message,
      timestamp: new Date().toISOString(),
    };
    setChatThreads((current) => ({
      ...current,
      [agentName]: [...current[agentName], userMessage].slice(-40),
    }));
    setChatDrafts((current) => ({ ...current, [agentName]: '' }));
    setChatSendingAgent(agentName);
    setChatNotice('');
    setChatError('');

    try {
      const response = await fetch('/api/office/agent-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({
          agent_name: agentName,
          message,
          history: previousMessages.map(({ role, content }) => ({ role, content })),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (response.status === 401) {
        expireOfficeSession('Your office session has expired. Please sign in again.');
        return;
      }
      if (!response.ok || typeof payload.reply !== 'string') {
        throw new Error(payload.error || `Chat request failed (${response.status})`);
      }

      const reply: AgentChatMessage = {
        id: ++chatSequence.current,
        role: 'assistant',
        content: payload.reply,
        timestamp: new Date().toISOString(),
        ...(payload.provider === 'gemini' || payload.provider === 'groq' || payload.provider === 'fallback'
          ? { provider: payload.provider }
          : {}),
      };
      setChatThreads((current) => ({
        ...current,
        [agentName]: [...current[agentName], reply].slice(-40),
      }));
      speakAgentText(agentName, reply.content);

      const synced = await simulateStatus('working', undefined, agentName, message);
      setChatNotice(synced
        ? `Prompt synced to ${agentName}'s live status.`
        : 'Reply received, but the prompt could not be synced to live status.');
    } catch (error) {
      setChatError(error instanceof Error ? error.message : 'Unable to send this message.');
    } finally {
      setChatSendingAgent(null);
    }
  };

  const handleCopyPrompt = async () => {
    const selectedState = agents.find((agent) => agent.agent_name === selectedAgent);
    const lastChatPrompt = [...chatThreads[selectedAgent]].reverse().find((entry) => entry.role === 'user')?.content;
    const order = task.trim() ||
      (chatDrafts[selectedAgent] || '').trim() ||
      lastChatPrompt ||
      selectedState?.current_task ||
      'No specific order. Ask the user to clarify the task.';
    const prompt = [
      `# VS Code Copilot Task: ${selectedAgent}`,
      '',
      `You are the **${selectedAgent}**, a ${AGENT_ROLES[selectedAgent]} working in the QG Store project.`,
      '',
      '## Assignment',
      order,
      '',
      '## Working guidelines',
      '- Inspect the relevant code before making changes.',
      '- Keep changes focused on this assignment and preserve existing behavior.',
      '- Run the relevant checks before reporting completion.',
    ].join('\n');

    setCommandNotice('');
    try {
      if (!navigator.clipboard?.writeText) {
        setCommandNotice('Clipboard access is unavailable in this browser.');
        return;
      }
      await navigator.clipboard.writeText(prompt);
      setCommandNotice(`VS Code Copilot prompt copied for ${selectedAgent}.`);
    } catch {
      setCommandNotice('Unable to copy the VS Code Copilot prompt.');
    }
  };

  const handleVoiceToggle = () => {
    if (voiceEnabled && typeof window !== 'undefined') {
      try {
        window.speechSynthesis.cancel();
      } catch {
        setVoiceEnabled(false);
        return;
      }
    }
    setVoiceEnabled(!voiceEnabled);
  };

  const handleSelectAgent = (agentName: AgentName) => {
    if (agentName !== selectedAgent) {
      setTask(agents.find((agent) => agent.agent_name === agentName)?.current_task || '');
    }
    setSelectedAgent(agentName);
    setCommandNotice('');
  };

  const handleCameraPreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    setResetViewToken((token) => token + 1);
  };

  const handleShowSync = async () => {
    setShowSyncing(true);
    setShowNotice('');
    setShowSyncWarnings([]);
    setShowError('');
    try {
      const response = await fetch('/api/office/shows/sync', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const payload = await response.json().catch(() => ({}));
      if (response.status === 401) {
        expireOfficeSession('Your office session has expired. Please sign in again.');
        return;
      }
      if (!response.ok) throw new Error(payload.error || `Sync failed (${response.status})`);
      const sources = Object.values(payload.sources || {}) as Array<Record<string, unknown>>;
      const updated = sources.reduce((total, source) => total + Number(source.updated || source.matched || 0), 0);
      const warnings = Array.isArray(payload.warnings)
        ? payload.warnings.filter((warning): warning is OfficeSyncWarning =>
          Boolean(warning) && typeof warning === 'object' &&
          typeof warning.source === 'string' && typeof warning.reason === 'string')
          .map(({ source, reason }) => ({ source: source.slice(0, 80), reason: reason.slice(0, 500) }))
        : [];
      setShowSyncWarnings(warnings);
      const refreshed = await refreshOfficeShows();
      if (refreshed) {
        setShowNotice(`Source sync finished · ${updated} show updates${warnings.length ? ` · ${warnings.length} warning${warnings.length === 1 ? '' : 's'}` : ''}.`);
      }
    } catch (error) {
      setShowError(error instanceof Error ? error.message : 'Unable to sync show sources.');
    } finally {
      setShowSyncing(false);
    }
  };

  const handleQuickShowSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setShowSaving(true);
    setShowError('');
    setShowNotice('');
    try {
      const response = await fetch('/api/office/shows', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({
          show_name: quickShowName,
          venue: quickShowVenue,
          city: quickShowCity,
          start_date: quickShowDate || undefined,
          email_text: pastedEmail,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (response.status === 401) {
        expireOfficeSession('Your office session has expired. Please sign in again.');
        return;
      }
      if (!response.ok) throw new Error(payload.error || `Unable to save show (${response.status})`);
      setQuickShowName('');
      setQuickShowVenue('');
      setQuickShowCity('');
      setQuickShowDate('');
      setPastedEmail('');
      setShowNotice(`Added ${payload.show.show_name} to the radar.`);
      await refreshOfficeShows();
    } catch (error) {
      setShowError(error instanceof Error ? error.message : 'Unable to add this show.');
    } finally {
      setShowSaving(false);
    }
  };

  const handlePricingUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    if (!/\.xlsx?$/i.test(file.name) || file.size > 10 * 1024 * 1024) {
      setShowError('Choose an .xlsx pricing sheet up to 10 MB.');
      return;
    }
    setShowSaving(true);
    setShowError('');
    setShowNotice('');
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = '';
      for (let index = 0; index < bytes.length; index += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
      }
      const response = await fetch('/api/office/shows/parse-xlsx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({ filename: file.name, base64: btoa(binary) }),
      });
      const payload = await response.json().catch(() => ({}));
      if (response.status === 401) {
        expireOfficeSession('Your office session has expired. Please sign in again.');
        return;
      }
      if (!response.ok) throw new Error(payload.error || `Pricing upload failed (${response.status})`);
      setShowNotice(`Pricing parsed for ${payload.show.show_name}.`);
      await refreshOfficeShows();
    } catch (error) {
      setShowError(error instanceof Error ? error.message : 'Unable to parse the pricing sheet.');
    } finally {
      setShowSaving(false);
    }
  };

  const updateShow = async (id: string, update: Partial<OfficeShow>) => {
    setShowUpdatingId(id);
    setShowError('');
    try {
      const response = await fetch(`/api/office/shows/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify(update),
      });
      const payload = await response.json().catch(() => ({}));
      if (response.status === 401) {
        expireOfficeSession('Your office session has expired. Please sign in again.');
        return;
      }
      if (!response.ok) throw new Error(payload.error || `Show update failed (${response.status})`);
      setOfficeShows((current) => current.map((show) => show.id === id ? payload.show as OfficeShow : show));
      setShowNotice(`${payload.show.show_name} updated.`);
    } catch (error) {
      setShowError(error instanceof Error ? error.message : 'Unable to update this show.');
    } finally {
      setShowUpdatingId('');
    }
  };

  const removeShow = async (show: OfficeShow) => {
    if (!window.confirm(`Remove ${show.show_name} from the operations radar?`)) return;
    setShowError('');
    try {
      const response = await fetch(`/api/office/shows/${encodeURIComponent(show.id)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const payload = await response.json().catch(() => ({}));
      if (response.status === 401) {
        expireOfficeSession('Your office session has expired. Please sign in again.');
        return;
      }
      if (!response.ok) throw new Error(payload.error || `Show delete failed (${response.status})`);
      setOfficeShows((current) => current.filter((row) => row.id !== show.id));
      setShowNotice(`${show.show_name} removed.`);
    } catch (error) {
      setShowError(error instanceof Error ? error.message : 'Unable to remove this show.');
    }
  };

  const copyShowOutreach = async (show: OfficeShow) => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is unavailable in this browser.');
      await navigator.clipboard.writeText(show.mailshake_copy || '');
      setShowNotice(`Mailshake copy ready for ${show.show_name}.`);
      setShowError('');
    } catch (error) {
      setShowError(error instanceof Error ? error.message : 'Unable to copy the Mailshake text.');
    }
  };

  const visibleShows = officeShows.filter((show) => {
    if (showFilter === 'unworked') return show.is_unworked;
    if (showFilter === 'alarm') return show.days_until_show !== null && show.days_until_show < 30;
    if (showFilter === 'cancellation') return Boolean(show.cancellation_deadline);
    if (showFilter === 'mailshake') return show.pricing_status === 'priced' && show.mailshake_status === 'not_started';
    return true;
  });
  const showFilterOptions: Array<{ value: ShowFilter; label: string; count: number }> = [
    { value: 'all', label: 'All Shows', count: officeShows.length },
    { value: 'unworked', label: 'Unworked', count: officeShows.filter((show) => show.is_unworked).length },
    { value: 'alarm', label: '< 30 Days Alarm', count: officeShows.filter((show) => show.days_until_show !== null && show.days_until_show < 30).length },
    { value: 'cancellation', label: 'Cancellation Deadlines', count: officeShows.filter((show) => Boolean(show.cancellation_deadline)).length },
    { value: 'mailshake', label: 'Ready for Mailshake', count: officeShows.filter((show) => show.pricing_status === 'priced' && show.mailshake_status === 'not_started').length },
  ];
  const formatMoney = (value: number | null) => value === null
    ? '—'
    : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(value);
  const formatShowDate = (value: string | null) => value
    ? new Date(`${value}T00:00:00`).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })
    : 'Date pending';

  const activeCount = agents.filter((agent) => agent.status === 'working').length;
  const idleCount = agents.filter((agent) => agent.status === 'idle').length;
  const utilization = agents.length ? Math.round((activeCount / agents.length) * 100) : 0;
  const updatedTime = agents.reduce((latest, agent) => (
    agent.updated_at > latest ? agent.updated_at : latest
  ), '');
  const selectedAgentState = agents.find((agent) => agent.agent_name === selectedAgent);
  const voiceAvailable = typeof window !== 'undefined'
    && 'speechSynthesis' in window
    && typeof SpeechSynthesisUtterance !== 'undefined';

  if (!authChecked) {
    return (
      <section className="office-auth-shell">
        <div className="office-auth-card office-auth-checking" role="status">
          <span className="office-auth-mark"><LockKeyhole size={21} /></span>
          <span className="office-auth-kicker">PRIVATE OPERATIONS FLOOR</span>
          <h2>Verifying access</h2>
          <p>Checking your administrator session…</p>
        </div>
      </section>
    );
  }

  if (!isAuthenticated) {
    return (
      <section className="office-auth-shell">
        <div className="office-auth-card">
          <div className="office-auth-mark"><LockKeyhole size={21} /></div>
          <div className="office-auth-kicker">PRIVATE OPERATIONS FLOOR</div>
          <h2>Admin <em>access</em></h2>
          <p>Sign in to enter the Digital Office. This workspace is private.</p>
          <form className="office-login-form" autoComplete="off" onSubmit={(event) => void handleLogin(event)}>
            <label>
              <span>USERNAME</span>
              <input
                autoComplete="off"
                required
                maxLength={128}
                value={loginUsername}
                onChange={(event) => setLoginUsername(event.target.value)}
                placeholder="Office username"
              />
            </label>
            <label>
              <span>PASSWORD</span>
              <input
                type="password"
                autoComplete="new-password"
                required
                maxLength={1024}
                value={loginPassword}
                onChange={(event) => setLoginPassword(event.target.value)}
                placeholder="Your password"
              />
            </label>
            {authError && <div className="office-auth-error" role="alert">{authError}</div>}
            <button type="submit" className="office-login-submit" disabled={authBusy}>
              {authBusy ? <RefreshCw size={15} className="office-spin" /> : <LockKeyhole size={15} />}
              {authBusy ? 'VERIFYING…' : 'ENTER OFFICE'}
            </button>
          </form>
          <div className="office-auth-foot"><span /> SESSION ENCRYPTED · PRIVATE ACCESS ONLY</div>
        </div>
      </section>
    );
  }

  return (
    <section className="digital-office space-y-5">
      <header className="office-heading">
        <div style={{ flex: 1 }}>
          <div className="office-kicker"><span /> LIVE AGENT FLOOR · QG SYSTEMS</div>
          <h2>Digital <em>Office</em></h2>
          <p>Eight specialists, one shared workspace. Watch the operation unfold.</p>
        </div>
        <div className="office-header-actions">
          <div className="office-live-state">
            <span className={apiConnected ? 'office-live-dot' : 'office-live-dot office-live-dot--quiet'} />
            <div>
              <strong>{apiConnected ? 'PROTECTED API' : 'API OFFLINE'}</strong>
              <small>{apiConnected ? 'Authenticated status polling' : 'Waiting for status endpoint'}</small>
            </div>
          </div>
          <button type="button" className="office-logout" onClick={() => void handleLogout()} disabled={loggingOut}>
            <LogOut size={14} /> {loggingOut ? 'SIGNING OUT' : 'LOG OUT'}
          </button>
        </div>
      </header>

      <div className="office-overview">
        <div className="office-overview-label"><Activity size={14} /> FLOOR STATUS</div>
        {agents.map((agent, index) => (
          <div className="office-agent-chip" key={agent.agent_name}>
            <span className={`office-agent-avatar office-agent-avatar--${index}`} />
            <span className="office-chip-name">{agent.agent_name}</span>
            <span className={`office-status-pill office-status-pill--${agent.status}`}>
              <i />{agent.status}
            </span>
            <span className={`office-team-badge office-team-badge--${AGENT_TEAMS[agent.agent_name].toLowerCase()}`}>
              {AGENT_TEAMS[agent.agent_name]}
            </span>
          </div>
        ))}
        <div className="office-overview-count"><b>{String(activeCount).padStart(2, '0')}</b><span>ON TASK</span></div>
      </div>

      <div className="office-room-frame">
        <div className="office-room-topline">
          <span><Monitor size={13} /> OPERATIONS FLOOR</span>
          <div className="office-floor-tools">
            <div className="office-floor-toggle" role="group" aria-label="Operations floor view">
              <button
                type="button"
                aria-pressed={floorMode === '2d'}
                onClick={() => setFloorMode('2d')}
              >
                2D
              </button>
              <button
                type="button"
                aria-pressed={floorMode === '3d'}
                onClick={() => {
                  setFloorFallbackMessage('');
                  setFloorMode('3d');
                }}
              >
                3D
              </button>
            </div>
            {floorMode === '3d' && (
              <>
                <div className="office-camera-presets" role="group" aria-label="3D camera presets">
                  <button type="button" aria-pressed={cameraPreset === 'overview'} onClick={() => handleCameraPreset('overview')}>Overview</button>
                  <button type="button" aria-pressed={cameraPreset === 'desks'} onClick={() => handleCameraPreset('desks')}>Desks</button>
                  <button type="button" aria-pressed={cameraPreset === 'lounge'} onClick={() => handleCameraPreset('lounge')}>Lounge</button>
                </div>
                <button
                  type="button"
                  className="office-floor-reset"
                  onClick={() => handleCameraPreset('overview')}
                >
                  <RotateCcw size={11} /> Reset View
                </button>
              </>
            )}
            <span><Radio size={12} /> FEED {apiConnected ? 'SYNC' : 'OFFLINE'}</span>
          </div>
        </div>
        <div className="office-canvas-scroll">
          {floorMode === '2d' ? (
            <canvas
              ref={canvasRef}
              className="office-canvas"
              aria-label="Animated pixel-art office showing eight agents at their desks or in the lounge"
            />
          ) : (
            <Suspense fallback={<div className="office-3d-loading" role="status">LOADING 3D FLOOR…</div>}>
              <DigitalOffice3D
                agents={agents}
                selectedAgent={selectedAgent}
                cameraPreset={cameraPreset}
                resetViewToken={resetViewToken}
                onSelectAgent={handleSelectAgent}
                onFallback={() => {
                  setFloorFallbackMessage('3D graphics are unavailable in this browser. Showing the 2D floor instead.');
                  setFloorMode('2d');
                }}
              />
            </Suspense>
          )}
        </div>
        <div className="office-room-bottomline">
          <span><Sofa size={13} /> LOUNGE</span>
          <span><Coffee size={13} /> COFFEE STATION</span>
          <span><Sprout size={13} /> GREEN ZONE</span>
          <span className="office-updated">
            <RefreshCw size={11} /> {updatedTime ? `SYNCED ${new Date(updatedTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'AWAITING SIGNAL'}
          </span>
        </div>
        {floorFallbackMessage && <div className="office-floor-fallback" role="status">{floorFallbackMessage}</div>}
      </div>

      <div className="office-deck-grid">
        <section className="office-command-panel office-glass-panel" aria-label="Agent command deck">
          <div className="office-command-header">
            <div className="office-control-copy">
              <span className="office-control-icon"><Activity size={16} /></span>
              <div>
                <strong>Command deck</strong>
                <small>Send a focused order to any specialist.</small>
              </div>
            </div>
            <div className="office-selected-agent">
              <span>SELECTED AGENT</span>
              <strong>{selectedAgent}</strong>
              <span className={`office-status-pill office-status-pill--${selectedAgentState?.status || 'idle'}`}>
                <i />{selectedAgentState?.status || 'idle'}
              </span>
            </div>
          </div>
          <div className="office-command-entry">
            <label className="office-select-wrap">
              <span>AGENT</span>
              <select value={selectedAgent} onChange={(event) => handleSelectAgent(event.target.value as AgentName)}>
                {AGENT_NAMES.map((name) => <option key={name}>{name}</option>)}
              </select>
            </label>
            <label className="office-task-wrap">
              <span>ORDER</span>
              <input
                value={task}
                onChange={(event) => setTask(event.target.value.slice(0, 500))}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.nativeEvent.isComposing) handleSendOrder();
                }}
                placeholder="Write an order for this agent…"
                maxLength={500}
              />
            </label>
            <button
              type="button"
              className="office-send-order"
              onClick={handleSendOrder}
              disabled={submitting || !task.trim()}
            >
              <Send size={13} /> {submitting ? 'SENDING…' : 'SEND ORDER'}
            </button>
          </div>
          <div className="office-role-presets" role="group" aria-label={`${selectedAgent} order presets`}>
            <span>QUICK ORDERS</span>
            <div>
              {ORDER_PRESETS[selectedAgent].map((preset) => (
                <button
                  type="button"
                  key={preset.label}
                  onClick={() => setTask(preset.order)}
                  title={preset.order}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
          <div className="office-command-footer">
            <div className="office-control-actions" aria-label="Quick agent states">
              <button type="button" className="office-action office-action--idle" onClick={() => void simulateStatus('idle')} disabled={submitting}>
                <Sofa size={12} /> Idle
              </button>
              <button type="button" className="office-action office-action--done" onClick={() => void simulateStatus('done')} disabled={submitting}>
                <Check size={13} /> Done
              </button>
              <button type="button" className="office-action office-action--error" onClick={() => void simulateStatus('error')} disabled={submitting}>
                <span>!</span> Error
              </button>
            </div>
            <div className="office-command-tools">
              <button type="button" className="office-action office-action--utility" onClick={() => void handleCopyPrompt()}>
                <Copy size={12} /> Copy Copilot Prompt
              </button>
              <button
                type="button"
                className="office-action office-action--utility"
                onClick={handleVoiceToggle}
                disabled={!voiceAvailable}
                aria-pressed={voiceEnabled}
                aria-label={voiceEnabled ? 'Turn voice confirmations off' : 'Turn voice confirmations on'}
              >
                {voiceEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
                Voice {voiceEnabled ? 'On' : 'Off'}
              </button>
            </div>
          </div>
          {commandNotice && <div className="office-command-notice" role="status">{commandNotice}</div>}
        </section>

        <aside className="office-analytics-panel office-glass-panel" aria-label="Studio analytics and telemetry">
          <header className="office-analytics-header">
            <div>
              <span className="office-analytics-eyebrow">STUDIO TELEMETRY</span>
              <h3>Live analytics</h3>
            </div>
            <span className={`office-telemetry-state${apiConnected ? ' is-live' : ''}`}>
              <i /> {apiConnected ? 'LIVE' : 'RECONNECTING'}
            </span>
          </header>

          <div className="office-utilization">
            <div className="office-utilization-copy">
              <span>Fleet utilization</span>
              <strong>{utilization}<small>%</small></strong>
            </div>
            <div
              className="office-utilization-track"
              role="progressbar"
              aria-label="Working agent utilization"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={utilization}
            >
              <span style={{ width: `${utilization}%` }} />
            </div>
            <div className="office-utilization-legend">
              <span><i className="is-working" /> {activeCount} working</span>
              <span><i className="is-idle" /> {idleCount} idle</span>
              <span>{agents.length} total</span>
            </div>
          </div>

          <div className="office-telemetry-list" aria-label="Agent status freshness">
            {agents.map((agent, index) => (
              <div className="office-telemetry-row" key={agent.agent_name}>
                <span className={`office-agent-avatar office-agent-avatar--${index}`} />
                <strong>{agent.agent_name}</strong>
                <span className={`office-status-pill office-status-pill--${agent.status}`}>
                  <i />{agent.status}
                </span>
                <time dateTime={agent.updated_at}>{formatFreshness(agent.updated_at, now)}</time>
              </div>
            ))}
          </div>

          <div className="office-active-tasks">
            <span>ACTIVE TASKS</span>
            {agents.filter((agent) => agent.status === 'working').length ? (
              agents.filter((agent) => agent.status === 'working').map((agent) => (
                <p key={agent.agent_name}>
                  <strong>{agent.agent_name}</strong>
                  {agent.current_task || 'Working without a task description'}
                </p>
              ))
            ) : (
              <p className="office-empty-note">No active orders right now.</p>
            )}
          </div>

          <div className="office-activity-section">
            <div className="office-activity-heading">
              <span>LIVE ACTIVITY</span>
              <small>{activityLog.length} recent updates</small>
            </div>
            <ol className="office-activity-log" aria-label="Recent agent activity">
              {activityLog.length ? activityLog.map((item) => (
                <li key={item.id}>
                  <span className={`office-activity-indicator office-activity-indicator--${item.status}`} />
                  <div>
                    <strong>{item.agent_name}</strong>
                    <p>{item.detail}</p>
                  </div>
                  <time dateTime={item.timestamp}>{new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
                </li>
              )) : (
                <li className="office-activity-empty">Waiting for agent activity…</li>
              )}
            </ol>
          </div>
        </aside>
      </div>

      <section className="office-chat-panel office-glass-panel" aria-label={`${selectedAgent} conversation`}>
        <header className="office-chat-heading">
          <div>
            <span className="office-analytics-eyebrow">PRIVATE AGENT THREAD</span>
            <h3>Chat with <em>{selectedAgent}</em></h3>
            <p>Each specialist keeps a separate conversation. Prompts are also synced to the live task status.</p>
          </div>
          <span className={`office-status-pill office-status-pill--${selectedAgentState?.status || 'idle'}`}>
            <i />{selectedAgentState?.status || 'idle'}
          </span>
        </header>

        <div className="office-chat-thread" ref={chatThreadRef} role="log" aria-live="polite" aria-relevant="additions">
          {chatThreads[selectedAgent].length ? chatThreads[selectedAgent].map((entry) => (
            <article className={`office-chat-message office-chat-message--${entry.role}`} key={entry.id}>
              <div className="office-chat-message-meta">
                <strong>{entry.role === 'user' ? 'YOU' : selectedAgent.toUpperCase()}</strong>
                {entry.provider && <span>{entry.provider}</span>}
                <time dateTime={entry.timestamp}>
                  {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </time>
              </div>
              <div className="office-chat-message-content">{renderChatMarkdown(entry.content)}</div>
            </article>
          )) : (
            <div className="office-chat-empty">
              <span className="office-control-icon"><Activity size={16} /></span>
              <strong>Start a private thread with {selectedAgent}.</strong>
              <p>Ask a question or send a focused task. Switching agents returns to that agent’s thread.</p>
            </div>
          )}
          {chatSendingAgent === selectedAgent && (
            <div className="office-chat-typing" role="status">{selectedAgent} is preparing a reply…</div>
          )}
        </div>

        <form className="office-chat-form" onSubmit={(event) => void handleSendChat(event)}>
          <label htmlFor="office-agent-chat-input" className="office-visually-hidden">Message {selectedAgent}</label>
          <textarea
            id="office-agent-chat-input"
            value={chatDrafts[selectedAgent] || ''}
            onChange={(event) => {
              const value = event.target.value.slice(0, 4000);
              setChatDrafts((current) => ({ ...current, [selectedAgent]: value }));
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder={`Message ${selectedAgent}…`}
            maxLength={4000}
            rows={2}
            disabled={chatSendingAgent !== null}
          />
          <button
            type="submit"
            className="office-send-order"
            disabled={chatSendingAgent !== null || !(chatDrafts[selectedAgent] || '').trim()}
          >
            <Send size={13} /> {chatSendingAgent === selectedAgent ? 'THINKING…' : 'SEND MESSAGE'}
          </button>
        </form>
        {(chatNotice || chatError) && (
          <div className={`office-chat-feedback${chatError ? ' is-error' : ''}`} role={chatError ? 'alert' : 'status'}>
            {chatError || chatNotice}
          </div>
        )}
      </section>

      <section className="office-show-radar office-glass-panel" aria-label="Show operations and booking radar">
        <header className="office-radar-heading">
          <div>
            <span className="office-analytics-eyebrow">BOOKING &amp; OPS AGENT</span>
            <h3>Show operations <em>radar</em></h3>
            <p>Unworked shows, hotel pricing, cancellation windows, and outreach readiness.</p>
          </div>
          <button type="button" className="office-sync-sources" onClick={() => void handleShowSync()} disabled={showSyncing || showLoading}>
            <RefreshCw size={13} className={showSyncing ? 'office-spin' : ''} />
            {showSyncing ? 'SYNCING SOURCES…' : 'SYNC ALL SOURCES'}
          </button>
        </header>

        <div className="office-integration-strip" aria-label="Connector status">
          {([
            ['gmail', 'Gmail'],
            ['outlook', 'Outlook Pricing'],
            ['mailshake', 'Mailshake'],
            ['signnow', 'SignNow'],
          ] as Array<[keyof OfficeIntegrationFlags, string]>).map(([key, label]) => (
            <div className={`office-connector-pill${integrations?.[key] ? ' is-connected' : ''}`} key={key}>
              <i />
              <span>{label}</span>
              <strong>{integrations?.[key] ? 'CONNECTED' : 'AWAITING KEY'}</strong>
            </div>
          ))}
          <span className="office-source-note">Connector credentials remain server-side.</span>
        </div>

        <div className="office-radar-toolbar">
          <div className="office-show-filters" role="group" aria-label="Filter shows">
            {showFilterOptions.map((filter) => (
              <button
                type="button"
                key={filter.value}
                className={showFilter === filter.value ? 'is-selected' : ''}
                aria-pressed={showFilter === filter.value}
                onClick={() => setShowFilter(filter.value)}
              >
                {filter.label}<span>{filter.count}</span>
              </button>
            ))}
          </div>
          <label className="office-pricing-upload">
            <input
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(event) => void handlePricingUpload(event)}
              disabled={showSaving}
            />
            <FileUp size={14} /> {showSaving ? 'PROCESSING…' : 'UPLOAD .XLSX PRICING'}
          </label>
        </div>

        <form className="office-quick-show-form" onSubmit={(event) => void handleQuickShowSubmit(event)}>
          <div className="office-quick-form-heading">
            <span className="office-control-icon"><Plus size={16} /></span>
            <div><strong>Quick add / paste email</strong><small>Enter a show or paste its announcement to extract details.</small></div>
          </div>
          <div className="office-quick-show-fields">
            <label><span>SHOW NAME</span><input required maxLength={180} value={quickShowName} onChange={(event) => setQuickShowName(event.target.value)} placeholder="e.g. Global Pet Expo" /></label>
            <label><span>VENUE</span><input maxLength={500} value={quickShowVenue} onChange={(event) => setQuickShowVenue(event.target.value)} placeholder="Convention center" /></label>
            <label><span>CITY</span><input maxLength={500} value={quickShowCity} onChange={(event) => setQuickShowCity(event.target.value)} placeholder="City, state" /></label>
            <label><span>START DATE</span><input type="date" value={quickShowDate} onChange={(event) => setQuickShowDate(event.target.value)} /></label>
          </div>
          <div className="office-quick-show-submit">
            <textarea value={pastedEmail} onChange={(event) => setPastedEmail(event.target.value.slice(0, 30000))} placeholder="Paste show announcement or supplier email (Show Name, Venue, City, dates, TBO / Travellanda cancellation deadline)…" />
            <button type="submit" className="office-send-order" disabled={showSaving || !quickShowName.trim()}>
              <Plus size={13} /> {showSaving ? 'SAVING…' : 'ADD TO RADAR'}
            </button>
          </div>
        </form>

        {(showNotice || showError || showSyncWarnings.length > 0) && (
          <div className={`office-radar-notice${showError ? ' is-error' : ''}`} role={showError ? 'alert' : 'status'}>
            {showError ? <AlertTriangle size={13} /> : <Check size={13} />}
            <div>
              <span>{showError || showNotice}</span>
              {showSyncWarnings.map((warning, index) => (
                <div key={`${warning.source}-${index}`}><strong>{warning.source}:</strong> {warning.reason}</div>
              ))}
            </div>
            <button type="button" aria-label="Dismiss message" onClick={() => { setShowError(''); setShowNotice(''); setShowSyncWarnings([]); }}><X size={13} /></button>
          </div>
        )}

        <div className="office-show-list-header">
          <div><strong>Tracked shows</strong><span>{visibleShows.length} / {officeShows.length}</span></div>
          {showLoading && <span className="office-show-loading"><RefreshCw size={12} className="office-spin" /> REFRESHING</span>}
        </div>
        {visibleShows.length ? (
          <div className="office-show-grid">
            {visibleShows.map((show) => (
              <article className={`office-show-card office-show-card--${show.urgency}`} key={show.id}>
                <header className="office-show-card-heading">
                  <div className="office-show-title">
                    <span className={`office-urgency-badge is-${show.urgency}`}>
                      {show.urgency === 'critical' ? <AlertTriangle size={11} /> : <CalendarDays size={11} />}
                      {show.days_until_show === null ? 'DATE PENDING' : show.days_until_show < 0 ? `${Math.abs(show.days_until_show)} DAYS PAST` : `${show.days_until_show} DAYS LEFT`}
                    </span>
                    <h4>{show.show_name}</h4>
                    <p><MapPin size={12} /> {[show.venue, show.city].filter(Boolean).join(' · ') || 'Venue / city not set'}</p>
                  </div>
                  <button type="button" className="office-show-delete" aria-label={`Remove ${show.show_name}`} title="Remove show" onClick={() => void removeShow(show)}>
                    <Trash2 size={13} />
                  </button>
                </header>

                <div className="office-show-facts">
                  <span><CalendarDays size={12} /> {formatShowDate(show.start_date)}{show.end_date ? ` — ${formatShowDate(show.end_date)}` : ''}</span>
                  {show.cancellation_deadline ? (
                    <span className="office-cancellation-badge">
                      <AlertTriangle size={11} /> {show.cancellation_provider || 'CANCEL'} · {show.days_until_cancellation === null ? formatShowDate(show.cancellation_deadline) : show.days_until_cancellation < 0 ? `${Math.abs(show.days_until_cancellation)}d overdue` : `${show.days_until_cancellation}d left`}
                    </span>
                  ) : <span className="office-no-deadline">No cancellation deadline</span>}
                </div>

                <div className="office-hotel-comparison">
                  <div className="office-hotel-heading">
                    <div><strong>{show.hotel_name || 'Hotel pricing pending'}</strong><small>{[show.hotel_rating, show.hotel_distance, show.nights ? `${show.nights} nights` : ''].filter(Boolean).join(' · ') || 'Upload a pricing sheet to compare rates'}</small></div>
                    {show.hotel_name && <span className="office-hotel-tag">HOTEL</span>}
                  </div>
                  <div className="office-rate-pair">
                    <div><span>CON</span><strong>{formatMoney(show.con_rate)}</strong></div>
                    <div><span>TBO</span><strong>{formatMoney(show.tbo_rate)}</strong></div>
                    <div className="is-exclusive"><span>EXCLUSIVE</span><strong>{formatMoney(show.exclusive_rate)}</strong></div>
                  </div>
                </div>

                <div className="office-show-controls">
                  <label><span>PRICING</span><select value={show.pricing_status} disabled={showUpdatingId === show.id} onChange={(event) => void updateShow(show.id, { pricing_status: event.target.value })}>
                    <option value="pending_pricing">Pending pricing</option><option value="priced">Priced</option>
                  </select></label>
                  <label><span>MAILSHAKE</span><select value={show.mailshake_status} disabled={showUpdatingId === show.id} onChange={(event) => void updateShow(show.id, { mailshake_status: event.target.value })}>
                    <option value="not_started">Not started</option><option value="draft">Draft</option><option value="active">Active</option><option value="paused">Paused</option><option value="replied">Replied</option><option value="complete">Complete</option>
                  </select></label>
                  <label><span>CANCEL VIA</span><select value={show.cancellation_provider || ''} disabled={showUpdatingId === show.id} onChange={(event) => void updateShow(show.id, { cancellation_provider: event.target.value ? event.target.value as OfficeShow['cancellation_provider'] : null })}>
                    <option value="">Provider…</option><option value="TBO">TBO</option><option value="Travellanda">Travellanda</option>
                  </select></label>
                  <label><span>DEADLINE</span><input type="date" value={show.cancellation_deadline || ''} disabled={showUpdatingId === show.id} onChange={(event) => void updateShow(show.id, { cancellation_deadline: event.target.value || null })} /></label>
                </div>

                <div className="office-show-link-row">
                  <label><Link size={12} /><input type="url" aria-label={`${show.show_name} SignNow link`} defaultValue={show.signnow_link || ''} placeholder="Attach SignNow booking link…" onBlur={(event) => {
                    const value = event.currentTarget.value.trim() || null;
                    if (value !== (show.signnow_link || null)) void updateShow(show.id, { signnow_link: value });
                  }} /></label>
                  {show.signnow_status && <span className="office-signnow-status">{show.signnow_status}</span>}
                  <button type="button" className="office-copy-outreach" disabled={!show.mailshake_copy} onClick={() => void copyShowOutreach(show)}>
                    <Copy size={12} /> COPY MAILSHAKE COPY
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="office-show-empty">
            {showLoading ? <RefreshCw size={17} className="office-spin" /> : <CalendarDays size={17} />}
            <strong>{officeShows.length ? 'No shows match this filter.' : 'The radar is clear.'}</strong>
            <span>{officeShows.length ? 'Choose another filter to see tracked shows.' : 'Sync connected sources, upload a pricing sheet, or add a show above.'}</span>
          </div>
        )}
      </section>

      <div className={`office-sync-note${syncMessage ? ' office-sync-note--warning' : ''}`}>
        {apiConnected ? <Wifi size={13} /> : <WifiOff size={13} />}
        <span>{syncMessage || (apiConnected ? 'Agent updates are syncing through the protected status endpoint.' : 'Status endpoint unavailable. Please retry in a moment.')}</span>
      </div>
    </section>
  );
}

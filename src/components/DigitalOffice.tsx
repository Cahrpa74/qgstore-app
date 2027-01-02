import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Activity, Check, Coffee, Copy, LockKeyhole, LogOut, Monitor, Radio, RefreshCw, RotateCcw, Send, Sofa, Sprout, Volume2, VolumeX, Wifi, WifiOff } from 'lucide-react';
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
type CameraPreset = 'overview' | 'walk';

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

const SCENE_WIDTH = 1600;
const SCENE_HEIGHT = 720;
const DigitalOffice3D = lazy(() => import('./DigitalOffice3D'));
// Mapped strictly by AGENT_NAMES index across partitioned Villa rooms:
// 0: App Builder, 1: Security & Deploy, 2: UI & 3D Designer, 3: AI Architect & Scout,
// 4: LeadGen & Verify, 5: Locator, 6: Pricing, 7: Sales Agent, 8: Client Closer & Follow-Up
const DESK_XS = [625, 165, 800, 975, 1170, 365, 1280, 1340, 1500];
const DESK_YS = [110, 445, 110, 110, 110, 445, 445, 110, 110];
const LOUNGE_XS = [590, 645, 700, 755, 810, 865, 920, 975, 1020];
const LOUNGE_Y = 540;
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
  { coat: '#d4a853', trim: '#f3e7c6', hair: '#263447', skin: '#f0bd91', accent: '#e0b857' },
  { coat: '#22b8a6', trim: '#9ce6db', hair: '#30304b', skin: '#d99b76', accent: '#4cc9e0' },
  { coat: '#8b7be0', trim: '#d2c9fa', hair: '#452f33', skin: '#e5b496', accent: '#a595f5' },
  { coat: '#4c94cf', trim: '#b8dcf8', hair: '#26364c', skin: '#e8b494', accent: '#5fb3f0' },
  { coat: '#329f79', trim: '#b2ebd5', hair: '#382d25', skin: '#c98567', accent: '#3fcf9e' },
  { coat: '#b88442', trim: '#e9d49a', hair: '#342934', skin: '#e4ad85', accent: '#e8b04b' },
  { coat: '#c4657a', trim: '#f5c6cf', hair: '#28242b', skin: '#d99c7d', accent: '#f07a8e' },
  { coat: '#3ca8be', trim: '#bcebf4', hair: '#302b31', skin: '#e2ae90', accent: '#4cc9e0' },
  { coat: '#7d6bc2', trim: '#cfc6f5', hair: '#2b2230', skin: '#dba685', accent: '#a595f5' },
];

const STATUS_COLORS: Record<AgentStatus, string> = {
  idle: '#7e8aa0',
  working: '#22b8a6',
  error: '#f07a8e',
  done: '#3fcf9e',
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
  // Manual path: CanvasRenderingContext2D.roundRect is missing in older browsers and
  // throwing here used to kill the draw loop, leaving a blank dark canvas.
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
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

function drawVillaRoom(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  accent: string,
  doorX: number,
  doorW: number,
  doorEdge: 'bottom' | 'top' | 'none',
) {
  ctx.fillStyle = 'rgba(10, 19, 34, 0.76)';
  roundedRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  roundedRect(ctx, x, y, w, h, 8);
  ctx.stroke();

  // Draw walkable doorway cutout
  if (doorEdge === 'bottom') {
    ctx.fillStyle = '#101c31';
    ctx.fillRect(doorX, y + h - 3, doorW, 6);
  } else if (doorEdge === 'top') {
    ctx.fillStyle = '#101c31';
    ctx.fillRect(doorX, y - 3, doorW, 6);
  }

  ctx.fillStyle = 'rgba(5, 10, 20, 0.92)';
  ctx.fillRect(x + 12, y + 8, Math.min(w - 24, title.length * 7.5 + 22), 19);
  ctx.fillStyle = accent;
  ctx.font = 'bold 10px monospace';
  ctx.fillText(title, x + 22, y + 21);
}

function drawScene(ctx: CanvasRenderingContext2D, agents: AgentState[], positions: Map<AgentName, { x: number; y: number }>, time: number) {
  ctx.clearRect(0, 0, SCENE_WIDTH, SCENE_HEIGHT);
  ctx.fillStyle = '#050a14';
  ctx.fillRect(0, 0, SCENE_WIDTH, SCENE_HEIGHT);

  const floor = ctx.createLinearGradient(0, 55, 0, SCENE_HEIGHT);
  floor.addColorStop(0, '#101c31');
  floor.addColorStop(1, '#0a1322');
  ctx.fillStyle = floor;
  ctx.fillRect(0, 55, SCENE_WIDTH, SCENE_HEIGHT - 55);

  // Header bar
  ctx.fillStyle = '#050a14';
  ctx.fillRect(0, 0, SCENE_WIDTH, 56);
  ctx.fillStyle = '#d4a853';
  ctx.fillRect(0, 54, SCENE_WIDTH, 2);
  ctx.fillStyle = '#22b8a6';
  ctx.fillRect(34, 25, 5, 5);
  ctx.font = 'bold 12px monospace';
  ctx.fillStyle = '#e9d49a';
  ctx.fillText('QGSTORE · EXECUTIVE VILLA FLOORPLAN', 48, 30);
  ctx.font = '10px monospace';
  ctx.fillStyle = '#a9b4c6';
  ctx.textAlign = 'right';
  ctx.fillText('CEO SUITE · 4 SPECIALIST ROOMS · 9 AGENTS', SCENE_WIDTH - 34, 30);
  ctx.textAlign = 'left';

  // Grand Promenade runner (walkable East-West corridor)
  ctx.fillStyle = 'rgba(212, 168, 83, 0.06)';
  ctx.fillRect(36, 304, SCENE_WIDTH - 72, 92);
  ctx.strokeStyle = 'rgba(212, 168, 83, 0.24)';
  ctx.setLineDash([8, 8]);
  ctx.strokeRect(36, 304, SCENE_WIDTH - 72, 92);
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(224, 192, 116, 0.68)';
  ctx.font = 'bold 9px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('GRAND PROMENADE · WALKABLE ACCESS TO ALL ROOMS', SCENE_WIDTH / 2, 353);
  ctx.textAlign = 'left';

  // Partitioned Villa Rooms (North Wing)
  drawVillaRoom(ctx, 36, 70, 470, 232, 'CEO & CO-FOUNDER SUITE', 'rgba(212, 168, 83, 0.78)', 226, 90, 'bottom');
  drawVillaRoom(ctx, 526, 70, 548, 232, 'ENGINEERING & UI ROOM', 'rgba(165, 149, 245, 0.68)', 755, 90, 'bottom');
  drawVillaRoom(ctx, 1094, 70, 470, 232, 'GROWTH & SALES ROOM', 'rgba(63, 207, 158, 0.68)', 1285, 90, 'bottom');

  // Partitioned Villa Rooms (South Wing)
  drawVillaRoom(ctx, 36, 400, 470, 294, 'OPS & SECURITY ROOM', 'rgba(76, 201, 224, 0.68)', 226, 90, 'top');
  drawVillaRoom(ctx, 526, 400, 548, 294, 'EXECUTIVE ATRIUM LOUNGE', 'rgba(212, 168, 83, 0.42)', 0, 0, 'none');
  drawVillaRoom(ctx, 1094, 400, 470, 294, 'FINANCE & PRICING ROOM', 'rgba(240, 122, 142, 0.68)', 1285, 90, 'top');

  // CEO Suite Dual Desk + Mahmoud & Amira
  ctx.fillStyle = '#2d2016';
  roundedRect(ctx, 130, 148, 270, 74, 8);
  ctx.fill();
  ctx.strokeStyle = '#d4a853';
  ctx.lineWidth = 2;
  roundedRect(ctx, 130, 148, 270, 74, 8);
  ctx.stroke();
  // Front gold nameplate
  ctx.fillStyle = '#050a14';
  ctx.fillRect(160, 200, 210, 18);
  ctx.fillStyle = '#f3e7c6';
  ctx.font = 'bold 8px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('MAHMOUD (CEO) · AMIRA (CO-FOUNDER)', 265, 212);
  ctx.textAlign = 'left';

  // Mahmoud avatar (deep navy suit + gold tie)
  ctx.fillStyle = '#0a1322';
  ctx.fillRect(194, 114, 24, 26);
  ctx.fillStyle = '#d4a853';
  ctx.fillRect(204, 116, 4, 18);
  ctx.fillStyle = '#d9a47e';
  ctx.fillRect(198, 98, 16, 16);
  ctx.fillStyle = '#181414';
  ctx.fillRect(197, 94, 18, 6);

  // Amira avatar (deep-plum blazer + rose-gold accent)
  ctx.fillStyle = '#251d36';
  ctx.fillRect(310, 114, 24, 26);
  ctx.fillStyle = '#e6b39a';
  ctx.fillRect(320, 116, 4, 18);
  ctx.fillStyle = '#e6b695';
  ctx.fillRect(314, 98, 16, 16);
  ctx.fillStyle = '#231817';
  ctx.fillRect(312, 94, 20, 12);

  // Plush lounge seating inside CEO suite
  ctx.fillStyle = '#2d251e';
  roundedRect(ctx, 84, 246, 56, 30, 6);
  ctx.fill();
  roundedRect(ctx, 162, 246, 56, 30, 6);
  ctx.fill();

  // Atrium sofa & coffee bar
  ctx.fillStyle = '#16243d';
  roundedRect(ctx, 680, 608, 220, 44, 8);
  ctx.fill();
  ctx.fillStyle = '#d4a853';
  ctx.fillRect(720, 578, 140, 16);
  ctx.fillStyle = '#3a281c';
  roundedRect(ctx, 975, 594, 72, 68, 6);
  ctx.fill();
  drawPlant(ctx, 562, 646, 0.95);
  drawPlant(ctx, 1495, 640, 1.0);
  drawPlant(ctx, 76, 650, 0.95);

  // Render 9 agent desks inside their assigned rooms
  agents.forEach((agent, index) => {
    const x = DESK_XS[index];
    const y = DESK_YS[index];
    const working = agent.status === 'working' || agent.status === 'done';
    const error = agent.status === 'error';
    const pulse = 0.45 + (Math.sin(time / 190) + 1) * 0.2;

    if (error) {
      ctx.strokeStyle = `rgba(240, 122, 142, ${pulse})`;
      ctx.lineWidth = 2;
      roundedRect(ctx, x - 74, y + 6, 148, 90, 8);
      ctx.stroke();
    }

    ctx.fillStyle = '#16243d';
    roundedRect(ctx, x - 68, y + 10, 136, 82, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(212, 168, 83, 0.34)';
    ctx.lineWidth = 1;
    roundedRect(ctx, x - 68, y + 10, 136, 82, 6);
    ctx.stroke();

    ctx.fillStyle = error ? '#4f212b' : working ? '#0d3b38' : '#101c31';
    roundedRect(ctx, x - 34, y + 18, 68, 36, 4);
    ctx.fill();
    if (working) {
      ctx.fillStyle = error ? '#f07a8e' : '#3fcf9e';
      ctx.fillRect(x - 26, y + 26, 22, 2);
      ctx.fillRect(x - 26, y + 34, 46, 2);
      ctx.fillRect(x - 26, y + 42, 34, 2);
    }

    ctx.fillStyle = '#6f7f96';
    ctx.fillRect(x - 28, y + 64, 56, 12);

    ctx.fillStyle = '#050a14';
    ctx.fillRect(x - 68, y - 10, 136, 17);
    ctx.fillStyle = '#eef2f8';
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    const shortName = agent.agent_name.length > 18 ? `${agent.agent_name.slice(0, 17)}…` : agent.agent_name;
    ctx.fillText(shortName.toUpperCase(), x, y + 2);
    ctx.textAlign = 'left';
  });

  // Render 9 moving agent avatars
  agents.forEach((agent, index) => {
    const current = positions.get(agent.agent_name) || { x: LOUNGE_XS[index], y: LOUNGE_Y };
    const palette = AVATARS[index];
    const bob = Math.sin(time / 210 + index * 2) * 1.1;
    const x = current.x;
    const y = current.y + bob;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath();
    ctx.ellipse(x, y + 2, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = palette.coat;
    ctx.fillRect(x - 9, y - 24, 18, 19);
    ctx.fillStyle = palette.trim;
    ctx.fillRect(x - 2, y - 23, 4, 13);
    ctx.fillStyle = '#1e2a3d';
    ctx.fillRect(x - 7, y - 6, 5, 7);
    ctx.fillRect(x + 2, y - 6, 5, 7);
    ctx.fillStyle = palette.skin;
    ctx.fillRect(x - 7, y - 39, 14, 14);
    ctx.fillStyle = palette.hair;
    ctx.fillRect(x - 8, y - 43, 16, 6);
    ctx.fillStyle = '#0a1322';
    ctx.fillRect(x - 4, y - 32, 2, 2);
    ctx.fillRect(x + 2, y - 32, 2, 2);

    if (agent.status === 'working') {
      ctx.fillStyle = '#0b282b';
      roundedRect(ctx, x - 34, y - 62, 68, 16, 4);
      ctx.fill();
      ctx.fillStyle = '#4cc9e0';
      ctx.font = 'bold 8px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('WORKING', x, y - 51);
      ctx.textAlign = 'left';
    } else if (agent.status === 'error') {
      ctx.fillStyle = '#421822';
      ctx.beginPath();
      ctx.arc(x, y - 54, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f07a8e';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#fbecef';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('!', x, y - 50);
      ctx.textAlign = 'left';
    } else if (agent.status === 'done') {
      ctx.fillStyle = '#12362a';
      roundedRect(ctx, x - 14, y - 62, 28, 16, 5);
      ctx.fill();
      ctx.fillStyle = '#3fcf9e';
      ctx.font = 'bold 8px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('OK', x, y - 51);
      ctx.textAlign = 'left';
    }
  });
}

export default function DigitalOffice() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const floorContainerRef = useRef<HTMLDivElement>(null);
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
    'LeadGen & Verify': [],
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
    'LeadGen & Verify': '',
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
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('walk');
  const [resetViewToken, setResetViewToken] = useState(0);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [commandNotice, setCommandNotice] = useState('');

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
      'LeadGen & Verify': [],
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
      'LeadGen & Verify': '',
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
    const container = floorContainerRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !container || !context) return undefined;

    const positions = new Map<AgentName, { x: number; y: number }>(
      AGENT_NAMES.map((name, index) => [name, { x: LOUNGE_XS[index], y: LOUNGE_Y }]),
    );
    let frame = 0;
    let lastFrame = 0;
    const FALLBACK_WIDTH = 960;
    const FALLBACK_HEIGHT = 520;
    let width = container.clientWidth > 0 ? Math.max(320, container.clientWidth) : FALLBACK_WIDTH;

    const resizeCanvas = () => {
      // Hidden (Keep-Alive) containers report 0 width; use fallback until visible.
      width = container.clientWidth > 0 ? Math.max(320, container.clientWidth) : FALLBACK_WIDTH;
      if (!width) width = Math.round(FALLBACK_HEIGHT * (SCENE_WIDTH / SCENE_HEIGHT));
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
      frame = window.requestAnimationFrame(animate);
      const delta = Math.min(40, time - (lastFrame || time));
      lastFrame = time;
      try {
      agentRef.current.forEach((agent, index) => {
        const position = positions.get(agent.agent_name);
        if (!position) return;
        const target = agent.status === 'idle'
          ? { x: LOUNGE_XS[index], y: LOUNGE_Y }
          : { x: DESK_XS[index], y: DESK_YS[index] + 128 };
        const step = Math.min(1, delta * 0.0022);
        position.x += (target.x - position.x) * step;
        position.y += (target.y - position.y) * step;
      });
      drawScene(context, agentRef.current, positions, time);
      } catch (error) {
        console.error('2D office draw failed', error);
      }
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
          <p>Executive villa headquarters — CEO Suite (Mahmoud &amp; Amira) and 9 autonomous specialists in dedicated rooms.</p>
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

      <div className="office-room-frame" style={{ minHeight: 520 }}>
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
                  <button type="button" aria-pressed={cameraPreset === 'walk'} onClick={() => handleCameraPreset('walk')}>Walk Inside (FPS)</button>
                  <button type="button" aria-pressed={cameraPreset === 'overview'} onClick={() => handleCameraPreset('overview')}>Overview</button>
                </div>
                <button
                  type="button"
                  className="office-floor-reset"
                  onClick={() => setResetViewToken((token) => token + 1)}
                >
                  <RotateCcw size={11} /> Reset View
                </button>
              </>
            )}
            <span><Radio size={12} /> FEED {apiConnected ? 'SYNC' : 'OFFLINE'}</span>
          </div>
        </div>
        <div className="office-canvas-scroll" ref={floorContainerRef} style={{ minHeight: 420 }}>
          {floorMode === '2d' ? (
            <canvas
              ref={canvasRef}
              className="office-canvas"
              aria-label="Animated pixel-art office showing nine agents at their desks or in the lounge"
            />
          ) : (
            <Suspense fallback={<div className="office-3d-loading" role="status">LOADING 3D FLOOR…</div>}>
              <DigitalOffice3D
                agents={agents}
                selectedAgent={selectedAgent}
                cameraPreset={cameraPreset}
                activity={activityLog}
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

      <div className={`office-sync-note${syncMessage ? ' office-sync-note--warning' : ''}`}>
        {apiConnected ? <Wifi size={13} /> : <WifiOff size={13} />}
        <span>{syncMessage || (apiConnected ? 'Agent updates are syncing through the protected status endpoint.' : 'Status endpoint unavailable. Please retry in a moment.')}</span>
      </div>
    </section>
  );
}

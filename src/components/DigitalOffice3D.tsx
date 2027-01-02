import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

type AgentStatus = 'idle' | 'working' | 'done' | 'error';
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
type CameraPreset = 'overview' | 'walk';

interface AgentState {
  agent_name: AgentName;
  status: AgentStatus;
  current_task: string;
}

interface ActivityItem {
  id: number;
  agent_name: AgentName;
  status: AgentStatus;
  detail: string;
  timestamp: string;
  kind: 'order' | 'status';
}

interface DigitalOffice3DProps {
  agents: AgentState[];
  selectedAgent: AgentName;
  cameraPreset: CameraPreset;
  activity?: ActivityItem[];
  resetViewToken: number;
  onSelectAgent: (agentName: AgentName) => void;
  onFallback: () => void;
}

interface SuitRig {
  group: THREE.Group;
  head: THREE.Group;
  torso: THREE.Group;
  leftForearm: THREE.Mesh;
  rightForearm: THREE.Mesh;
  leftHand: THREE.Mesh;
  rightHand: THREE.Mesh;
}

interface AgentRig {
  standing: SuitRig;
  seated: SuitRig;
  shadow: THREE.Mesh;
}

interface MonitorScreenState {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  material: THREE.MeshStandardMaterial;
  lastKey: string;
}

interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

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

const AGENT_ROLES: Record<AgentName, string> = {
  'App Builder': 'FULL-STACK ENGINEER',
  'Security & Deploy': 'SECOPS & INFRA',
  'UI & 3D Designer': 'DESIGN & SPATIAL',
  'AI Architect & Scout': 'AI SYSTEMS',
  'LeadGen & Verify': 'LEAD INTELLIGENCE',
  Locator: 'SHOW DISCOVERY',
  Pricing: 'RATE STRATEGIST',
  'Sales Agent': 'OUTREACH & PIPELINE',
  'Client Closer & Follow-Up': 'ACCOUNT CLOSER',
};

const AGENT_COLORS = [
  '#d4a853',
  '#22b8a6',
  '#a595f5',
  '#5fb3f0',
  '#3fcf9e',
  '#e8b04b',
  '#f07a8e',
  '#4cc9e0',
  '#8f7ee6',
];
const AGENT_SKIN_COLORS = [
  '#f0bd91',
  '#d99b76',
  '#e5b496',
  '#e8b494',
  '#c98567',
  '#e4ad85',
  '#d99c7d',
  '#e2ae90',
  '#dba685',
];
const AGENT_HAIR_COLORS = [
  '#1c2028',
  '#2a2226',
  '#22222e',
  '#352329',
  '#382d25',
  '#2e242f',
  '#242028',
  '#2b272d',
  '#231c24',
];

// Mapped strictly by AGENT_NAMES index across distinct partitioned Villa rooms
const DESK_COORDS: Array<{ x: number; z: number; facing: number }> = [
  { x: -5.1, z: -8.2, facing: 0 }, // 0: App Builder -> Engineering & UI Room
  { x: -15.4, z: 7.4, facing: Math.PI }, // 1: Security & Deploy -> Ops & Security Room
  { x: -1.0, z: -8.2, facing: 0 }, // 2: UI & 3D Designer -> Engineering & UI Room
  { x: 3.1, z: -8.2, facing: 0 }, // 3: AI Architect & Scout -> Engineering & UI Room
  { x: 8.1, z: -8.2, facing: 0 }, // 4: LeadGen & Verify -> Growth & Sales Room
  { x: -10.2, z: 7.4, facing: Math.PI }, // 5: Locator -> Ops & Security Room
  { x: 11.2, z: 7.4, facing: Math.PI }, // 6: Pricing -> Finance & Pricing Room
  { x: 12.5, z: -8.2, facing: 0 }, // 7: Sales Agent -> Growth & Sales Room
  { x: 16.9, z: -8.2, facing: 0 }, // 8: Client Closer & Follow-Up -> Growth & Sales Room
];

// Central Villa Atrium Lounge positions (clear of sofa and doorways)
const LOUNGE_POSITIONS: Array<{ x: number; z: number }> = [
  { x: -4.6, z: 4.8 },
  { x: -2.4, z: 5.2 },
  { x: -0.2, z: 4.7 },
  { x: 2.0, z: 5.2 },
  { x: 4.2, z: 4.8 },
  { x: -4.2, z: 6.4 },
  { x: -1.8, z: 6.5 },
  { x: 1.6, z: 6.5 },
  { x: 4.0, z: 6.4 },
];

const ROOM_HALF_W = 19.5;
const ROOM_HALF_D = 12.5;
const WALL_HEIGHT = 4.45;
const WALK_EYE_HEIGHT = 1.65;
const WALK_START = { x: 0, y: WALK_EYE_HEIGHT, z: 0.3, yaw: 0, pitch: -0.02 };
const OVERVIEW_START = { azimuth: 0, polar: 0.88, distance: 39, target: new THREE.Vector3(0, 0.7, -0.3) };

interface RoomViewPreset {
  id: string;
  label: string;
  pos: [number, number, number];
  target: [number, number, number];
}

const ROOM_VIEW_PRESETS: RoomViewPreset[] = [
  { id: 'overview', label: 'Overview', pos: [0, 26, 29], target: [0, 0.7, -0.3] },
  { id: 'top', label: 'Top Plan', pos: [0, 40, 0.1], target: [0, 0, 0] },
  { id: 'eng', label: 'Engineering', pos: [-1, 9, 4], target: [-1, 1, -8] },
  { id: 'growth', label: 'LeadGen & Sales', pos: [12.5, 9, 4], target: [12.5, 1, -8] },
  { id: 'ops', label: 'Ops & Locator', pos: [-12.5, 9, -2], target: [-12.5, 1, 7.5] },
  { id: 'pricing', label: 'Pricing', pos: [13, 9, -2], target: [13, 1, 7.5] },
];

function makeMaterial(color: THREE.ColorRepresentation, options: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.72, ...options });
}

function disposeScene(scene: THREE.Scene) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  scene.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    const list = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    list.forEach((mat) => {
      materials.add(mat);
      Object.values(mat).forEach((value) => {
        if (value && typeof value === 'object' && 'isTexture' in value) {
          textures.add(value as THREE.Texture);
        }
      });
    });
  });

  textures.forEach((t) => t.dispose());
  materials.forEach((m) => m.dispose());
  geometries.forEach((g) => g.dispose());
}

function addBox(
  parent: THREE.Object3D,
  position: [number, number, number],
  size: [number, number, number],
  material: THREE.Material,
  castShadow = true,
  receiveShadow = true,
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

function makeFloorTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0a1322';
    ctx.fillRect(0, 0, 512, 512);
    const plankH = 64;
    const plankW = 256;
    for (let row = 0; row < 8; row += 1) {
      const offset = (row % 2) * 128;
      for (let col = -1; col < 3; col += 1) {
        const x = col * plankW + offset;
        const y = row * plankH;
        const shade = ((row * 3 + col) % 4) * 3;
        ctx.fillStyle = `rgb(${14 + shade}, ${24 + shade}, ${40 + shade})`;
        ctx.fillRect(x + 2, y + 2, plankW - 4, plankH - 4);
        ctx.fillStyle = 'rgba(212, 168, 83, 0.05)';
        ctx.fillRect(x + 2, y + 2, plankW - 4, 1);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 7);
  return tex;
}

function makeSkylineTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const sky = ctx.createLinearGradient(0, 0, 0, 384);
    sky.addColorStop(0, '#050a14');
    sky.addColorStop(0.55, '#0e1d36');
    sky.addColorStop(1, '#241f1c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 1024, 384);

    ctx.fillStyle = 'rgba(243, 231, 198, 0.45)';
    for (let i = 0; i < 48; i += 1) {
      ctx.fillRect((i * 197) % 1024, (i * 73) % 160, 2, 2);
    }

    for (let b = 0; b < 26; b += 1) {
      const bx = b * 40 - 6;
      const bh = 95 + ((b * 53) % 165);
      const bw = 34 + ((b * 17) % 18);
      const by = 384 - bh;
      ctx.fillStyle = b % 2 === 0 ? '#080f1d' : '#0c172a';
      ctx.fillRect(bx, by, bw, bh);
      for (let wy = by + 12; wy < 370; wy += 14) {
        for (let wx = bx + 5; wx < bx + bw - 6; wx += 9) {
          if (((wx * 7 + wy * 13) % 11) > 4) {
            ctx.fillStyle = (wx + wy) % 5 === 0 ? 'rgba(233, 212, 154, 0.72)' : 'rgba(95, 179, 240, 0.35)';
            ctx.fillRect(wx, wy, 4, 6);
          }
        }
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStudioBannerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 300;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(canvas);

  const bg = ctx.createLinearGradient(0, 0, 1024, 300);
  bg.addColorStop(0, '#050a14');
  bg.addColorStop(0.5, '#101c31');
  bg.addColorStop(1, '#070d18');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 300);

  ctx.strokeStyle = 'rgba(212, 168, 83, 0.62)';
  ctx.lineWidth = 5;
  ctx.strokeRect(16, 16, 992, 268);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#e0c074';
  ctx.font = '700 22px "JetBrains Mono", Consolas, monospace';
  ctx.fillText('QGSTORE · EXECUTIVE VILLA HEADQUARTERS', 512, 86);

  ctx.fillStyle = '#fbf7ec';
  ctx.font = '700 66px Georgia, serif';
  ctx.fillText('QGStudio', 512, 178);

  ctx.fillStyle = '#a9b4c6';
  ctx.font = '600 20px "JetBrains Mono", Consolas, monospace';
  ctx.fillText('CEO SUITE · 4 SPECIALIST ROOMS · 9 AGENTS', 512, 238);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeExecutiveNameplateTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#080f1c';
    ctx.fillRect(0, 0, 1024, 160);
    ctx.strokeStyle = '#d4a853';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 1008, 144);

    // Center gold divider
    ctx.fillStyle = 'rgba(212, 168, 83, 0.65)';
    ctx.fillRect(510, 28, 4, 104);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f3e7c6';
    ctx.font = '700 34px Georgia, serif';
    ctx.fillText('MAHMOUD', 260, 72);
    ctx.fillStyle = '#a9b4c6';
    ctx.font = '600 18px "JetBrains Mono", Consolas, monospace';
    ctx.fillText('CEO & FOUNDER', 260, 112);

    ctx.fillStyle = '#f0c4ae';
    ctx.font = '700 34px Georgia, serif';
    ctx.fillText('AMIRA', 764, 72);
    ctx.fillStyle = '#a9b4c6';
    ctx.font = '600 18px "JetBrains Mono", Consolas, monospace';
    ctx.fillText('CO-FOUNDER & PARTNER', 764, 112);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRateBoardTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0a1322';
    ctx.fillRect(0, 0, 640, 360);
    ctx.strokeStyle = '#f07a8e';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, 628, 348);

    ctx.fillStyle = '#f07a8e';
    ctx.font = '700 20px "JetBrains Mono", Consolas, monospace';
    ctx.fillText('FINANCE & PRICING BOARD', 26, 46);
    ctx.fillStyle = 'rgba(240, 122, 142, 0.35)';
    ctx.fillRect(26, 60, 588, 2);

    const rows = [
      ['CHANNEL', 'CONV RATE', 'DIRECT / TBO', 'SPREAD'],
      ['TIER-1 SHOWS', 'LIVE SYNC', 'COMPARISON', 'TRACKED'],
      ['DEADLINES', 'TBO / TRV', 'CUTOFF ALERTS', 'ACTIVE'],
      ['CONTRACTS', 'SIGNNOW', 'APPROVAL QUEUE', 'READY'],
    ];
    rows.forEach((cols, r) => {
      const y = 112 + r * 54;
      ctx.fillStyle = r === 0 ? '#7e8aa0' : '#eef2f8';
      ctx.font = `${r === 0 ? '700 14px' : '600 17px'} "JetBrains Mono", Consolas, monospace`;
      ctx.fillText(cols[0], 28, y);
      ctx.fillText(cols[1], 195, y);
      ctx.fillText(cols[2], 345, y);
      ctx.fillStyle = r === 0 ? '#7e8aa0' : '#3fcf9e';
      ctx.fillText(cols[3], 520, y);
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRoomSign(title: string, subtitle: string, accent: string, width = 3.2) {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  if (ctx) {
    ctx.fillStyle = 'rgba(5, 10, 20, 0.94)';
    ctx.fillRect(6, 6, 628, 116);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, 628, 116);
    ctx.fillStyle = accent;
    ctx.fillRect(24, 24, 10, 80);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#eef2f8';
    ctx.font = '700 28px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(title.toUpperCase(), 54, 48);

    ctx.fillStyle = '#a9b4c6';
    ctx.font = '600 18px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(subtitle, 54, 86);
    texture.needsUpdate = true;
  }
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }),
  );
  sprite.scale.set(width, width * 0.2, 1);
  return sprite;
}

function makeStatusLabel(agent: AgentState) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 84;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, 512, 84);
  const bg = agent.status === 'error'
    ? 'rgba(56, 18, 28, 0.94)'
    : agent.status === 'done'
      ? 'rgba(14, 42, 34, 0.92)'
      : 'rgba(10, 19, 34, 0.92)';
  const border = agent.status === 'error'
    ? '#f07a8e'
    : agent.status === 'done'
      ? '#3fcf9e'
      : '#d4a853';

  ctx.fillStyle = bg;
  ctx.fillRect(10, 10, 492, 64);
  ctx.strokeStyle = border;
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, 492, 64);

  const label = agent.status === 'done'
    ? 'DONE'
    : agent.status === 'error'
      ? 'ALERT: ERROR'
      : (agent.current_task.trim() || 'Working...').slice(0, 32);

  ctx.fillStyle = '#eef2f8';
  ctx.font = '700 24px "JetBrains Mono", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 42);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }),
  );
  sprite.scale.set(2.15, 0.36, 1);
  return sprite;
}

function makePlaque(name: string, accent: string, scaleW = 2.1) {
  const canvas = document.createElement('canvas');
  canvas.width = 560;
  canvas.height = 76;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  if (ctx) {
    ctx.fillStyle = 'rgba(10, 19, 34, 0.93)';
    ctx.fillRect(4, 4, 552, 68);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, 552, 68);
    ctx.fillStyle = '#eef2f8';
    ctx.font = '700 24px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name.toUpperCase(), 280, 38);
    texture.needsUpdate = true;
  }
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }),
  );
  sprite.scale.set(scaleW, scaleW * 0.145, 1);
  return sprite;
}

function makeFaceTexture(skinColor: string, feminine = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    ctx.fillStyle = skinColor;
    ctx.beginPath();
    ctx.arc(128, 130, 88, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#181c24';
    ctx.beginPath();
    ctx.arc(96, 118, 9, 0, Math.PI * 2);
    ctx.arc(160, 118, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(92, 113, 3, 3);
    ctx.fillRect(156, 113, 3, 3);

    ctx.strokeStyle = '#22222a';
    ctx.lineWidth = feminine ? 4.5 : 6;
    ctx.beginPath();
    ctx.moveTo(80, feminine ? 96 : 98);
    ctx.lineTo(112, feminine ? 92 : 96);
    ctx.moveTo(144, feminine ? 92 : 96);
    ctx.lineTo(176, feminine ? 96 : 98);
    ctx.stroke();

    ctx.strokeStyle = feminine ? '#a65a52' : '#8b5748';
    ctx.lineWidth = feminine ? 5 : 4;
    ctx.beginPath();
    ctx.arc(128, 152, 18, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeContactShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 58);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(canvas);
}

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
      if (lines.length >= maxLines) break;
    } else {
      line = test;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  return lines.slice(0, maxLines);
}

function renderMonitorCanvas(
  screen: MonitorScreenState,
  agent: AgentState,
  accent: string,
  latestLog: string,
  tick: number,
) {
  const { ctx, canvas, texture } = screen;
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = '#050a14';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#101c31';
  ctx.fillRect(0, 0, w, 54);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 52, w, 2);

  ctx.fillStyle = '#eef2f8';
  ctx.font = '700 22px "JetBrains Mono", Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(agent.agent_name.toUpperCase(), 16, 26);

  ctx.fillStyle = '#a9b4c6';
  ctx.font = '600 13px "JetBrains Mono", Consolas, monospace';
  ctx.fillText(AGENT_ROLES[agent.agent_name], 16, 44);

  const statusColor = agent.status === 'error'
    ? '#f07a8e'
    : agent.status === 'done'
      ? '#3fcf9e'
      : agent.status === 'working'
        ? '#e8b04b'
        : '#7e8aa0';
  ctx.fillStyle = statusColor;
  ctx.fillRect(w - 118, 12, 104, 28);
  ctx.fillStyle = '#050a14';
  ctx.font = '700 15px "JetBrains Mono", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(agent.status.toUpperCase(), w - 66, 31);

  ctx.textAlign = 'left';
  ctx.fillStyle = accent;
  ctx.font = '700 13px "JetBrains Mono", Consolas, monospace';
  ctx.fillText('ACTIVE TASK', 16, 78);

  ctx.fillStyle = '#eef2f8';
  ctx.font = '600 16px "JetBrains Mono", Consolas, monospace';
  const taskText = agent.current_task.trim() || (agent.status === 'idle' ? 'Standby in villa atrium lounge' : 'Processing queued orders...');
  wrapTextLines(ctx, taskText, w - 32, 3).forEach((line, idx) => {
    ctx.fillText(line, 16, 100 + idx * 21);
  });

  ctx.fillStyle = '#7e8aa0';
  ctx.font = '700 12px "JetBrains Mono", Consolas, monospace';
  ctx.fillText('LATEST LOG', 16, 174);
  ctx.fillStyle = '#a9b4c6';
  ctx.font = '500 13px "JetBrains Mono", Consolas, monospace';
  wrapTextLines(ctx, latestLog || 'Telemetry stream connected', w - 32, 2).forEach((line, idx) => {
    ctx.fillText(line, 16, 193 + idx * 18);
  });

  ctx.fillStyle = '#101c31';
  ctx.fillRect(16, 234, w - 32, 38);
  if (agent.status === 'working') {
    const progress = ((tick * 11) % 100) / 100;
    ctx.fillStyle = 'rgba(212, 168, 83, 0.28)';
    ctx.fillRect(22, 242, (w - 44) * progress, 8);
    ctx.fillStyle = '#4cc9e0';
    ctx.font = '600 12px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`> executing pipeline${'.'.repeat((tick % 4) + 1)}`, 24, 265);
  } else if (agent.status === 'error') {
    ctx.fillStyle = '#f5a6b3';
    ctx.font = '700 12px "JetBrains Mono", Consolas, monospace';
    ctx.fillText('> ATTENTION REQUIRED · CHECK AGENT CHAT', 24, 258);
  } else {
    ctx.fillStyle = '#7e8aa0';
    ctx.font = '600 12px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(agent.status === 'done' ? '> TASK COMPLETED' : '> READY FOR ASSIGNMENT', 24, 258);
  }

  texture.needsUpdate = true;
}

const LIMB_UP = new THREE.Vector3(0, 1, 0);
const LIMB_START = new THREE.Vector3();
const LIMB_END = new THREE.Vector3();
const LIMB_DIR = new THREE.Vector3();

function addLimb(group: THREE.Group, radius: number, material: THREE.Material) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.92, 1, 10), material);
  mesh.castShadow = true;
  group.add(mesh);
  return mesh;
}

function placeLimb(mesh: THREE.Mesh, start: [number, number, number], end: [number, number, number]) {
  LIMB_START.set(...start);
  LIMB_END.set(...end);
  LIMB_DIR.subVectors(LIMB_END, LIMB_START);
  const len = Math.max(0.01, LIMB_DIR.length());
  mesh.position.copy(LIMB_START).add(LIMB_END).multiplyScalar(0.5);
  mesh.scale.set(1, len, 1);
  mesh.quaternion.setFromUnitVectors(LIMB_UP, LIMB_DIR.normalize());
}

function createSuitedHuman(
  seated: boolean,
  suitMat: THREE.Material,
  shirtMat: THREE.Material,
  tieMat: THREE.Material,
  skinMat: THREE.Material,
  hairMat: THREE.Material,
  shoeMat: THREE.Material,
  faceTexture: THREE.Texture,
  options: { lapelAccentMat?: THREE.Material; longHair?: boolean } = {},
): SuitRig {
  const group = new THREE.Group();
  const torso = new THREE.Group();
  torso.position.set(0, seated ? 1.15 : 1.12, 0);
  group.add(torso);

  const jacket = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.24), suitMat);
  jacket.castShadow = true;
  jacket.receiveShadow = true;
  torso.add(jacket);

  const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.03), shirtMat);
  shirt.position.set(0, 0.1, -0.115);
  torso.add(shirt);

  const tie = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.28, 0.035), tieMat);
  tie.position.set(0, 0.06, -0.125);
  torso.add(tie);

  if (options.lapelAccentMat) {
    const leftLapel = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.26, 0.038), options.lapelAccentMat);
    leftLapel.position.set(-0.095, 0.11, -0.12);
    leftLapel.rotation.z = -0.22;
    torso.add(leftLapel);

    const rightLapel = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.26, 0.038), options.lapelAccentMat);
    rightLapel.position.set(0.095, 0.11, -0.12);
    rightLapel.rotation.z = 0.22;
    torso.add(rightLapel);
  }

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.12, 12), skinMat);
  neck.position.set(0, 0.34, 0);
  torso.add(neck);

  const head = new THREE.Group();
  head.position.set(0, seated ? 1.63 : 1.6, 0);
  group.add(head);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 16), skinMat);
  cranium.scale.set(0.9, 1.06, 0.94);
  cranium.castShadow = true;
  head.add(cranium);

  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 0.26),
    new THREE.MeshBasicMaterial({ map: faceTexture, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  );
  face.position.set(0, -0.01, -0.155);
  face.rotation.y = Math.PI;
  head.add(face);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.168, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
    hairMat,
  );
  hair.position.set(0, 0.03, 0.015);
  hair.rotation.x = 0.2;
  hair.castShadow = true;
  head.add(hair);

  if (options.longHair) {
    const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.12), hairMat);
    backHair.position.set(0, -0.09, 0.095);
    backHair.castShadow = true;
    head.add(backHair);

    [-0.14, 0.14].forEach((hx) => {
      const sideHair = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.13), hairMat);
      sideHair.position.set(hx, -0.06, 0.02);
      head.add(sideHair);
    });
  }

  const leftUpper = addLimb(group, 0.058, suitMat);
  const rightUpper = addLimb(group, 0.058, suitMat);
  const leftForearm = addLimb(group, 0.048, suitMat);
  const rightForearm = addLimb(group, 0.048, suitMat);
  const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), skinMat);
  const rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), skinMat);
  group.add(leftHand, rightHand);

  if (seated) {
    placeLimb(leftUpper, [-0.24, 1.34, 0], [-0.28, 1.04, -0.16]);
    placeLimb(rightUpper, [0.24, 1.34, 0], [0.28, 1.04, -0.16]);
    placeLimb(leftForearm, [-0.28, 1.04, -0.16], [-0.18, 0.96, -0.5]);
    placeLimb(rightForearm, [0.28, 1.04, -0.16], [0.18, 0.96, -0.5]);
    leftHand.position.set(-0.18, 0.96, -0.5);
    rightHand.position.set(0.18, 0.96, -0.5);

    [-1, 1].forEach((side) => {
      const thigh = addLimb(group, 0.078, suitMat);
      placeLimb(thigh, [side * 0.11, 0.85, 0], [side * 0.12, 0.78, -0.44]);
      const shin = addLimb(group, 0.062, suitMat);
      placeLimb(shin, [side * 0.12, 0.78, -0.44], [side * 0.12, 0.08, -0.44]);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.2), shoeMat);
      shoe.position.set(side * 0.12, 0.04, -0.49);
      group.add(shoe);
    });
  } else {
    placeLimb(leftUpper, [-0.24, 1.32, 0], [-0.28, 1.02, -0.02]);
    placeLimb(rightUpper, [0.24, 1.32, 0], [0.28, 1.02, -0.02]);
    placeLimb(leftForearm, [-0.28, 1.02, -0.02], [-0.27, 0.74, -0.06]);
    placeLimb(rightForearm, [0.28, 1.02, -0.02], [0.27, 0.74, -0.06]);
    leftHand.position.set(-0.27, 0.74, -0.06);
    rightHand.position.set(0.27, 0.74, -0.06);

    [-1, 1].forEach((side) => {
      const leg = addLimb(group, 0.072, suitMat);
      placeLimb(leg, [side * 0.11, 0.84, 0], [side * 0.11, 0.08, 0]);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.2), shoeMat);
      shoe.position.set(side * 0.11, 0.04, -0.05);
      group.add(shoe);
    });
  }

  return { group, head, torso, leftForearm, rightForearm, leftHand, rightHand };
}

export default function DigitalOffice3D({
  agents,
  selectedAgent,
  cameraPreset,
  activity = [],
  resetViewToken,
  onSelectAgent,
  onFallback,
}: DigitalOffice3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const canvasDomRef = useRef<HTMLCanvasElement | null>(null);
  const flyToRef = useRef<((pos: [number, number, number], target: [number, number, number]) => void) | null>(null);
  const focusSelectedRef = useRef<(() => void) | null>(null);
  const [activeRoomView, setActiveRoomView] = useState<string>('overview');
  const agentsRef = useRef(agents);
  const activityRef = useRef(activity);
  const selectedAgentRef = useRef(selectedAgent);
  const cameraPresetRef = useRef(cameraPreset);
  const resetViewTokenRef = useRef(resetViewToken);
  const onSelectAgentRef = useRef(onSelectAgent);
  const fallbackRef = useRef(onFallback);
  const [pointerLocked, setPointerLocked] = useState(false);

  useEffect(() => { agentsRef.current = agents; }, [agents]);
  useEffect(() => { activityRef.current = activity; }, [activity]);
  useEffect(() => { selectedAgentRef.current = selectedAgent; }, [selectedAgent]);
  useEffect(() => { cameraPresetRef.current = cameraPreset; }, [cameraPreset]);
  useEffect(() => { resetViewTokenRef.current = resetViewToken; }, [resetViewToken]);
  useEffect(() => { onSelectAgentRef.current = onSelectAgent; }, [onSelectAgent]);
  useEffect(() => { fallbackRef.current = onFallback; }, [onFallback]);

  useEffect(() => {
    const onLockChange = () => {
      setPointerLocked(Boolean(document.pointerLockElement && document.pointerLockElement === canvasDomRef.current));
    };
    document.addEventListener('pointerlockchange', onLockChange);
    return () => document.removeEventListener('pointerlockchange', onLockChange);
  }, []);

  useEffect(() => {
    if (cameraPreset !== 'walk' && document.pointerLockElement === canvasDomRef.current) {
      document.exitPointerLock?.();
    }
  }, [cameraPreset]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;

    let renderer: THREE.WebGLRenderer | undefined;
    let webglContext: WebGL2RenderingContext | null = null;
    let frame = 0;
    let failed = false;

    const agentGroups = new Map<AgentName, THREE.Group>();
    const characterRigs = new Map<AgentName, AgentRig>();
    const deskGroups = new Map<AgentName, THREE.Group>();
    const monitorScreens = new Map<AgentName, MonitorScreenState>();
    const statusLights = new Map<AgentName, THREE.PointLight>();
    const deskLampLights = new Map<AgentName, THREE.PointLight>();
    const statusSprites = new Map<AgentName, THREE.Sprite | null>();
    const selectionRings = new Map<AgentName, THREE.Mesh>();
    const colliders: ColliderBox[] = [];

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#050a14');
    scene.fog = new THREE.Fog('#050a14', 42, 86);

    const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 95);

    let orbitAzimuth = OVERVIEW_START.azimuth;
    let orbitPolar = OVERVIEW_START.polar;
    let orbitDistance = OVERVIEW_START.distance;
    const orbitTarget = OVERVIEW_START.target.clone();

    const walkPos = new THREE.Vector3(WALK_START.x, WALK_START.y, WALK_START.z);
    let walkYaw = WALK_START.yaw;
    let walkPitch = WALK_START.pitch;
    let lastPreset: CameraPreset = cameraPresetRef.current;
    let lastResetToken = resetViewTokenRef.current;

    const heldKeys = new Set<string>();
    let pointerDown = false;
    let hasDragged = false;
    let pointerStart = { x: 0, y: 0 };
    let previousPointer = { x: 0, y: 0 };

    const reportFallback = () => {
      if (failed) return;
      failed = true;
      if (frame) window.cancelAnimationFrame(frame);
      fallbackRef.current();
    };

    try {
      const renderCanvas = document.createElement('canvas');
      try {
        webglContext = renderCanvas.getContext('webgl2', {
          antialias: true,
          alpha: false,
          powerPreference: 'high-performance',
        });
      } catch {
        webglContext = null;
      }
      if (!webglContext) {
        reportFallback();
        return undefined;
      }

      renderer = new THREE.WebGLRenderer({
        canvas: renderCanvas,
        context: webglContext,
        antialias: true,
        alpha: false,
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.domElement.className = 'office-3d-canvas';
      renderer.domElement.setAttribute('aria-label', 'Interactive 3D executive villa office with CEO Suite and partitioned rooms');
      renderer.domElement.setAttribute('role', 'img');
      renderer.domElement.tabIndex = 0;
      canvasDomRef.current = renderer.domElement;

      // Global & Room Lighting
      scene.add(new THREE.HemisphereLight('#ece1cc', '#0a1322', 1.55));
      const keyLight = new THREE.DirectionalLight('#fff0d2', 1.9);
      keyLight.position.set(-7, 15, 9);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -22;
      keyLight.shadow.camera.right = 22;
      keyLight.shadow.camera.top = 15;
      keyLight.shadow.camera.bottom = -15;
      scene.add(keyLight);

      [
        [-13.5, 4.0, -7.2], // CEO Suite warm glow
        [-1.0, 4.0, -7.2], // Engineering & UI Room
        [12.5, 4.0, -7.2], // Growth & Sales Room
        [-13.0, 4.0, 7.2], // Ops & Security Room
        [13.0, 4.0, 7.2], // Finance & Pricing Room
        [0, 4.0, 0], // Promenade
        [0, 4.0, 8.2], // Atrium Lounge
      ].forEach(([lx, ly, lz], idx) => {
        const pl = new THREE.PointLight(idx === 0 ? '#ffd98a' : '#f5dfa8', idx === 0 ? 1.8 : 1.15, 16, 1.5);
        pl.position.set(lx, ly, lz);
        scene.add(pl);
      });

      // Floor & Ceiling
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(ROOM_HALF_W * 2, ROOM_HALF_D * 2),
        new THREE.MeshPhysicalMaterial({
          map: makeFloorTexture(),
          roughness: 0.34,
          metalness: 0.14,
          clearcoat: 0.45,
          clearcoatRoughness: 0.28,
        }),
      );
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      scene.add(floor);

      // Subtle Promenade runner strip leading past every doorway
      const runnerMat = makeMaterial('#131722', { roughness: 0.8 });
      const runner = new THREE.Mesh(new THREE.PlaneGeometry(36.5, 3.2), runnerMat);
      runner.rotation.x = -Math.PI / 2;
      runner.position.set(0, 0.008, 0);
      runner.receiveShadow = true;
      scene.add(runner);

      const ceiling = new THREE.Mesh(
        new THREE.PlaneGeometry(ROOM_HALF_W * 2, ROOM_HALF_D * 2),
        makeMaterial('#0a1322', { roughness: 0.9 }),
      );
      ceiling.rotation.x = Math.PI / 2;
      ceiling.position.y = WALL_HEIGHT;
      scene.add(ceiling);

      // Architectural Materials
      const wallMat = makeMaterial('#101c31', { roughness: 0.85 });
      const walnutMat = makeMaterial('#3a281c', { roughness: 0.7 });
      const goldMat = makeMaterial('#d4a853', { metalness: 0.78, roughness: 0.26 });
      const roseGoldMat = makeMaterial('#d99b82', { metalness: 0.72, roughness: 0.28 });
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: '#7cc6de',
        transparent: true,
        opacity: 0.18,
        roughness: 0.08,
        metalness: 0.1,
        depthWrite: false,
      });

      const addPartitionSegment = (minX: number, maxX: number, minZ: number, maxZ: number, isEW: boolean) => {
        const w = Math.max(0.14, maxX - minX);
        const d = Math.max(0.14, maxZ - minZ);
        const cx = (minX + maxX) / 2;
        const cz = (minZ + maxZ) / 2;
        // Wainscot base
        addBox(scene, [cx, 0.46, cz], [w, 0.92, d], walnutMat, true, true);
        // Gold horizontal rail
        addBox(scene, [cx, 0.94, cz], [w + 0.02, 0.05, d + 0.02], goldMat, false, false);
        // Architectural glass pane
        addBox(scene, [cx, 2.16, cz], [isEW ? w : 0.06, 2.4, isEW ? 0.06 : d], glassMat, false, false);
        // Top transom header
        addBox(scene, [cx, 3.55, cz], [w, 0.38, d], walnutMat, false, false);
        addBox(scene, [cx, 3.35, cz], [w + 0.02, 0.04, d + 0.02], goldMat, false, false);
        // End mullions
        if (isEW) {
          addBox(scene, [minX + 0.06, 2.16, cz], [0.09, 2.44, d + 0.02], goldMat, false, false);
          addBox(scene, [maxX - 0.06, 2.16, cz], [0.09, 2.44, d + 0.02], goldMat, false, false);
        } else {
          addBox(scene, [cx, 2.16, minZ + 0.06], [w + 0.02, 2.44, 0.09], goldMat, false, false);
          addBox(scene, [cx, 2.16, maxZ - 0.06], [w + 0.02, 2.44, 0.09], goldMat, false, false);
        }
        colliders.push({ minX, maxX, minZ, maxZ });
      };

      const addDoorwayPortal = (centerX: number, z: number, width: number, title: string, subtitle: string, accent: string) => {
        // Gold lintel framing the walkable doorway opening (no collider inside!)
        addBox(scene, [centerX, 3.45, z], [width + 0.16, 0.14, 0.24], goldMat, false, false);
        addBox(scene, [centerX - width / 2, 1.72, z], [0.1, 3.44, 0.22], goldMat, false, false);
        addBox(scene, [centerX + width / 2, 1.72, z], [0.1, 3.44, 0.22], goldMat, false, false);
        const sign = makeRoomSign(title, subtitle, accent, 3.0);
        sign.position.set(centerX, 3.92, z);
        scene.add(sign);
      };

      // Exterior Villa Walls & Panoramic Skyline Windows
      const backZ = -ROOM_HALF_D;
      const frontZ = ROOM_HALF_D;
      addBox(scene, [0, WALL_HEIGHT / 2, frontZ], [ROOM_HALF_W * 2, WALL_HEIGHT, 0.3], wallMat, false, true);
      addBox(scene, [ROOM_HALF_W, WALL_HEIGHT / 2, 0], [0.3, WALL_HEIGHT, ROOM_HALF_D * 2], wallMat, false, true);

      // West wall: panoramic corner glass window for CEO Suite + solid south segment
      addBox(scene, [-ROOM_HALF_W, WALL_HEIGHT / 2, 4.0], [0.3, WALL_HEIGHT, 17.0], wallMat, false, true);
      addBox(scene, [-ROOM_HALF_W, 0.38, -8.5], [0.3, 0.76, 8.0], wallMat, false, true);
      addBox(scene, [-ROOM_HALF_W, 4.2, -8.5], [0.3, 0.5, 8.0], wallMat, false, true);
      const westSky = new THREE.Mesh(
        new THREE.PlaneGeometry(8.2, 3.3),
        new THREE.MeshBasicMaterial({ map: makeSkylineTexture() }),
      );
      westSky.rotation.y = Math.PI / 2;
      westSky.position.set(-ROOM_HALF_W - 0.06, 2.38, -8.5);
      scene.add(westSky);

      // North panoramic skyline backdrop
      const northSky = new THREE.Mesh(
        new THREE.PlaneGeometry(36.0, 3.9),
        new THREE.MeshBasicMaterial({ map: makeSkylineTexture() }),
      );
      northSky.position.set(0, 2.15, backZ - 0.06);
      scene.add(northSky);
      addBox(scene, [0, 4.26, backZ], [ROOM_HALF_W * 2, 0.38, 0.3], wallMat, false, true);
      addBox(scene, [-18.5, WALL_HEIGHT / 2, backZ], [2.0, WALL_HEIGHT, 0.3], wallMat, false, true);
      addBox(scene, [18.5, WALL_HEIGHT / 2, backZ], [2.0, WALL_HEIGHT, 0.3], wallMat, false, true);
      [-13.5, -7.5, -1.0, 5.5, 12.5].forEach((mx) => {
        addBox(scene, [mx, WALL_HEIGHT / 2, backZ + 0.08], [0.14, WALL_HEIGHT, 0.18], goldMat, false, false);
      });

      // Gold baseboards on outer walls
      addBox(scene, [0, 0.07, frontZ - 0.18], [ROOM_HALF_W * 2, 0.14, 0.05], goldMat, false, false);
      addBox(scene, [ROOM_HALF_W - 0.18, 0.07, 0], [0.05, 0.14, ROOM_HALF_D * 2], goldMat, false, false);
      addBox(scene, [-ROOM_HALF_W + 0.18, 0.07, 0], [0.05, 0.14, ROOM_HALF_D * 2], goldMat, false, false);

      // Executive Villa Banner above Engineering & UI Room entrance
      const banner = new THREE.Mesh(
        new THREE.PlaneGeometry(5.2, 1.52),
        new THREE.MeshPhysicalMaterial({ map: makeStudioBannerTexture(), roughness: 0.28, clearcoat: 0.65 }),
      );
      banner.position.set(-1.0, 3.35, backZ + 0.22);
      scene.add(banner);

      // ============================================================
      // PARTITIONED VILLA ROOMS (Glass/Wood Walls + 3.0m Doorways)
      // ============================================================
      // North row South-facing wall (Z = -2.4)
      addPartitionSegment(-19.5, -12.8, -2.52, -2.28, true); // CEO left of door
      addPartitionSegment(-9.8, -7.5, -2.52, -2.28, true); // CEO right of door
      addDoorwayPortal(-11.3, -2.4, 3.0, 'CEO & Co-Founder Suite', 'MAHMOUD & AMIRA', '#d4a853');

      addPartitionSegment(-7.5, -2.5, -2.52, -2.28, true); // Eng left of door
      addPartitionSegment(0.5, 5.5, -2.52, -2.28, true); // Eng right of door
      addDoorwayPortal(-1.0, -2.4, 3.0, 'Engineering & UI Room', 'APP · UI/3D · AI SCOUT', '#a595f5');

      addPartitionSegment(5.5, 11.0, -2.52, -2.28, true); // Growth left of door
      addPartitionSegment(14.0, 19.5, -2.52, -2.28, true); // Growth right of door
      addDoorwayPortal(12.5, -2.4, 3.0, 'Growth & Sales Room', 'LEADGEN · SALES · CLOSER', '#3fcf9e');

      // North row dividers (X = -7.5 and X = +5.5)
      addPartitionSegment(-7.62, -7.38, -12.5, -2.4, false);
      addPartitionSegment(5.38, 5.62, -12.5, -2.4, false);

      // South row North-facing wall (Z = +2.4)
      addPartitionSegment(-19.5, -14.3, 2.28, 2.52, true); // Ops left of door
      addPartitionSegment(-11.3, -6.5, 2.28, 2.52, true); // Ops right of door
      addDoorwayPortal(-12.8, 2.4, 3.0, 'Ops & Security Room', 'SECOPS · LOCATOR', '#4cc9e0');

      addPartitionSegment(6.5, 11.5, 2.28, 2.52, true); // Finance left of door
      addPartitionSegment(14.5, 19.5, 2.28, 2.52, true); // Finance right of door
      addDoorwayPortal(13.0, 2.4, 3.0, 'Finance & Pricing Room', 'PRICING & WHOLESALE', '#f07a8e');

      // South row dividers leaving central Atrium Lounge open to Promenade
      addPartitionSegment(-6.62, -6.38, 2.4, 12.5, false);
      addPartitionSegment(6.38, 6.62, 2.4, 12.5, false);

      // Atrium Lounge floating header sign
      const atriumSign = makeRoomSign('Executive Atrium', 'LOUNGE & ESPRESSO BAR', '#d4a853', 3.4);
      atriumSign.position.set(0, 3.85, 2.4);
      scene.add(atriumSign);

      // Shared Desk & Character Materials
      const shared = {
        deskTop: makeMaterial('#16243d', { roughness: 0.4, metalness: 0.18 }),
        deskTrim: goldMat,
        leg: makeMaterial('#0e1726', { roughness: 0.48, metalness: 0.35 }),
        monitorBody: makeMaterial('#0a1322', { roughness: 0.36, metalness: 0.24 }),
        keyboard: makeMaterial('#8c7442', { roughness: 0.36, metalness: 0.5 }),
        chair: makeMaterial('#142033', { roughness: 0.62 }),
        suit: makeMaterial('#0f1728', { roughness: 0.55, metalness: 0.08 }),
        shirt: makeMaterial('#eef2f8', { roughness: 0.78 }),
        shoe: makeMaterial('#080e1a', { roughness: 0.45, metalness: 0.15 }),
      };

      const shadowTexture = makeContactShadowTexture();
      const shadowMaterial = new THREE.MeshBasicMaterial({
        map: shadowTexture,
        color: '#050a14',
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
      });

      // ============================================================
      // CEO & CO-FOUNDER PRIVATE EXECUTIVE SUITE (Mahmoud & Amira)
      // ============================================================
      const suiteRug = new THREE.Mesh(
        new THREE.PlaneGeometry(9.6, 7.6),
        makeMaterial('#141926', { roughness: 0.92 }),
      );
      suiteRug.rotation.x = -Math.PI / 2;
      suiteRug.position.set(-13.8, 0.01, -7.2);
      suiteRug.receiveShadow = true;
      scene.add(suiteRug);
      addBox(scene, [-13.8, 0.012, -10.95], [9.6, 0.01, 0.1], goldMat, false, false);
      addBox(scene, [-13.8, 0.012, -3.45], [9.6, 0.01, 0.1], goldMat, false, false);

      // Executive Dual-Seat Desk
      const ceoDesk = new THREE.Group();
      ceoDesk.position.set(-13.5, 0, -8.6);
      scene.add(ceoDesk);
      addBox(ceoDesk, [0, 0.78, 0], [4.6, 0.1, 1.38], walnutMat);
      addBox(ceoDesk, [0, 0.72, 0], [4.66, 0.04, 1.44], goldMat, false, false);
      addBox(ceoDesk, [0, 0.36, 0.6], [4.4, 0.68, 0.08], makeMaterial('#141210', { roughness: 0.5 }));
      [-2.12, 2.12].forEach((lx) => {
        [-0.56, 0.56].forEach((lz) => addBox(ceoDesk, [lx, 0.36, lz], [0.1, 0.72, 0.1], goldMat));
      });
      // Gold-accented front nameplate facing visitors
      const nameplate = new THREE.Mesh(
        new THREE.PlaneGeometry(3.2, 0.5),
        new THREE.MeshBasicMaterial({ map: makeExecutiveNameplateTexture() }),
      );
      nameplate.position.set(0, 0.44, 0.65);
      ceoDesk.add(nameplate);

      // Dual sleek laptops/monitors on CEO desk (angled outward slightly)
      [-1.2, 1.2].forEach((mx) => {
        addBox(ceoDesk, [mx, 0.86, 0.06], [0.58, 0.03, 0.36], shared.monitorBody);
        addBox(ceoDesk, [mx, 1.02, 0.24], [0.58, 0.34, 0.03], shared.monitorBody);
        addBox(ceoDesk, [mx, 1.02, 0.258], [0.52, 0.28, 0.008], makeMaterial('#0a1322', { emissive: mx < 0 ? '#d4a853' : '#e6b39a', emissiveIntensity: 0.25 }), false, false);
      });
      // Gold executive desk lamp
      addBox(ceoDesk, [0, 0.86, 0.15], [0.22, 0.04, 0.22], goldMat, false, false);
      addBox(ceoDesk, [0, 1.08, 0.15], [0.04, 0.42, 0.04], goldMat, false, false);
      const ceoLampShade = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.22, 0.16, 12),
        makeMaterial('#d4a853', { emissive: '#ffcf70', emissiveIntensity: 0.5 }),
      );
      ceoLampShade.position.set(0, 1.28, 0.15);
      ceoDesk.add(ceoLampShade);
      colliders.push({ minX: -15.9, maxX: -11.1, minZ: -9.8, maxZ: -7.8 });

      // Executive Chairs behind dual desk
      [-1.2, 1.2].forEach((cx) => {
        const ch = new THREE.Group();
        ch.position.set(-13.5 + cx, 0, -9.55);
        ch.rotation.y = Math.PI;
        scene.add(ch);
        addBox(ch, [0, 0.52, 0], [0.72, 0.12, 0.64], makeMaterial('#1a1510', { roughness: 0.48 }));
        addBox(ch, [0, 1.02, 0.3], [0.7, 0.88, 0.12], makeMaterial('#1a1510', { roughness: 0.48 }));
        addBox(ch, [0, 1.48, 0.3], [0.72, 0.05, 0.14], goldMat, false, false);
        addBox(ch, [0, 0.26, 0], [0.08, 0.46, 0.08], goldMat);
        addBox(ch, [0, 0.04, 0], [0.6, 0.05, 0.6], shared.leg);
      });

      // Executive Character 1: Mahmoud (CEO & Founder) — dark obsidian suit with gold tie & lapel
      const mahmoudRig = createSuitedHuman(
        true,
        makeMaterial('#0a1322', { roughness: 0.46, metalness: 0.12 }),
        makeMaterial('#eef2f8', { roughness: 0.72 }),
        goldMat,
        makeMaterial('#d9a47e', { roughness: 0.58 }),
        makeMaterial('#181414', { roughness: 0.72 }),
        shared.shoe,
        makeFaceTexture('#d9a47e', false),
        { lapelAccentMat: goldMat },
      );
      mahmoudRig.group.position.set(-14.7, 0, -9.55);
      mahmoudRig.group.rotation.y = Math.PI; // facing +Z toward doorway visitors
      scene.add(mahmoudRig.group);
      const mahmoudPlaque = makePlaque('MAHMOUD · CEO & FOUNDER', '#d4a853', 2.45);
      mahmoudPlaque.position.set(-14.7, 2.22, -9.55);
      scene.add(mahmoudPlaque);

      // Executive Character 2: Amira (Co-Founder & Partner) — tailored deep-plum blazer with rose-gold/gold accent
      const amiraRig = createSuitedHuman(
        true,
        makeMaterial('#22182b', { roughness: 0.48, metalness: 0.1 }),
        makeMaterial('#fff7ed', { roughness: 0.68 }),
        roseGoldMat,
        makeMaterial('#e6b695', { roughness: 0.56 }),
        makeMaterial('#231817', { roughness: 0.68 }),
        shared.shoe,
        makeFaceTexture('#e6b695', true),
        { lapelAccentMat: roseGoldMat, longHair: true },
      );
      amiraRig.group.position.set(-12.3, 0, -9.55);
      amiraRig.group.rotation.y = Math.PI; // facing +Z toward doorway visitors
      scene.add(amiraRig.group);
      const amiraPlaque = makePlaque('AMIRA · CO-FOUNDER & PARTNER', '#e6b39a', 2.55);
      amiraPlaque.position.set(-12.3, 2.22, -9.55);
      scene.add(amiraPlaque);

      // Plush Lounge Chairs & Marble-Gold Coffee Table inside CEO Suite
      [-16.9, -14.5].forEach((lx) => {
        const chair = new THREE.Group();
        chair.position.set(lx, 0, -4.9);
        chair.rotation.y = lx < -15.7 ? 0.55 : -0.55;
        scene.add(chair);
        addBox(chair, [0, 0.36, 0], [0.95, 0.36, 0.88], makeMaterial('#2a221c', { roughness: 0.72 }));
        addBox(chair, [0, 0.74, -0.34], [0.95, 0.52, 0.2], makeMaterial('#2a221c', { roughness: 0.72 }));
        addBox(chair, [-0.4, 0.58, 0], [0.16, 0.28, 0.84], makeMaterial('#3a2e25', { roughness: 0.7 }));
        addBox(chair, [0.4, 0.58, 0], [0.16, 0.28, 0.84], makeMaterial('#3a2e25', { roughness: 0.7 }));
        addBox(chair, [0, 0.12, 0], [0.88, 0.05, 0.8], goldMat, false, false);
      });
      addBox(scene, [-15.7, 0.32, -4.9], [1.15, 0.08, 0.72], makeMaterial('#1c1e26', { roughness: 0.22, metalness: 0.25 }));
      addBox(scene, [-15.7, 0.16, -4.9], [0.9, 0.28, 0.45], goldMat, false, false);
      colliders.push({ minX: -17.5, maxX: -13.9, minZ: -5.6, maxZ: -4.2 });

      // ============================================================
      // 9 SPECIALIST WORKSTATIONS INSIDE THEIR ASSIGNED ROOMS
      // ============================================================
      AGENT_NAMES.forEach((name, index) => {
        const { x, z, facing } = DESK_COORDS[index];
        const accent = AGENT_COLORS[index];

        colliders.push({ minX: x - 1.38, maxX: x + 1.38, minZ: z - 0.85, maxZ: z + 0.85 });

        const desk = new THREE.Group();
        desk.userData.agentName = name;
        desk.position.set(x, 0, z);
        desk.rotation.y = facing;
        scene.add(desk);
        deskGroups.set(name, desk);

        addBox(desk, [0, 0.76, 0], [2.5, 0.08, 1.15], shared.deskTop);
        addBox(desk, [0, 0.71, 0], [2.54, 0.03, 1.19], shared.deskTrim, false, false);
        [-1.12, 1.12].forEach((lx) => {
          [-0.46, 0.46].forEach((lz) => addBox(desk, [lx, 0.36, lz], [0.08, 0.72, 0.08], shared.leg));
        });

        // Main wide CanvasTexture monitor
        const monitorGroup = new THREE.Group();
        monitorGroup.position.set(0, 1.16, -0.32);
        desk.add(monitorGroup);
        addBox(monitorGroup, [0, 0, 0], [1.46, 0.8, 0.06], shared.monitorBody);
        addBox(monitorGroup, [0, -0.44, -0.02], [0.1, 0.24, 0.08], shared.monitorBody);
        addBox(monitorGroup, [0, -0.55, 0.02], [0.46, 0.04, 0.26], shared.monitorBody);

        const screenCanvas = document.createElement('canvas');
        screenCanvas.width = 512;
        screenCanvas.height = 288;
        const screenCtx = screenCanvas.getContext('2d')!;
        const screenTexture = new THREE.CanvasTexture(screenCanvas);
        screenTexture.colorSpace = THREE.SRGBColorSpace;
        const screenMaterial = new THREE.MeshStandardMaterial({
          map: screenTexture,
          emissiveMap: screenTexture,
          emissive: new THREE.Color('#ffffff'),
          emissiveIntensity: 0.75,
          roughness: 0.35,
        });
        const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 0.72), screenMaterial);
        screenMesh.position.set(0, 0, 0.034);
        monitorGroup.add(screenMesh);

        // Dual angled side screen
        const sideMonitor = new THREE.Group();
        sideMonitor.position.set(0.96, 1.14, -0.16);
        sideMonitor.rotation.y = -0.46;
        desk.add(sideMonitor);
        addBox(sideMonitor, [0, 0, 0], [0.72, 0.54, 0.05], shared.monitorBody);
        const sideScreen = new THREE.Mesh(
          new THREE.PlaneGeometry(0.66, 0.46),
          makeMaterial('#0a1322', { emissive: accent, emissiveIntensity: 0.28 }),
        );
        sideScreen.position.set(0, 0, 0.028);
        sideMonitor.add(sideScreen);

        monitorScreens.set(name, { canvas: screenCanvas, ctx: screenCtx, texture: screenTexture, material: screenMaterial, lastKey: '' });

        // Keyboard + lamp
        addBox(desk, [0, 0.82, 0.24], [0.64, 0.03, 0.22], shared.keyboard, false, false);
        addBox(desk, [-0.98, 0.82, -0.26], [0.22, 0.04, 0.22], shared.leg, false, false);
        addBox(desk, [-0.98, 1.02, -0.26], [0.04, 0.36, 0.04], shared.leg, false, false);
        const lampShade = new THREE.Mesh(
          new THREE.CylinderGeometry(0.07, 0.16, 0.14, 10),
          makeMaterial('#d4a853', { emissive: '#ffcb77', emissiveIntensity: 0.3 }),
        );
        lampShade.position.set(-0.98, 1.2, -0.26);
        desk.add(lampShade);
        const deskLamp = new THREE.PointLight('#ffd28a', 0.25, 3.2, 2);
        deskLamp.position.set(-0.98, 1.15, -0.26);
        desk.add(deskLamp);
        deskLampLights.set(name, deskLamp);

        // Chair positioned on seat side of desk
        const chairOffsetZ = facing === 0 ? 0.8 : -0.8;
        const chair = new THREE.Group();
        chair.position.set(x, 0, z + chairOffsetZ);
        chair.rotation.y = facing;
        scene.add(chair);
        addBox(chair, [0, 0.5, 0], [0.64, 0.1, 0.6], shared.chair);
        addBox(chair, [0, 0.92, 0.28], [0.62, 0.72, 0.1], shared.chair);
        addBox(chair, [0, 0.25, 0], [0.08, 0.44, 0.08], shared.leg);
        addBox(chair, [0, 0.04, 0], [0.56, 0.05, 0.56], shared.leg);

        const plaque = makePlaque(name, accent);
        plaque.position.set(x, 2.08, z + (facing === 0 ? -0.32 : 0.32));
        scene.add(plaque);

        const ring = new THREE.Mesh(
          new THREE.RingGeometry(1.32, 1.44, 48),
          new THREE.MeshBasicMaterial({ color: '#d4a853', side: THREE.DoubleSide, transparent: true, opacity: 0.65 }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(x, 0.016, z + (facing === 0 ? 0.2 : -0.2));
        ring.visible = name === selectedAgentRef.current;
        scene.add(ring);
        selectionRings.set(name, ring);

        const avatar = new THREE.Group();
        avatar.userData.agentName = name;
        const tieMat = makeMaterial(accent, { roughness: 0.42 });
        const skinMat = makeMaterial(AGENT_SKIN_COLORS[index], { roughness: 0.6 });
        const hairMat = makeMaterial(AGENT_HAIR_COLORS[index], { roughness: 0.75 });
        const faceTex = makeFaceTexture(AGENT_SKIN_COLORS[index]);

        const standing = createSuitedHuman(false, shared.suit, shared.shirt, tieMat, skinMat, hairMat, shared.shoe, faceTex);
        const seated = createSuitedHuman(true, shared.suit, shared.shirt, tieMat, skinMat, hairMat, shared.shoe, faceTex);
        seated.group.visible = false;
        avatar.add(standing.group, seated.group);

        const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.9), shadowMaterial);
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.set(x, 0.01, z + chairOffsetZ);
        scene.add(shadow);
        scene.add(avatar);

        const initial = agentsRef.current.find((a) => a.agent_name === name);
        const idleStart = initial?.status === 'idle';
        avatar.position.set(
          idleStart ? LOUNGE_POSITIONS[index].x : x,
          0,
          idleStart ? LOUNGE_POSITIONS[index].z : z + chairOffsetZ,
        );
        avatar.rotation.y = idleStart ? Math.PI : facing;
        agentGroups.set(name, avatar);
        characterRigs.set(name, { standing, seated, shadow });
        statusSprites.set(name, null);

        const statusLight = new THREE.PointLight(accent, 0, 2.8);
        statusLight.position.set(x, 1.9, z + (facing === 0 ? 0.2 : -0.2));
        scene.add(statusLight);
        statusLights.set(name, statusLight);
      });

      // Finance & Pricing Room Side Display Board
      const rateTable = new THREE.Group();
      rateTable.position.set(16.2, 0, 7.4);
      scene.add(rateTable);
      addBox(rateTable, [0, 0.42, 0], [2.2, 0.84, 1.1], walnutMat);
      addBox(rateTable, [0, 0.86, 0], [2.26, 0.05, 1.16], goldMat, false, false);
      const rateBoard = new THREE.Mesh(
        new THREE.PlaneGeometry(3.2, 1.8),
        new THREE.MeshStandardMaterial({ map: makeRateBoardTexture(), emissive: '#ffffff', emissiveMap: makeRateBoardTexture(), emissiveIntensity: 0.25 }),
      );
      rateBoard.position.set(16.2, 2.35, 12.25);
      rateBoard.rotation.y = Math.PI;
      scene.add(rateBoard);
      colliders.push({ minX: 14.9, maxX: 17.5, minZ: 6.7, maxZ: 8.1 });

      // Central Villa Atrium Lounge Sofa, Coffee Table & Espresso Bar
      const loungeMat = makeMaterial('#16243d', { roughness: 0.7 });
      const cushionMat = makeMaterial('#233452', { roughness: 0.75 });
      addBox(scene, [0, 0.35, 9.6], [4.8, 0.52, 1.1], loungeMat);
      addBox(scene, [0, 0.78, 10.05], [4.8, 0.56, 0.24], cushionMat);
      addBox(scene, [-2.28, 0.62, 9.6], [0.24, 0.52, 1.1], cushionMat);
      addBox(scene, [2.28, 0.62, 9.6], [0.24, 0.52, 1.1], cushionMat);
      addBox(scene, [0, 0.28, 7.8], [2.4, 0.14, 0.96], makeMaterial('#101c31', { roughness: 0.3, metalness: 0.3 }));
      addBox(scene, [0, 0.355, 7.8], [2.28, 0.02, 0.84], goldMat, false, false);
      colliders.push({ minX: -2.6, maxX: 2.6, minZ: 7.2, maxZ: 10.3 });

      const coffeeBar = new THREE.Group();
      coffeeBar.position.set(4.5, 0, 10.9);
      scene.add(coffeeBar);
      addBox(coffeeBar, [0, 0.55, 0], [2.2, 1.1, 0.92], walnutMat);
      addBox(coffeeBar, [0, 1.12, 0], [2.26, 0.06, 0.98], shared.deskTop);
      addBox(coffeeBar, [-0.35, 1.38, -0.1], [0.6, 0.46, 0.38], makeMaterial('#0e1726', { metalness: 0.5 }));
      addBox(coffeeBar, [0.48, 1.24, 0.08], [0.28, 0.2, 0.24], goldMat);
      colliders.push({ minX: 3.3, maxX: 5.7, minZ: 10.2, maxZ: 11.6 });

      // Indoor Plants in Obsidian & Gold Planters
      [[-18.0, -11.0], [-8.4, -11.0], [18.0, -11.0], [-18.0, 11.0], [18.0, 11.0], [-5.2, 10.8]].forEach(([px, pz]) => {
        const plant = new THREE.Group();
        plant.position.set(px, 0, pz);
        scene.add(plant);
        addBox(plant, [0, 0.32, 0], [0.6, 0.64, 0.6], shared.leg);
        addBox(plant, [0, 0.62, 0], [0.64, 0.05, 0.64], goldMat, false, false);
        const leafMat = makeMaterial('#2d6e52', { roughness: 0.8 });
        for (let l = 0; l < 6; l += 1) {
          const ang = (l / 6) * Math.PI * 2;
          const leaf = addBox(
            plant,
            [Math.cos(ang) * 0.18, 0.96 + (l % 2) * 0.14, Math.sin(ang) * 0.18],
            [0.14, 0.72, 0.14],
            leafMat,
          );
          leaf.rotation.z = Math.cos(ang) * 0.35;
          leaf.rotation.x = Math.sin(ang) * 0.35;
        }
      });

      const applyOverviewCamera = () => {
        camera.fov = 44;
        camera.updateProjectionMatrix();
        camera.position.set(
          orbitTarget.x + orbitDistance * Math.sin(orbitPolar) * Math.sin(orbitAzimuth),
          orbitTarget.y + orbitDistance * Math.cos(orbitPolar),
          orbitTarget.z + orbitDistance * Math.sin(orbitPolar) * Math.cos(orbitAzimuth),
        );
        camera.lookAt(orbitTarget);
      };

      const applyWalkCamera = () => {
        camera.fov = 62;
        camera.updateProjectionMatrix();
        camera.position.copy(walkPos);
        const lookDist = 4;
        camera.lookAt(
          walkPos.x - Math.sin(walkYaw) * Math.cos(walkPitch) * lookDist,
          walkPos.y + Math.sin(walkPitch) * lookDist,
          walkPos.z - Math.cos(walkYaw) * Math.cos(walkPitch) * lookDist,
        );
      };

      // Axis-separated sliding collision resolution for smooth passage through doorways
      const hitsAny = (px: number, pz: number, margin: number) =>
        colliders.some(
          (b) => px > b.minX - margin && px < b.maxX + margin && pz > b.minZ - margin && pz < b.maxZ + margin,
        );

      const resolveCollisions = (curX: number, curZ: number, nx: number, nz: number): [number, number] => {
        const margin = 0.42;
        let x = THREE.MathUtils.clamp(nx, -ROOM_HALF_W + 0.7, ROOM_HALF_W - 0.7);
        if (hitsAny(x, curZ, margin)) x = curX;
        let z = THREE.MathUtils.clamp(nz, -ROOM_HALF_D + 0.7, ROOM_HALF_D - 0.7);
        if (hitsAny(x, z, margin)) z = curZ;
        return [x, z];
      };

      if (cameraPresetRef.current === 'walk') applyWalkCamera();
      else applyOverviewCamera();

      const resize = () => {
        if (!renderer) return;
        const width = Math.max(1, mount.clientWidth);
        const height = Math.max(1, mount.clientHeight);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height, false);
      };
      mount.appendChild(renderer.domElement);
      const resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(mount);
      resize();

      const canvas = renderer.domElement;
      const pointer = new THREE.Vector2();
      const raycaster = new THREE.Raycaster();

      const controls = new OrbitControls(camera, canvas);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.enablePan = true;
      controls.screenSpacePanning = true;
      controls.minDistance = 6;
      controls.maxDistance = 58;
      controls.minPolarAngle = 0.05;
      controls.maxPolarAngle = Math.PI * 0.48;
      controls.rotateSpeed = 0.65;
      controls.zoomSpeed = 0.85;
      controls.panSpeed = 0.75;
      controls.target.copy(orbitTarget);
      controls.enabled = cameraPresetRef.current !== 'walk';

      let flyTargetPos: THREE.Vector3 | null = null;
      let flyLookAt: THREE.Vector3 | null = null;
      const cancelFly = () => {
        flyTargetPos = null;
        flyLookAt = null;
      };
      controls.addEventListener('start', cancelFly);

      flyToRef.current = (pos, target) => {
        flyTargetPos = new THREE.Vector3(...pos);
        flyLookAt = new THREE.Vector3(...target);
      };

      focusSelectedRef.current = () => {
        const idx = AGENT_NAMES.indexOf(selectedAgentRef.current);
        if (idx < 0) return;
        const group = agentGroups.get(selectedAgentRef.current);
        const tx = group ? group.position.x : DESK_COORDS[idx].x;
        const tz = group ? group.position.z : DESK_COORDS[idx].z;
        const facing = DESK_COORDS[idx].facing;
        const offsetZ = facing === 0 ? 5.5 : -5.5;
        flyTargetPos = new THREE.Vector3(tx, 5.2, tz + offsetZ);
        flyLookAt = new THREE.Vector3(tx, 1.2, tz);
      };

      const selectAgentAt = (clientX: number, clientY: number) => {
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        pointer.set(
          ((clientX - rect.left) / rect.width) * 2 - 1,
          -((clientY - rect.top) / rect.height) * 2 + 1,
        );
        raycaster.setFromCamera(pointer, camera);
        const hit = raycaster.intersectObjects(
          [...deskGroups.values(), ...agentGroups.values()],
          true,
        )[0];
        let target: THREE.Object3D | null | undefined = hit?.object;
        while (target && typeof target.userData.agentName !== 'string') {
          target = target.parent;
        }
        const agentName = target?.userData.agentName as AgentName | undefined;
        if (agentName) onSelectAgentRef.current(agentName);
      };

      const selectNearestAgent = () => {
        let best: AgentName | null = null;
        let bestDist = 4.0;
        agentGroups.forEach((group, name) => {
          const d = Math.hypot(group.position.x - walkPos.x, group.position.z - walkPos.z);
          if (d < bestDist) {
            bestDist = d;
            best = name;
          }
        });
        if (best) onSelectAgentRef.current(best);
      };

      const handlePointerDown = (event: PointerEvent) => {
        pointerDown = true;
        hasDragged = false;
        pointerStart = { x: event.clientX, y: event.clientY };
        previousPointer = { x: event.clientX, y: event.clientY };
        if (cameraPresetRef.current === 'walk') {
          event.preventDefault();
          canvas.focus();
          if (document.pointerLockElement !== canvas) canvas.setPointerCapture(event.pointerId);
        }
      };

      const handlePointerMove = (event: PointerEvent) => {
        const locked = document.pointerLockElement === canvas;
        if (!locked && !pointerDown) return;
        const dx = locked ? event.movementX : event.clientX - previousPointer.x;
        const dy = locked ? event.movementY : event.clientY - previousPointer.y;
        if (!locked && Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) > 7) {
          hasDragged = true;
        }
        previousPointer = { x: event.clientX, y: event.clientY };

        if (cameraPresetRef.current === 'walk') {
          walkYaw -= dx * 0.0036;
          walkPitch = THREE.MathUtils.clamp(walkPitch - dy * 0.0032, -1.2, 1.2);
        }
      };

      const handlePointerUp = (event: PointerEvent) => {
        if (!pointerDown) return;
        pointerDown = false;
        if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
        if (!hasDragged && document.pointerLockElement !== canvas) {
          selectAgentAt(event.clientX, event.clientY);
        }
      };

      const handleWheel = (_event: WheelEvent) => {
        // OrbitControls handles smooth wheel zoom & trackpad pinch natively in overview mode.
      };

      const handleKeyDown = (event: KeyboardEvent) => {
        const tag = (event.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (cameraPresetRef.current !== 'walk') return;
        const key = event.key.toLowerCase();
        if (key === 'e') {
          selectNearestAgent();
          return;
        }
        if (['w', 'a', 's', 'd', 'shift', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
          heldKeys.add(key);
          event.preventDefault();
        }
      };

      const handleKeyUp = (event: KeyboardEvent) => { heldKeys.delete(event.key.toLowerCase()); };
      const clearKeys = () => heldKeys.clear();
      const handleContextLost = (event: Event) => {
        event.preventDefault();
        reportFallback();
      };

      canvas.addEventListener('pointerdown', handlePointerDown);
      window.addEventListener('pointermove', handlePointerMove);
      canvas.addEventListener('pointerup', handlePointerUp);
      canvas.addEventListener('pointercancel', handlePointerUp);
      canvas.addEventListener('wheel', handleWheel, { passive: false });
      canvas.addEventListener('webglcontextlost', handleContextLost);
      window.addEventListener('keydown', handleKeyDown);
      window.addEventListener('keyup', handleKeyUp);
      window.addEventListener('blur', clearKeys);

      let elapsed = 0;
      let previousTime = 0;
      const animate = (time: number) => {
        if (failed || !renderer) return;
        const delta = Math.min(40, time - (previousTime || time));
        elapsed += delta;
        previousTime = time;
        const pulse = 0.65 + (Math.sin(elapsed / 220) + 1) * 0.17;

        const modeChanged = cameraPresetRef.current !== lastPreset;
        const resetTriggered = resetViewTokenRef.current !== lastResetToken;
        if (modeChanged || resetTriggered) {
          lastPreset = cameraPresetRef.current;
          lastResetToken = resetViewTokenRef.current;
          cancelFly();
          if (cameraPresetRef.current === 'walk') {
            controls.enabled = false;
            walkPos.set(WALK_START.x, WALK_START.y, WALK_START.z);
            walkYaw = WALK_START.yaw;
            walkPitch = WALK_START.pitch;
          } else {
            controls.enabled = true;
            orbitAzimuth = OVERVIEW_START.azimuth;
            orbitPolar = OVERVIEW_START.polar;
            orbitDistance = OVERVIEW_START.distance;
            orbitTarget.copy(OVERVIEW_START.target);
            controls.target.copy(orbitTarget);
            applyOverviewCamera();
            controls.update();
          }
        }

        if (cameraPresetRef.current === 'walk') {
          let forward = 0;
          let strafe = 0;
          if (heldKeys.has('w') || heldKeys.has('arrowup')) forward += 1;
          if (heldKeys.has('s') || heldKeys.has('arrowdown')) forward -= 1;
          if (heldKeys.has('d') || heldKeys.has('arrowright')) strafe += 1;
          if (heldKeys.has('a') || heldKeys.has('arrowleft')) strafe -= 1;
          if (forward !== 0 || strafe !== 0) {
            const len = Math.hypot(forward, strafe);
            const speed = (heldKeys.has('shift') ? 7.2 : 4.4) * (delta / 1000);
            const fNorm = forward / len;
            const sNorm = strafe / len;
            const moveX = (-Math.sin(walkYaw) * fNorm + Math.cos(walkYaw) * sNorm) * speed;
            const moveZ = (-Math.cos(walkYaw) * fNorm - Math.sin(walkYaw) * sNorm) * speed;
            const [cx, cz] = resolveCollisions(walkPos.x, walkPos.z, walkPos.x + moveX, walkPos.z + moveZ);
            walkPos.x = cx;
            walkPos.z = cz;
          }
          applyWalkCamera();
        } else {
          if (flyTargetPos && flyLookAt) {
            const alpha = Math.min(1, delta * 0.006);
            camera.position.lerp(flyTargetPos, alpha);
            controls.target.lerp(flyLookAt, alpha);
            if (camera.position.distanceTo(flyTargetPos) < 0.08 && controls.target.distanceTo(flyLookAt) < 0.08) {
              camera.position.copy(flyTargetPos);
              controls.target.copy(flyLookAt);
              cancelFly();
            }
          }
          controls.update();
        }

        // Subtle executive life animation for Mahmoud & Amira inside CEO Suite
        const mBreath = Math.sin(elapsed / 720) * 0.014;
        mahmoudRig.torso.position.y = 1.15 + mBreath;
        mahmoudRig.head.rotation.y = Math.sin(elapsed / 1600) * 0.22 - 0.08;
        mahmoudRig.head.rotation.x = Math.sin(elapsed / 1900) * 0.04;
        const mType = Math.sin(elapsed / 140) * 0.022;
        placeLimb(mahmoudRig.leftForearm, [-0.28, 1.04, -0.16], [-0.18, 0.96 + mType, -0.5]);
        placeLimb(mahmoudRig.rightForearm, [0.28, 1.04, -0.16], [0.18, 0.96 - mType, -0.5]);

        const aBreath = Math.sin(elapsed / 680 + 1.4) * 0.014;
        amiraRig.torso.position.y = 1.15 + aBreath;
        amiraRig.head.rotation.y = Math.sin(elapsed / 1500 + 2.0) * 0.22 + 0.08;
        amiraRig.head.rotation.x = Math.sin(elapsed / 1700 + 0.7) * 0.04;
        const aType = Math.sin(elapsed / 155 + 1.2) * 0.022;
        placeLimb(amiraRig.leftForearm, [-0.28, 1.04, -0.16], [-0.18, 0.96 - aType, -0.5]);
        placeLimb(amiraRig.rightForearm, [0.28, 1.04, -0.16], [0.18, 0.96 + aType, -0.5]);

        const monitorTick = Math.floor(elapsed / 250);

        agentsRef.current.forEach((agent, index) => {
          const avatar = agentGroups.get(agent.agent_name);
          const rig = characterRigs.get(agent.agent_name);
          const screen = monitorScreens.get(agent.agent_name);
          const lamp = statusLights.get(agent.agent_name);
          const deskLamp = deskLampLights.get(agent.agent_name);
          if (!avatar || !rig || !screen || !lamp || !deskLamp) return;

          const ring = selectionRings.get(agent.agent_name);
          if (ring) ring.visible = agent.agent_name === selectedAgentRef.current;

          const isIdle = agent.status === 'idle';
          const isWorking = agent.status === 'working';
          const deskCoord = DESK_COORDS[index];
          const loungeCoord = LOUNGE_POSITIONS[index];
          const chairOffsetZ = deskCoord.facing === 0 ? 0.8 : -0.8;
          const targetX = isIdle ? loungeCoord.x : deskCoord.x;
          const targetZ = isIdle ? loungeCoord.z : deskCoord.z + chairOffsetZ;

          avatar.position.x += (targetX - avatar.position.x) * 0.05;
          avatar.position.z += (targetZ - avatar.position.z) * 0.05;
          avatar.rotation.y = isIdle ? Math.PI : deskCoord.facing;

          const breathing = Math.sin(elapsed / (isIdle ? 580 : 750) + index * 1.3) * 0.015;
          avatar.position.y = breathing * 0.35;

          rig.standing.group.visible = !isWorking;
          rig.seated.group.visible = isWorking;
          const active = isWorking ? rig.seated : rig.standing;
          active.torso.position.y = (isWorking ? 1.15 : 1.12) + breathing;
          active.head.rotation.y = Math.sin(elapsed / 1100 + index * 1.6) * 0.12;
          active.head.rotation.x = Math.sin(elapsed / 1400 + index) * 0.04;
          rig.shadow.position.x = avatar.position.x;
          rig.shadow.position.z = avatar.position.z;

          if (isWorking) {
            const typing = Math.sin(elapsed / 85 + index) * 0.032;
            placeLimb(rig.seated.leftForearm, [-0.28, 1.04, -0.16], [-0.18, 0.96 + typing, -0.5]);
            placeLimb(rig.seated.rightForearm, [0.28, 1.04, -0.16], [0.18, 0.96 - typing, -0.5]);
            rig.seated.leftHand.position.set(-0.18, 0.96 + typing, -0.5);
            rig.seated.rightHand.position.set(0.18, 0.96 - typing, -0.5);
          }

          const latestItem = activityRef.current.find((a) => a.agent_name === agent.agent_name);
          const latestLog = latestItem ? latestItem.detail : '';
          const stateKey = `${agent.status}|${agent.current_task}|${latestLog}|${isWorking ? monitorTick : 0}`;
          if (screen.lastKey !== stateKey) {
            screen.lastKey = stateKey;
            renderMonitorCanvas(screen, agent, AGENT_COLORS[index], latestLog, monitorTick);
          }

          const statusColor = agent.status === 'error'
            ? '#f07a8e'
            : agent.status === 'done'
              ? '#3fcf9e'
              : agent.status === 'working'
                ? '#d4a853'
                : '#7e8aa0';
          lamp.color.set(statusColor);
          lamp.intensity = agent.status === 'error'
            ? pulse * 0.85
            : agent.status === 'working'
              ? 0.65
              : agent.status === 'done'
                ? 0.4
                : 0.14;
          deskLamp.intensity = agent.status === 'working' ? 1.15 : 0.22;

          const prevSprite = statusSprites.get(agent.agent_name);
          const curText = prevSprite ? (prevSprite.userData.label as string) : '';
          const nextText = agent.status === 'idle'
            ? ''
            : agent.status === 'done'
              ? 'DONE'
              : agent.status === 'error'
                ? 'ERROR'
                : (agent.current_task.trim() || 'Working...').slice(0, 32);
          if (curText !== nextText) {
            if (prevSprite) {
              avatar.remove(prevSprite);
              prevSprite.material.map?.dispose();
              prevSprite.material.dispose();
            }
            if (nextText) {
              const label = makeStatusLabel(agent);
              if (label) {
                label.position.set(0, 2.35, 0);
                label.userData.label = nextText;
                avatar.add(label);
                statusSprites.set(agent.agent_name, label);
              } else {
                statusSprites.set(agent.agent_name, null);
              }
            } else {
              statusSprites.set(agent.agent_name, null);
            }
          }
        });

        try {
          renderer.render(scene, camera);
        } catch {
          reportFallback();
          return;
        }
        frame = window.requestAnimationFrame(animate);
      };
      frame = window.requestAnimationFrame(animate);

      return () => {
        if (document.pointerLockElement === canvas) document.exitPointerLock?.();
        resizeObserver.disconnect();
        window.cancelAnimationFrame(frame);
        canvas.removeEventListener('pointerdown', handlePointerDown);
        window.removeEventListener('pointermove', handlePointerMove);
        canvas.removeEventListener('pointerup', handlePointerUp);
        canvas.removeEventListener('pointercancel', handlePointerUp);
        canvas.removeEventListener('wheel', handleWheel);
        canvas.removeEventListener('webglcontextlost', handleContextLost);
        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('keyup', handleKeyUp);
        window.removeEventListener('blur', clearKeys);
        controls.removeEventListener('start', cancelFly);
        controls.dispose();
        flyToRef.current = null;
        focusSelectedRef.current = null;
        monitorScreens.forEach((m) => m.texture.dispose());
        disposeScene(scene);
        renderer?.dispose();
        renderer?.forceContextLoss();
        canvas.remove();
      };
    } catch {
      monitorScreens.forEach((m) => m.texture.dispose());
      disposeScene(scene);
      renderer?.dispose();
      renderer?.forceContextLoss();
      renderer?.domElement.remove();
      if (!renderer) webglContext?.getExtension('WEBGL_lose_context')?.loseContext();
      reportFallback();
      return undefined;
    }
  }, []);

  const togglePointerLock = () => {
    const canvas = canvasDomRef.current;
    if (!canvas) return;
    if (document.pointerLockElement === canvas) document.exitPointerLock?.();
    else canvas.requestPointerLock?.();
  };

  return (
    <div ref={mountRef} className="office-3d-stage">
      {cameraPreset !== 'walk' ? (
        <div
          className="absolute bottom-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none"
        >
          <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-surface-elev/85 backdrop-blur-md border border-border-strong pointer-events-auto">
            {ROOM_VIEW_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setActiveRoomView(preset.id);
                  flyToRef.current?.(preset.pos, preset.target);
                }}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                  activeRoomView === preset.id
                    ? 'bg-brand-gold/20 text-gold-200 border border-brand-gold/40'
                    : 'text-ink-secondary hover:text-ink hover:bg-surface-elev-3/60 border border-transparent'
                }`}
              >
                {preset.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setActiveRoomView('agent');
                focusSelectedRef.current?.();
              }}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                activeRoomView === 'agent'
                  ? 'bg-section-radar/20 text-section-radar border border-section-radar/40'
                  : 'text-section-radar/85 hover:text-ink hover:bg-surface-elev-3/60 border border-transparent'
              }`}
              title={`Fly camera to ${selectedAgent}`}
            >
              Focus: {selectedAgent.split(' ')[0]}
            </button>
          </div>
          <span className="hidden sm:inline-block px-2.5 py-1 rounded-lg bg-surface-elev/80 border border-border text-[9px] font-mono text-ink-secondary pointer-events-none">
            Drag: Orbit · Pinch/Scroll: Zoom · Right-Drag / Shift: Pan · Click: Select Agent
          </span>
        </div>
      ) : (
        <div className="office-3d-hud">
          <span>WASD / Arrows: Walk Rooms · Shift: Run · Drag: Look Around · E / Click: Select Agent</span>
          <button
            type="button"
            className="office-3d-lock-btn"
            aria-pressed={pointerLocked}
            onClick={togglePointerLock}
          >
            {pointerLocked ? 'Pointer Locked (ESC to release)' : 'Lock Mouse (FPS)'}
          </button>
        </div>
      )}
    </div>
  );
}

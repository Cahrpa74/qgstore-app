import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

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
  lastDrawTime: number;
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
  '#d4af37',
  '#38b2ac',
  '#8b5cf6',
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#06b6d4',
  '#a855f7',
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
const AGENT_BADGES = ['APP', 'SEC', '3D', 'AI', 'LEAD', 'LOC', 'RATE', 'SALE', 'CLOS'];

// 5 desks in the back executive row (z = -5.2) + 4 desks in the front row (z = 0.2), wide aisles
const DESK_COORDS: Array<{ x: number; z: number }> = [
  { x: -11.6, z: -5.2 },
  { x: -5.8, z: -5.2 },
  { x: 0, z: -5.2 },
  { x: 5.8, z: -5.2 },
  { x: 11.6, z: -5.2 },
  { x: -8.7, z: 0.2 },
  { x: -2.9, z: 0.2 },
  { x: 2.9, z: 0.2 },
  { x: 8.7, z: 0.2 },
];

const LOUNGE_POSITIONS: Array<{ x: number; z: number }> = [
  { x: -7.5, z: 6.4 },
  { x: -5.4, z: 7.3 },
  { x: -3.2, z: 6.3 },
  { x: -1.1, z: 7.6 },
  { x: 1.2, z: 7.6 },
  { x: 3.4, z: 6.3 },
  { x: 5.6, z: 7.3 },
  { x: 7.8, z: 6.4 },
  { x: 10.6, z: 5.8 },
];

const ROOM_HALF_W = 17.5;
const ROOM_HALF_D = 10.5;
const WALK_EYE_HEIGHT = 1.65;
const WALK_START = { x: 0, y: WALK_EYE_HEIGHT, z: 4.5, yaw: 0, pitch: -0.04 };
const OVERVIEW_START = { azimuth: 0, polar: 0.92, distance: 31, target: new THREE.Vector3(0, 0.8, -0.5) };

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
    ctx.fillStyle = '#14171f';
    ctx.fillRect(0, 0, 512, 512);
    const plankH = 64;
    const plankW = 256;
    for (let row = 0; row < 8; row += 1) {
      const offset = (row % 2) * 128;
      for (let col = -1; col < 3; col += 1) {
        const x = col * plankW + offset;
        const y = row * plankH;
        const shade = ((row * 3 + col) % 4) * 3;
        ctx.fillStyle = `rgb(${22 + shade}, ${25 + shade}, ${33 + shade})`;
        ctx.fillRect(x + 2, y + 2, plankW - 4, plankH - 4);
        ctx.fillStyle = 'rgba(212, 175, 55, 0.045)';
        ctx.fillRect(x + 2, y + 2, plankW - 4, 1);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 6);
  return tex;
}

function makeSkylineTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const sky = ctx.createLinearGradient(0, 0, 0, 384);
    sky.addColorStop(0, '#0a0f1c');
    sky.addColorStop(0.55, '#132036');
    sky.addColorStop(1, '#2d241b');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 1024, 384);

    // Subtle stars
    ctx.fillStyle = 'rgba(255, 240, 210, 0.45)';
    for (let i = 0; i < 45; i += 1) {
      const sx = (i * 197) % 1024;
      const sy = (i * 73) % 160;
      ctx.fillRect(sx, sy, 2, 2);
    }

    // Distant skyline silhouettes with warm apartment/office windows
    for (let b = 0; b < 26; b += 1) {
      const bx = b * 40 - 6;
      const bh = 95 + ((b * 53) % 165);
      const bw = 34 + ((b * 17) % 18);
      const by = 384 - bh;
      ctx.fillStyle = b % 2 === 0 ? '#0c121d' : '#101826';
      ctx.fillRect(bx, by, bw, bh);
      for (let wy = by + 12; wy < 370; wy += 14) {
        for (let wx = bx + 5; wx < bx + bw - 6; wx += 9) {
          if (((wx * 7 + wy * 13) % 11) > 4) {
            ctx.fillStyle = ((wx + wy) % 5 === 0) ? 'rgba(243, 207, 118, 0.72)' : 'rgba(130, 195, 235, 0.35)';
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
  canvas.height = 340;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(canvas);

  const bg = ctx.createLinearGradient(0, 0, 1024, 340);
  bg.addColorStop(0, '#09090d');
  bg.addColorStop(0.5, '#13131b');
  bg.addColorStop(1, '#0b0b11');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 340);

  ctx.strokeStyle = 'rgba(212, 175, 55, 0.55)';
  ctx.lineWidth = 5;
  ctx.strokeRect(18, 18, 988, 304);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#e7c667';
  ctx.font = '700 22px "JetBrains Mono", Consolas, monospace';
  ctx.fillText('QGSTORE · EXECUTIVE OPERATIONS SUITE', 512, 92);

  ctx.fillStyle = '#f8f3e4';
  ctx.font = '700 72px Georgia, serif';
  ctx.fillText('QGStudio', 512, 196);

  ctx.fillStyle = '#9aa6b8';
  ctx.font = '600 22px "JetBrains Mono", Consolas, monospace';
  ctx.fillText('9 AUTONOMOUS AGENTS · REAL-TIME FLOOR', 512, 260);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStatusLabel(agent: AgentState) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 84;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, 512, 84);
  const bg = agent.status === 'error'
    ? 'rgba(72, 16, 26, 0.94)'
    : agent.status === 'done'
      ? 'rgba(20, 42, 32, 0.92)'
      : 'rgba(13, 17, 26, 0.92)';
  const border = agent.status === 'error'
    ? '#f87171'
    : agent.status === 'done'
      ? '#6ee7b7'
      : '#d4af37';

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

  ctx.fillStyle = '#f8fafc';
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

function makePlaque(name: string, accent: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 76;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  if (ctx) {
    ctx.fillStyle = 'rgba(12, 16, 24, 0.92)';
    ctx.fillRect(4, 4, 504, 68);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, 504, 68);
    ctx.fillStyle = '#f1f5f9';
    ctx.font = '700 26px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name.toUpperCase(), 256, 38);
    texture.needsUpdate = true;
  }
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }),
  );
  sprite.scale.set(2.1, 0.31, 1);
  return sprite;
}

function makeFaceTexture(skinColor: string) {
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

    // Eyes
    ctx.fillStyle = '#181c24';
    ctx.beginPath();
    ctx.arc(96, 118, 9, 0, Math.PI * 2);
    ctx.arc(160, 118, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(92, 113, 3, 3);
    ctx.fillRect(156, 113, 3, 3);

    // Eyebrows
    ctx.strokeStyle = '#22222a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(80, 98);
    ctx.lineTo(112, 96);
    ctx.moveTo(144, 96);
    ctx.lineTo(176, 98);
    ctx.stroke();

    // Subtle smile
    ctx.strokeStyle = '#8b5748';
    ctx.lineWidth = 4;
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

  ctx.fillStyle = '#090e15';
  ctx.fillRect(0, 0, w, h);

  // Header bar
  ctx.fillStyle = '#111824';
  ctx.fillRect(0, 0, w, 54);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 52, w, 2);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 22px "JetBrains Mono", Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(agent.agent_name.toUpperCase(), 16, 26);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 13px "JetBrains Mono", Consolas, monospace';
  ctx.fillText(AGENT_ROLES[agent.agent_name], 16, 44);

  // Status badge
  const statusColor = agent.status === 'error'
    ? '#ef4444'
    : agent.status === 'done'
      ? '#34d399'
      : agent.status === 'working'
        ? '#f59e0b'
        : '#64748b';
  ctx.fillStyle = statusColor;
  ctx.fillRect(w - 118, 12, 104, 28);
  ctx.fillStyle = '#090e15';
  ctx.font = '700 15px "JetBrains Mono", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(agent.status.toUpperCase(), w - 66, 31);

  // Task section
  ctx.textAlign = 'left';
  ctx.fillStyle = accent;
  ctx.font = '700 13px "JetBrains Mono", Consolas, monospace';
  ctx.fillText('ACTIVE TASK', 16, 78);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 16px "JetBrains Mono", Consolas, monospace';
  const taskText = agent.current_task.trim() || (agent.status === 'idle' ? 'Standby in executive lounge' : 'Processing queued orders...');
  const taskLines = wrapTextLines(ctx, taskText, w - 32, 3);
  taskLines.forEach((line, idx) => {
    ctx.fillText(line, 16, 100 + idx * 21);
  });

  // Latest log
  ctx.fillStyle = '#64748b';
  ctx.font = '700 12px "JetBrains Mono", Consolas, monospace';
  ctx.fillText('LATEST LOG', 16, 174);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 13px "JetBrains Mono", Consolas, monospace';
  const logLines = wrapTextLines(ctx, latestLog || 'Telemetry stream connected', w - 32, 2);
  logLines.forEach((line, idx) => {
    ctx.fillText(line, 16, 193 + idx * 18);
  });

  // Animated terminal/progress bar when working
  ctx.fillStyle = '#111a26';
  ctx.fillRect(16, 234, w - 32, 38);
  if (agent.status === 'working') {
    const progress = ((tick * 11) % 100) / 100;
    ctx.fillStyle = 'rgba(212, 175, 55, 0.25)';
    ctx.fillRect(22, 242, (w - 44) * progress, 8);
    ctx.fillStyle = '#5ee4c3';
    ctx.font = '600 12px "JetBrains Mono", Consolas, monospace';
    const dots = '.'.repeat((tick % 4) + 1);
    ctx.fillText(`> executing pipeline${dots}`, 24, 265);
  } else if (agent.status === 'error') {
    ctx.fillStyle = '#fca5a5';
    ctx.font = '700 12px "JetBrains Mono", Consolas, monospace';
    ctx.fillText('> ATTENTION REQUIRED · CHECK AGENT CHAT', 24, 258);
  } else {
    ctx.fillStyle = '#64748b';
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
): SuitRig {
  const group = new THREE.Group();
  const torso = new THREE.Group();
  torso.position.set(0, seated ? 1.15 : 1.12, 0);
  group.add(torso);

  // Tailored suit jacket
  const jacket = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.24), suitMat);
  jacket.castShadow = true;
  jacket.receiveShadow = true;
  torso.add(jacket);

  // Crisp white shirt V-front + tie (facing -Z when seated at desk, or +Z? Let's build facing -Z? Wait:
  // Desks are facing -Z (monitor at -0.38, seat at +0.78). If person faces -Z (toward monitor), front is -Z!)
  const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.03), shirtMat);
  shirt.position.set(0, 0.1, -0.115);
  torso.add(shirt);

  const tie = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.28, 0.035), tieMat);
  tie.position.set(0, 0.06, -0.125);
  torso.add(tie);

  // Neck + realistic proportioned head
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
    new THREE.SphereGeometry(0.168, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
    hairMat,
  );
  hair.position.set(0, 0.03, 0.015);
  hair.rotation.x = 0.22;
  hair.castShadow = true;
  head.add(hair);

  // Arms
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
  const agentsRef = useRef(agents);
  const activityRef = useRef(activity);
  const selectedAgentRef = useRef(selectedAgent);
  const cameraPresetRef = useRef(cameraPreset);
  const resetViewTokenRef = useRef(resetViewToken);
  const onSelectAgentRef = useRef(onSelectAgent);
  const fallbackRef = useRef(onFallback);
  const [pointerLocked, setPointerLocked] = useState(false);

  useEffect(() => {
    agentsRef.current = agents;
  }, [agents]);
  useEffect(() => {
    activityRef.current = activity;
  }, [activity]);
  useEffect(() => {
    selectedAgentRef.current = selectedAgent;
  }, [selectedAgent]);
  useEffect(() => {
    cameraPresetRef.current = cameraPreset;
  }, [cameraPreset]);
  useEffect(() => {
    resetViewTokenRef.current = resetViewToken;
  }, [resetViewToken]);
  useEffect(() => {
    onSelectAgentRef.current = onSelectAgent;
  }, [onSelectAgent]);
  useEffect(() => {
    fallbackRef.current = onFallback;
  }, [onFallback]);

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
    scene.background = new THREE.Color('#090b10');
    scene.fog = new THREE.Fog('#090b10', 36, 72);

    const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 80);

    // Overview orbit state
    let orbitAzimuth = OVERVIEW_START.azimuth;
    let orbitPolar = OVERVIEW_START.polar;
    let orbitDistance = OVERVIEW_START.distance;
    const orbitTarget = OVERVIEW_START.target.clone();

    // First-person walk state (no auto-reset or snap-back)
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
      renderer.domElement.setAttribute('aria-label', 'Interactive 3D executive office floor');
      renderer.domElement.setAttribute('role', 'img');
      renderer.domElement.tabIndex = 0;
      canvasDomRef.current = renderer.domElement;

      // Lighting
      scene.add(new THREE.HemisphereLight('#e5dccb', '#141720', 1.65));
      const keyLight = new THREE.DirectionalLight('#fff1d6', 1.9);
      keyLight.position.set(-6, 13, 8);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -20;
      keyLight.shadow.camera.right = 20;
      keyLight.shadow.camera.top = 14;
      keyLight.shadow.camera.bottom = -14;
      scene.add(keyLight);

      // Modest recessed ceiling lights
      [[-8, 3.9, -2.5], [8, 3.9, -2.5], [0, 3.9, 5.2]].forEach(([lx, ly, lz]) => {
        const pl = new THREE.PointLight('#f5dfa8', 1.25, 16, 1.5);
        pl.position.set(lx, ly, lz);
        scene.add(pl);
      });

      // Executive Villa Floor
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(ROOM_HALF_W * 2, ROOM_HALF_D * 2),
        new THREE.MeshPhysicalMaterial({
          map: makeFloorTexture(),
          roughness: 0.32,
          metalness: 0.14,
          clearcoat: 0.45,
          clearcoatRoughness: 0.28,
        }),
      );
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      scene.add(floor);

      // Ceiling & recessed light fixtures
      const ceilingMat = makeMaterial('#12151d', { roughness: 0.88 });
      const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_HALF_W * 2, ROOM_HALF_D * 2), ceilingMat);
      ceiling.rotation.x = Math.PI / 2;
      ceiling.position.y = 4.35;
      scene.add(ceiling);

      const discMat = makeMaterial('#fff5dc', { emissive: '#f5dfa8', emissiveIntensity: 0.9 });
      [-10, 0, 10].forEach((cx) => {
        [-5, 0.5, 6].forEach((cz) => {
          const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 16), discMat);
          disc.position.set(cx, 4.32, cz);
          scene.add(disc);
        });
      });

      // Architectural Walls + Gold Trim + Floor-to-Ceiling Panoramic Windows
      const wallMat = makeMaterial('#1e222d', { roughness: 0.84 });
      const walnutMat = makeMaterial('#3d2c20', { roughness: 0.72 });
      const goldMat = makeMaterial('#c8a644', { metalness: 0.76, roughness: 0.28 });

      // Side & front walls
      addBox(scene, [-ROOM_HALF_W, 2.18, 0], [0.3, 4.36, ROOM_HALF_D * 2], wallMat, false, true);
      addBox(scene, [ROOM_HALF_W, 2.18, 0], [0.3, 4.36, ROOM_HALF_D * 2], wallMat, false, true);
      addBox(scene, [0, 2.18, ROOM_HALF_D], [ROOM_HALF_W * 2, 4.36, 0.3], wallMat, false, true);

      // Baseboard gold trim
      addBox(scene, [-ROOM_HALF_W + 0.18, 0.07, 0], [0.05, 0.14, ROOM_HALF_D * 2], goldMat, false, false);
      addBox(scene, [ROOM_HALF_W - 0.18, 0.07, 0], [0.05, 0.14, ROOM_HALF_D * 2], goldMat, false, false);
      addBox(scene, [0, 0.07, ROOM_HALF_D - 0.18], [ROOM_HALF_W * 2, 0.14, 0.05], goldMat, false, false);

      // Walnut slats along side walls
      [-1, 1].forEach((side) => {
        for (let z = -8; z <= 8; z += 1.6) {
          addBox(scene, [side * (ROOM_HALF_W - 0.22), 2.1, z], [0.12, 3.8, 0.24], walnutMat, false, false);
        }
      });

      // Back wall with floor-to-ceiling windows + skyline
      const backZ = -ROOM_HALF_D;
      const skyline = new THREE.Mesh(
        new THREE.PlaneGeometry(24, 3.9),
        new THREE.MeshBasicMaterial({ map: makeSkylineTexture() }),
      );
      skyline.position.set(0, 2.05, backZ - 0.05);
      scene.add(skyline);

      // Window mullions & flanking piers
      addBox(scene, [-14.7, 2.18, backZ], [5.6, 4.36, 0.35], wallMat, false, true);
      addBox(scene, [14.7, 2.18, backZ], [5.6, 4.36, 0.35], wallMat, false, true);
      [-11.8, -6, 0, 6, 11.8].forEach((mx) => {
        addBox(scene, [mx, 2.18, backZ + 0.08], [0.14, 4.36, 0.18], goldMat, false, false);
      });
      addBox(scene, [0, 4.18, backZ + 0.08], [24.2, 0.32, 0.22], wallMat, false, false);

      // Executive Studio Banner on center pier above window
      const banner = new THREE.Mesh(
        new THREE.PlaneGeometry(4.2, 1.38),
        new THREE.MeshPhysicalMaterial({
          map: makeStudioBannerTexture(),
          roughness: 0.3,
          clearcoat: 0.65,
        }),
      );
      banner.position.set(0, 3.42, backZ + 0.25);
      scene.add(banner);

      // Shared Desk / Chair Materials
      const shared = {
        deskTop: makeMaterial('#242731', { roughness: 0.42, metalness: 0.18 }),
        deskTrim: goldMat,
        leg: makeMaterial('#171a22', { roughness: 0.48, metalness: 0.35 }),
        monitorBody: makeMaterial('#11141c', { roughness: 0.36, metalness: 0.24 }),
        keyboard: makeMaterial('#8c7442', { roughness: 0.36, metalness: 0.5 }),
        chair: makeMaterial('#1d2029', { roughness: 0.62 }),
        suit: makeMaterial('#171a23', { roughness: 0.55, metalness: 0.08 }),
        shirt: makeMaterial('#f1f5f9', { roughness: 0.78 }),
        shoe: makeMaterial('#0f1116', { roughness: 0.45, metalness: 0.15 }),
      };

      const shadowTexture = makeContactShadowTexture();
      const shadowMaterial = new THREE.MeshBasicMaterial({
        map: shadowTexture,
        color: '#05070b',
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
      });

      // Build all 9 desks, ergonomic chairs, dual monitors, and suited humans
      AGENT_NAMES.forEach((name, index) => {
        const { x, z } = DESK_COORDS[index];
        const accent = AGENT_COLORS[index];

        // Desk collider
        colliders.push({ minX: x - 1.55, maxX: x + 1.55, minZ: z - 0.85, maxZ: z + 1.35 });

        const desk = new THREE.Group();
        desk.userData.agentName = name;
        desk.position.set(x, 0, z);
        scene.add(desk);
        deskGroups.set(name, desk);

        // Executive desk
        addBox(desk, [0, 0.76, 0], [2.6, 0.08, 1.2], shared.deskTop);
        addBox(desk, [0, 0.71, 0], [2.63, 0.03, 1.23], shared.deskTrim, false, false);
        [-1.16, 1.16].forEach((lx) => {
          [-0.48, 0.48].forEach((lz) => {
            addBox(desk, [lx, 0.36, lz], [0.08, 0.72, 0.08], shared.leg);
          });
        });

        // Main wide monitor (angled slightly toward the aisle +z so walking users can read it cleanly)
        const monitorGroup = new THREE.Group();
        monitorGroup.position.set(0, 1.16, -0.34);
        desk.add(monitorGroup);
        addBox(monitorGroup, [0, 0, 0], [1.48, 0.82, 0.06], shared.monitorBody);
        addBox(monitorGroup, [0, -0.45, -0.02], [0.1, 0.24, 0.08], shared.monitorBody);
        addBox(monitorGroup, [0, -0.56, 0.02], [0.46, 0.04, 0.26], shared.monitorBody);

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
          emissiveIntensity: 0.72,
          roughness: 0.35,
        });
        const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.74), screenMaterial);
        screenMesh.position.set(0, 0, 0.034);
        monitorGroup.add(screenMesh);

        // Secondary angled side monitor for dual-screen look
        const sideMonitor = new THREE.Group();
        sideMonitor.position.set(1.0, 1.14, -0.18);
        sideMonitor.rotation.y = -0.46;
        desk.add(sideMonitor);
        addBox(sideMonitor, [0, 0, 0], [0.76, 0.56, 0.05], shared.monitorBody);
        const sideScreen = new THREE.Mesh(
          new THREE.PlaneGeometry(0.7, 0.48),
          makeMaterial('#0d1a24', { emissive: accent, emissiveIntensity: 0.25 }),
        );
        sideScreen.position.set(0, 0, 0.028);
        sideMonitor.add(sideScreen);

        monitorScreens.set(name, {
          canvas: screenCanvas,
          ctx: screenCtx,
          texture: screenTexture,
          material: screenMaterial,
          lastKey: '',
          lastDrawTime: 0,
        });

        // Keyboard + desk lamp
        addBox(desk, [0, 0.82, 0.26], [0.68, 0.03, 0.22], shared.keyboard, false, false);
        addBox(desk, [-1.02, 0.82, -0.28], [0.22, 0.04, 0.22], shared.leg, false, false);
        addBox(desk, [-1.02, 1.02, -0.28], [0.04, 0.36, 0.04], shared.leg, false, false);
        const lampShade = new THREE.Mesh(
          new THREE.CylinderGeometry(0.07, 0.16, 0.14, 10),
          makeMaterial('#d4af37', { emissive: '#ffcb77', emissiveIntensity: 0.3 }),
        );
        lampShade.position.set(-1.02, 1.2, -0.28);
        desk.add(lampShade);
        const deskLamp = new THREE.PointLight('#ffd28a', 0.25, 3.2, 2);
        deskLamp.position.set(-1.02, 1.15, -0.28);
        desk.add(deskLamp);
        deskLampLights.set(name, deskLamp);

        // Ergonomic chair
        const chair = new THREE.Group();
        chair.position.set(x, 0, z + 0.82);
        scene.add(chair);
        addBox(chair, [0, 0.5, 0], [0.64, 0.1, 0.6], shared.chair);
        addBox(chair, [0, 0.92, 0.28], [0.62, 0.72, 0.1], shared.chair);
        addBox(chair, [0, 0.25, 0], [0.08, 0.44, 0.08], shared.leg);
        addBox(chair, [0, 0.04, 0], [0.56, 0.05, 0.56], shared.leg);

        // Floating name plaque
        const plaque = makePlaque(name, accent);
        plaque.position.set(x, 2.08, z - 0.34);
        scene.add(plaque);

        // Selection ring under desk
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(1.38, 1.48, 48),
          new THREE.MeshBasicMaterial({
            color: '#d4af37',
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.62,
          }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(x, 0.015, z + 0.25);
        ring.visible = name === selectedAgentRef.current;
        scene.add(ring);
        selectionRings.set(name, ring);

        // Suited Human Employee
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
        shadow.position.set(x, 0.01, z + 0.82);
        scene.add(shadow);
        scene.add(avatar);

        const initial = agentsRef.current.find((a) => a.agent_name === name);
        const idleStart = initial?.status === 'idle';
        avatar.position.set(
          idleStart ? LOUNGE_POSITIONS[index].x : x,
          0,
          idleStart ? LOUNGE_POSITIONS[index].z : z + 0.82,
        );
        agentGroups.set(name, avatar);
        characterRigs.set(name, { standing, seated, shadow });
        statusSprites.set(name, null);

        const statusLight = new THREE.PointLight(accent, 0, 2.8);
        statusLight.position.set(x, 1.9, z + 0.2);
        scene.add(statusLight);
        statusLights.set(name, statusLight);
      });

      // Modern Executive Lounge & Coffee Corner (z = 6.2..8.4)
      const loungeMat = makeMaterial('#242936', { roughness: 0.7 });
      const cushionMat = makeMaterial('#343c4d', { roughness: 0.75 });
      addBox(scene, [0, 0.35, 8.2], [5.4, 0.52, 1.15], loungeMat);
      addBox(scene, [0, 0.78, 8.68], [5.4, 0.56, 0.24], cushionMat);
      addBox(scene, [-2.58, 0.62, 8.2], [0.24, 0.52, 1.15], cushionMat);
      addBox(scene, [2.58, 0.62, 8.2], [0.24, 0.52, 1.15], cushionMat);
      addBox(scene, [0, 0.28, 6.2], [2.6, 0.14, 1.0], makeMaterial('#1c2029', { roughness: 0.3, metalness: 0.3 }));
      addBox(scene, [0, 0.355, 6.2], [2.48, 0.02, 0.88], goldMat, false, false);
      colliders.push({ minX: -2.9, maxX: 2.9, minZ: 5.5, maxZ: 8.95 });

      // Coffee Bar
      const coffeeBar = new THREE.Group();
      coffeeBar.position.set(13.2, 0, 7.6);
      scene.add(coffeeBar);
      addBox(coffeeBar, [0, 0.55, 0], [2.6, 1.1, 1.0], walnutMat);
      addBox(coffeeBar, [0, 1.12, 0], [2.66, 0.06, 1.06], shared.deskTop);
      addBox(coffeeBar, [-0.4, 1.38, -0.1], [0.65, 0.48, 0.42], makeMaterial('#181c24', { metalness: 0.5 }));
      addBox(coffeeBar, [0.55, 1.24, 0.1], [0.32, 0.2, 0.28], goldMat);
      colliders.push({ minX: 11.7, maxX: 14.7, minZ: 6.9, maxZ: 8.3 });

      // Indoor Plants in Obsidian & Gold Planters
      [[-15.6, -8.8], [15.6, -8.8], [-15.6, 8.6], [9.5, 8.6]].forEach(([px, pz]) => {
        const plant = new THREE.Group();
        plant.position.set(px, 0, pz);
        scene.add(plant);
        addBox(plant, [0, 0.32, 0], [0.64, 0.64, 0.64], shared.leg);
        addBox(plant, [0, 0.62, 0], [0.68, 0.05, 0.68], goldMat, false, false);
        const leafMat = makeMaterial('#2d6e52', { roughness: 0.8 });
        for (let l = 0; l < 6; l += 1) {
          const ang = (l / 6) * Math.PI * 2;
          const leaf = addBox(
            plant,
            [Math.cos(ang) * 0.2, 0.96 + (l % 2) * 0.14, Math.sin(ang) * 0.2],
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

      const resolveCollisions = (nx: number, nz: number): [number, number] => {
        const margin = 0.45;
        let x = THREE.MathUtils.clamp(nx, -ROOM_HALF_W + 0.7, ROOM_HALF_W - 0.7);
        let z = THREE.MathUtils.clamp(nz, -ROOM_HALF_D + 0.7, ROOM_HALF_D - 0.7);
        for (const box of colliders) {
          if (
            x > box.minX - margin &&
            x < box.maxX + margin &&
            z > box.minZ - margin &&
            z < box.maxZ + margin
          ) {
            const dxLeft = Math.abs(x - (box.minX - margin));
            const dxRight = Math.abs((box.maxX + margin) - x);
            const dzTop = Math.abs(z - (box.minZ - margin));
            const dzBottom = Math.abs((box.maxZ + margin) - z);
            const m = Math.min(dxLeft, dxRight, dzTop, dzBottom);
            if (m === dxLeft) x = box.minX - margin;
            else if (m === dxRight) x = box.maxX + margin;
            else if (m === dzTop) z = box.minZ - margin;
            else z = box.maxZ + margin;
          }
        }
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
        let bestDist = 3.8;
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
        event.preventDefault();
        canvas.focus();
        pointerDown = true;
        hasDragged = false;
        pointerStart = { x: event.clientX, y: event.clientY };
        previousPointer = { x: event.clientX, y: event.clientY };
        if (document.pointerLockElement !== canvas) {
          canvas.setPointerCapture(event.pointerId);
        }
      };

      const handlePointerMove = (event: PointerEvent) => {
        const locked = document.pointerLockElement === canvas;
        if (!locked && !pointerDown) return;
        const dx = locked ? event.movementX : event.clientX - previousPointer.x;
        const dy = locked ? event.movementY : event.clientY - previousPointer.y;
        if (!locked && Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) > 5) {
          hasDragged = true;
        }
        previousPointer = { x: event.clientX, y: event.clientY };

        if (cameraPresetRef.current === 'walk') {
          walkYaw -= dx * 0.0036;
          walkPitch = THREE.MathUtils.clamp(walkPitch - dy * 0.0032, -1.2, 1.2);
        } else {
          orbitAzimuth -= dx * 0.006;
          orbitPolar = THREE.MathUtils.clamp(orbitPolar - dy * 0.006, 0.35, 1.45);
        }
      };

      const handlePointerUp = (event: PointerEvent) => {
        if (!pointerDown) return;
        pointerDown = false;
        if (canvas.hasPointerCapture(event.pointerId)) {
          canvas.releasePointerCapture(event.pointerId);
        }
        if (!hasDragged && document.pointerLockElement !== canvas) {
          selectAgentAt(event.clientX, event.clientY);
        }
      };

      const handleWheel = (event: WheelEvent) => {
        if (cameraPresetRef.current !== 'overview') return;
        event.preventDefault();
        orbitDistance = THREE.MathUtils.clamp(orbitDistance + event.deltaY * 0.02, 10, 46);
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

      const handleKeyUp = (event: KeyboardEvent) => {
        heldKeys.delete(event.key.toLowerCase());
      };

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
          if (cameraPresetRef.current === 'walk') {
            walkPos.set(WALK_START.x, WALK_START.y, WALK_START.z);
            walkYaw = WALK_START.yaw;
            walkPitch = WALK_START.pitch;
          } else {
            orbitAzimuth = OVERVIEW_START.azimuth;
            orbitPolar = OVERVIEW_START.polar;
            orbitDistance = OVERVIEW_START.distance;
            orbitTarget.copy(OVERVIEW_START.target);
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
            const speed = (heldKeys.has('shift') ? 6.8 : 4.2) * (delta / 1000);
            const fNorm = forward / len;
            const sNorm = strafe / len;
            const moveX = (-Math.sin(walkYaw) * fNorm + Math.cos(walkYaw) * sNorm) * speed;
            const moveZ = (-Math.cos(walkYaw) * fNorm - Math.sin(walkYaw) * sNorm) * speed;
            const [cx, cz] = resolveCollisions(walkPos.x + moveX, walkPos.z + moveZ);
            walkPos.x = cx;
            walkPos.z = cz;
          }
          applyWalkCamera();
        } else {
          applyOverviewCamera();
        }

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
          const targetX = isIdle ? loungeCoord.x : deskCoord.x;
          const targetZ = isIdle ? loungeCoord.z : deskCoord.z + 0.82;

          avatar.position.x += (targetX - avatar.position.x) * 0.05;
          avatar.position.z += (targetZ - avatar.position.z) * 0.05;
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

          // Live dynamic monitor CanvasTexture update (throttled for working animation or on data change)
          const latestItem = activityRef.current.find((a) => a.agent_name === agent.agent_name);
          const latestLog = latestItem ? `${latestItem.detail}` : '';
          const stateKey = `${agent.status}|${agent.current_task}|${latestLog}|${isWorking ? monitorTick : 0}`;
          if (screen.lastKey !== stateKey) {
            screen.lastKey = stateKey;
            renderMonitorCanvas(screen, agent, AGENT_COLORS[index], latestLog, monitorTick);
          }

          const statusColor = agent.status === 'error'
            ? '#ef4444'
            : agent.status === 'done'
              ? '#34d399'
              : agent.status === 'working'
                ? '#d4af37'
                : '#475569';
          lamp.color.set(statusColor);
          lamp.intensity = agent.status === 'error'
            ? pulse * 0.85
            : agent.status === 'working'
              ? 0.65
              : agent.status === 'done'
                ? 0.4
                : 0.14;
          deskLamp.intensity = agent.status === 'working' ? 1.15 : 0.22;

          // Floating status badge above head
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
        if (document.pointerLockElement === canvas) {
          document.exitPointerLock?.();
        }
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
    if (document.pointerLockElement === canvas) {
      document.exitPointerLock?.();
    } else {
      canvas.requestPointerLock?.();
    }
  };

  return (
    <div ref={mountRef} className="office-3d-stage">
      {cameraPreset === 'walk' && (
        <div className="office-3d-hud">
          <span>WASD / Arrows: Move · Shift: Run · Drag or Lock Mouse: Look · E / Click: Select Agent</span>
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

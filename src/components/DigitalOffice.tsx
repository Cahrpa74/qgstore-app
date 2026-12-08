import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Activity, Check, Coffee, LockKeyhole, LogOut, Monitor, Radio, RefreshCw, Send, Sofa, Sprout, Wifi, WifiOff } from 'lucide-react';
import './DigitalOffice.css';

type AgentName = 'App Builder' | 'Scraper & API' | 'Security & Deploy' | 'UI & 3D Designer';
type AgentStatus = 'idle' | 'working' | 'error' | 'done';

interface AgentState {
  agent_name: AgentName;
  status: AgentStatus;
  current_task: string;
  updated_at: string;
}

const SCENE_WIDTH = 1120;
const SCENE_HEIGHT = 560;
const DigitalOffice3D = lazy(() => import('./DigitalOffice3D'));
const DESK_XS = [165, 428, 692, 955];
const LOUNGE_XS = [230, 435, 660, 900];
const AGENT_NAMES: AgentName[] = ['App Builder', 'Scraper & API', 'Security & Deploy', 'UI & 3D Designer'];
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
];

const STATUS_COLORS: Record<AgentStatus, string> = {
  idle: '#8fa5a4',
  working: '#5ee4c3',
  error: '#ff6b68',
  done: '#a8e68a',
};

function isAgentName(value: unknown): value is AgentName {
  return typeof value === 'string' && AGENT_NAMES.includes(value as AgentName);
}

function isAgentStatus(value: unknown): value is AgentStatus {
  return value === 'idle' || value === 'working' || value === 'error' || value === 'done';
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
  ctx.fillText('NIGHT SHIFT · FLOOR 01', SCENE_WIDTH - 34, 30);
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
  ctx.strokeRect(46, 74, 1028, 460);
  ctx.setLineDash([]);

  agents.forEach((agent, index) => {
    const x = DESK_XS[index];
    const y = 111;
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
  roundedRect(ctx, 71, 349, 978, 156, 15);
  ctx.fill();
  ctx.strokeStyle = 'rgba(92, 195, 165, 0.28)';
  ctx.lineWidth = 1;
  roundedRect(ctx, 71, 349, 978, 156, 15);
  ctx.stroke();
  ctx.fillStyle = '#7edbc0';
  ctx.font = 'bold 10px monospace';
  ctx.fillText('RESET LOUNGE', 94, 373);

  ctx.fillStyle = '#33464c';
  roundedRect(ctx, 298, 396, 231, 53, 8);
  ctx.fill();
  ctx.fillStyle = '#50646a';
  roundedRect(ctx, 309, 382, 208, 32, 9);
  ctx.fill();
  ctx.fillStyle = '#182a30';
  ctx.fillRect(310, 438, 9, 14);
  ctx.fillRect(506, 438, 9, 14);
  ctx.fillStyle = '#809092';
  ctx.fillRect(324, 427, 16, 4);
  ctx.fillRect(491, 427, 16, 4);
  ctx.fillStyle = '#9dd7b3';
  ctx.fillRect(339, 392, 4, 4);
  ctx.fillRect(477, 392, 4, 4);

  ctx.fillStyle = '#26363d';
  roundedRect(ctx, 797, 383, 87, 94, 8);
  ctx.fill();
  ctx.fillStyle = '#718287';
  roundedRect(ctx, 806, 374, 68, 34, 6);
  ctx.fill();
  ctx.fillStyle = '#182328';
  ctx.fillRect(814, 379, 52, 22);
  ctx.fillStyle = '#75d9ba';
  ctx.fillRect(827, 384, 25, 4);
  ctx.fillRect(822, 398, 36, 5);
  ctx.fillStyle = '#d2ad71';
  ctx.fillRect(830, 420, 20, 21);
  ctx.fillStyle = '#f1d49b';
  ctx.fillRect(833, 423, 14, 14);
  ctx.fillStyle = '#42616a';
  ctx.fillRect(820, 442, 41, 5);

  drawPlant(ctx, 162, 438, 1.15);
  drawPlant(ctx, 963, 429, 1.35);
  drawPlant(ctx, 1010, 471, 0.78);

  ctx.fillStyle = '#8fa6a7';
  ctx.font = '9px monospace';
  ctx.fillText('COFFEE / HYDRATE', 799, 495);
  ctx.fillText('RECHARGE', 377, 473);
  ctx.fillStyle = '#53676c';
  ctx.fillRect(576, 384, 2, 95);
  ctx.fillStyle = '#aac8ba';
  ctx.fillRect(571, 379, 12, 4);

  agents.forEach((agent, index) => {
    const current = positions.get(agent.agent_name) || { x: LOUNGE_XS[index], y: 430 };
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
  const [agents, setAgents] = useState(INITIAL_AGENTS);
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

  useEffect(() => {
    agentRef.current = agents;
  }, [agents]);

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
  }, [expireOfficeSession]);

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
    if (!authChecked || !isAuthenticated || floorMode !== '2d') return undefined;
    const canvas = canvasRef.current;
    const container = canvas?.parentElement;
    const context = canvas?.getContext('2d');
    if (!canvas || !container || !context) return undefined;

    const positions = new Map<AgentName, { x: number; y: number }>(
      AGENT_NAMES.map((name, index) => [name, { x: LOUNGE_XS[index], y: 428 }]),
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
          ? { x: LOUNGE_XS[index], y: 421 }
          : { x: DESK_XS[index], y: 263 };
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

  const simulateStatus = async (status: AgentStatus) => {
    const currentTask = task.trim().slice(0, 500);
    const updated: AgentState = {
      agent_name: selectedAgent,
      status,
      current_task: currentTask,
      updated_at: new Date().toISOString(),
    };
    localOverrides.current[selectedAgent] = updated;
    setAgents((current) => current.map((agent) => (
      agent.agent_name === selectedAgent ? updated : agent
    )));
    setSubmitting(true);

    try {
      const response = await fetch('/api/agent-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({
          agent_name: selectedAgent,
          status,
          current_task: currentTask,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (response.status === 401) {
        expireOfficeSession('Your office session has expired. Please sign in again.');
        return;
      }
      if (!response.ok) throw new Error(payload.error || `Status update failed (${response.status})`);
      delete localOverrides.current[selectedAgent];
      if (payload.agent) {
        const [saved] = normalizeAgentRows([payload.agent]);
        if (saved) {
          setAgents((current) => current.map((agent) => (
            agent.agent_name === saved.agent_name ? saved : agent
          )));
        }
      }
      setApiConnected(true);
      setSyncMessage('');
    } catch {
      setApiConnected(false);
      const message = 'Preview only — update could not be saved to Supabase.';
      setSyncMessage(message);
    } finally {
      setSubmitting(false);
    }
  };

  const activeCount = agents.filter((agent) => agent.status === 'working').length;
  const updatedTime = agents.reduce((latest, agent) => (
    agent.updated_at > latest ? agent.updated_at : latest
  ), '');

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
        <div>
          <div className="office-kicker"><span /> LIVE AGENT FLOOR · QG SYSTEMS</div>
          <h2>Digital <em>Office</em></h2>
          <p>Four minds, one shared workspace. Watch the operation unfold.</p>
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
            <span><Radio size={12} /> FEED {apiConnected ? 'SYNC' : 'OFFLINE'}</span>
          </div>
        </div>
        <div className="office-canvas-scroll">
          {floorMode === '2d' ? (
            <canvas
              ref={canvasRef}
              className="office-canvas"
              aria-label="Animated pixel-art office showing four agents at their desks or in the lounge"
            />
          ) : (
            <Suspense fallback={<div className="office-3d-loading" role="status">LOADING 3D FLOOR…</div>}>
              <DigitalOffice3D
                agents={agents}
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

      <div className="office-control-panel">
        <div className="office-control-copy">
          <span className="office-control-icon"><Activity size={16} /></span>
          <div>
            <strong>Control &amp; Simulation</strong>
            <small>Override an agent state to preview the animation.</small>
          </div>
        </div>
        <label className="office-select-wrap">
          <span>AGENT</span>
          <select value={selectedAgent} onChange={(event) => setSelectedAgent(event.target.value as AgentName)}>
            {AGENT_NAMES.map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
        <label className="office-task-wrap">
          <span>CURRENT TASK</span>
          <input
            value={task}
            onChange={(event) => setTask(event.target.value.slice(0, 500))}
            placeholder="Describe what they're working on…"
            maxLength={500}
          />
        </label>
        <div className="office-control-actions">
          <button type="button" className="office-action office-action--working" onClick={() => void simulateStatus('working')} disabled={submitting}>
            <Send size={12} /> Working
          </button>
          <button type="button" className="office-action office-action--idle" onClick={() => void simulateStatus('idle')} disabled={submitting}>
            <Sofa size={12} /> Idle
          </button>
          <button type="button" className="office-action office-action--error" onClick={() => void simulateStatus('error')} disabled={submitting}>
            <span>!</span> Error
          </button>
          <button type="button" className="office-action office-action--done" onClick={() => void simulateStatus('done')} disabled={submitting} aria-label="Mark selected agent as done">
            <Check size={14} />
          </button>
        </div>
      </div>
      <div className={`office-sync-note${syncMessage ? ' office-sync-note--warning' : ''}`}>
        {apiConnected ? <Wifi size={13} /> : <WifiOff size={13} />}
        <span>{syncMessage || (apiConnected ? 'Agent updates are syncing through the protected status endpoint.' : 'Status endpoint unavailable. Please retry in a moment.')}</span>
      </div>
    </section>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, Briefcase, Check, Sofa, Users } from 'lucide-react';
import { cn } from '../../lib/utils';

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

interface AgentState {
  agent_name: AgentName;
  status: AgentStatus;
  current_task: string;
  updated_at: string;
}

const AGENT_NAMES: AgentName[] = [
  'App Builder',
  'Security & Deploy',
  'UI & 3D Designer',
  'AI Architect & Scout',
  'Locator',
  'Pricing',
  'Sales Agent',
  'Client Closer & Follow-Up',
];

const AGENT_ROLES: Record<AgentName, string> = {
  'App Builder': 'application engineer',
  'Security & Deploy': 'security and deployment specialist',
  'UI & 3D Designer': 'interface and 3D designer',
  'AI Architect & Scout': 'AI ecosystem architect and scout',
  'LeadGen & Verify': 'lead generation and email verification specialist',
  'Locator': '24/7 show intake and Pricing handoff specialist',
  'Pricing': 'pricing analyst for Convention vs Direct rates',
  'Sales Agent': 'lead outreach and mailshake campaign specialist',
  'Client Closer & Follow-Up': 'client closing and follow-up specialist',
};

const AGENT_MISSIONS: Record<AgentName, string> = {
  'App Builder': 'Keep the React dashboard, server APIs, and agent integrations healthy and typed.',
  'Security & Deploy': 'Guard deployment health, security headers, and reversible infrastructure changes.',
  'UI & 3D Designer': 'Polish visual hierarchy, responsive behavior, and the WebGL office floor.',
  'AI Architect & Scout': 'Research practical AI tools and propose agent workflow improvements.',
  'LeadGen & Verify': 'Build and maintain the QuickEnrich-powered lead enrichment and strict email verification pipeline. Ensure only verified_valid contacts are marked ready for Mailshake campaigns; quarantine invalid and risky contacts to protect sender domain reputation.',
  'Locator': '24/7 trade-show intake: extract show briefs and hand them to Pricing.',
  'Pricing': 'Compare Convention vs Direct hotel rates and check TBO / Travellanda availability.',
  'Sales Agent': 'Run lead generation batches and warm exhibitor outreach campaigns.',
  'Client Closer & Follow-Up': 'Draft tailored follow-ups and track cancellation deadlines and SignNow status.',
};

const STATUS_COLORS: Record<AgentStatus, string> = {
  idle: '#8fa5a4',
  working: '#5ee4c3',
  error: '#ff6b68',
  done: '#a8e68a',
};

function formatFreshness(updatedAt: string, now: number): string {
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

export default function AgentsSkills() {
  const [agents, setAgents] = useState<AgentState[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notices, setNotices] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState<Set<string>>(new Set());
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const fetchAgents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/agent-status', {
        cache: 'no-store',
        credentials: 'include',
      });
      if (response.status === 401) {
        setError('Session expired. Please sign in again.');
        return;
      }
      if (!response.ok) throw new Error(`Unable to load agent status (${response.status}).`);
      const payload = await response.json();
      const rows = Array.isArray(payload.agents) ? payload.agents : [];
      setAgents(
        AGENT_NAMES.map((name) => {
          const row = rows.find((r: any) => r.agent_name === name) || {};
          return {
            agent_name: name,
            status: (row.status as AgentStatus) || 'idle',
            current_task: String(row.current_task || ''),
            updated_at: String(row.updated_at || new Date().toISOString()),
          };
        }),
      );
    } catch (err: any) {
      setError(err instanceof Error ? err.message : 'Unable to load the agent roster.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAgents();
  }, [fetchAgents]);

  const handleTrigger = async (agentName: AgentName, status: AgentStatus) => {
    setSubmitting((prev) => new Set([...prev, agentName]));
    setNotices((prev) => ({ ...prev, [agentName]: '' }));
    try {
      const response = await fetch('/api/agent-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ agent_name: agentName, status, current_task: `Quick trigger: ${status}` }),
      });
      if (response.status === 401) {
        setNotices((prev) => ({ ...prev, [agentName]: 'Session expired. Sign in again.' }));
        return;
      }
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        setNotices((prev) => ({ ...prev, [agentName]: payload.error || `Trigger failed (${response.status}).` }));
        return;
      }
      setNotices((prev) => ({ ...prev, [agentName]: `Marked ${status}.` }));
      setTimeout(() => setNotices((prev) => ({ ...prev, [agentName]: '' })), 2000);
      await fetchAgents();
    } catch (err: any) {
      setNotices((prev) => ({ ...prev, [agentName]: err instanceof Error ? err.message : 'Trigger failed.' }));
    } finally {
      setSubmitting((prev) => {
        const next = new Set(prev);
        next.delete(agentName);
        return next;
      });
    }
  };

  const activeCount = agents.filter((a) => a.status === 'working').length;

  return (
    <section className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 glass-panel p-4 border-white/5">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400">Agent Roster</span>
          <h2 className="text-xl font-bold text-white">Agents & Skills</h2>
          <p className="text-[10px] text-slate-400 font-mono uppercase tracking-tighter mt-1">
            8 specialists
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-2 px-3 py-2 rounded-lg border border-white/10 bg-black/40">
            <span className={cn(activeCount > 0 ? 'bg-emerald-500' : 'bg-slate-500', 'animate-pulse')} />
            <span className="text-[9px] font-mono text-white uppercase font-bold">{activeCount} on task</span>
          </span>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 px-4 py-3 text-[10px] font-mono text-rose-400 uppercase tracking-tighter">
          {error}
        </div>
      )}

      <div className="glass-panel border border-white/5 overflow-hidden">
        <div className="p-4">
          {AGENT_NAMES.map((agentName) => {
            const agent = agents.find((a) => a.agent_name === agentName);
            const status = agent?.status || 'idle';
            const busy = submitting.has(agentName);
            return (
              <div
                key={agentName}
                className="border-b border-white/5 sm:border-b-0 sm:border-r border-white/5 p-3 flex flex-col gap-2 hover:bg-white/5 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded bg-black/30 flex items-center justify-center text-[9px] font-bold text-gold-300">
                      {agentName.split(' ').map((part) => part[0]).join('')}
                    </span>
                    <div>
                      <div className="text-xs font-mono font-bold text-white">{agentName}</div>
                      <div className="text-[9px] text-slate-500 font-mono uppercase">{AGENT_ROLES[agentName]}</div>
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-bold ${statusChip(status)}`}
                  >
                    <span className={cn(status === 'working' && 'animate-pulse')} />
                    {status}
                  </span>
                </div>
                <div className="text-[9px] text-slate-400 font-mono italic">
                  {AGENT_MISSIONS[agentName]}
                </div>
                {agent?.current_task && (
                  <div className="mt-1 text-[9px] text-gold-300 font-mono">
                    <Check className="w-3 h-3 inline shrink-0 mr-1" /> {agent.current_task}
                  </div>
                )}
                <div className="mt-1.5 flex items-center gap-1">
                  <time className="text-[8px] text-slate-600 font-mono uppercase">
                    {formatFreshness(agent?.updated_at || new Date().toISOString(), now)}
                  </time>
                </div>
                <div className="mt-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleTrigger(agentName, 'working' as AgentStatus)}
                    className="px-2 py-1 rounded bg-emerald-500/10 border border-emerald-500/20 text-[9px] text-emerald-400 font-mono hover:bg-emerald-500/20 disabled:opacity-50"
                    title="Mark as working"
                  >
                    <Activity className="w-2.5 h-2.5" /> Working
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleTrigger(agentName, 'done' as AgentStatus)}
                    className="px-2 py-1 rounded bg-emerald-500/10 border border-emerald-500/20 text-[9px] text-emerald-400 font-mono hover:bg-emerald-500/20 disabled:opacity-50"
                    title="Mark as done"
                  >
                    <Check className="w-2.5 h-2.5" /> Done
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleTrigger(agentName, 'error' as AgentStatus)}
                    className="px-2 py-1 rounded border border-rose-500/30 text-[9px] text-rose-500 font-mono uppercase hover:bg-rose-500/10"
                    title="Mark as error"
                  >
                    <Check className="w-2.5 h-2.5" /> Error
                  </button>
                </div>
                {notices[agentName] && (
                  <div className={cn('mt-1.5 rounded text-[8px] px-2 py-1 font-mono uppercase border', noticeClass(notices[agentName]))}>
                    {notices[agentName]}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function statusChip(status: string): string {
  if (status === 'working') return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50';
  if (status === 'done') return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50';
  if (status === 'error') return 'bg-rose-500/20 text-rose-400 border-rose-500/50';
  return 'bg-slate-700/50 text-slate-400 border-slate-700/50';
}

function statusColorText(status: string): string {
  if (status === 'working' || status === 'done') return 'text-emerald-400 border-emerald-500/50';
  if (status === 'error') return 'text-rose-400 border-rose-500/50';
  return 'text-slate-400 border-slate-700/50';
}

function noticeClass(message: string): string {
  if (message.includes('expired') || message.includes('failed')) return 'border-rose-500/30 bg-rose-500/10 text-rose-400';
  return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300';
}

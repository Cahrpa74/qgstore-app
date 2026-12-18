import { FormEvent, KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Bot,
  Check,
  MessageSquare,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { cn } from '../../lib/utils';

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

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  provider?: string;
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
    accentBadge: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
    accentBorder: 'border-amber-400/40',
    starterPrompts: [
      'Review our latest auth session flow and list any edge cases.',
      'Suggest the cleanest way to add a new protected API endpoint.',
    ],
  },
  {
    name: 'UI & 3D Designer',
    short: 'UI',
    role: 'UI/UX & 3D Designer',
    mission: 'Visual hierarchy, responsive dark-gold design system (Obsidian & Gold), WebGL office polish, and UI/UX Pro Max design system integration.',
    accentBadge: 'bg-pink-500/15 text-pink-300 border-pink-400/30',
    accentBorder: 'border-pink-400/40',
    starterPrompts: [
      'Audit our dashboard spacing and color contrast using the UI/UX Pro Max design system.',
      'Propose layout improvements for the Pricing & Rates comparison cards using UI/UX Pro Max tokens.',
      'Review the 2D/3D office floor for visual hierarchy and Keep-Alive layout compliance.',
    ],
    skillRefs: ['ui-ux-design-system', 'ui-ux-pro-max'],
  },
  {
    name: 'Security & Deploy',
    short: 'SD',
    role: 'Security & Deploy Specialist',
    mission: 'Hostinger deployments, subdomain SSL, RBAC isolation, and cookie security.',
    accentBadge: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
    accentBorder: 'border-rose-400/40',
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
    accentBadge: 'bg-indigo-500/15 text-indigo-300 border-indigo-400/30',
    accentBorder: 'border-indigo-400/40',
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
    accentBadge: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30',
    accentBorder: 'border-cyan-400/40',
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
    accentBadge: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
    accentBorder: 'border-emerald-400/40',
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
    accentBadge: 'bg-violet-500/15 text-violet-300 border-violet-400/30',
    accentBorder: 'border-violet-400/40',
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
    accentBadge: 'bg-orange-500/15 text-orange-300 border-orange-400/30',
    accentBorder: 'border-orange-400/40',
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
    accentBadge: 'bg-teal-500/15 text-teal-300 border-teal-400/30',
    accentBorder: 'border-teal-400/40',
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
  if (status === 'working') return 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40';
  if (status === 'done') return 'bg-sky-500/15 text-sky-300 border-sky-400/40';
  if (status === 'error') return 'bg-rose-500/15 text-rose-300 border-rose-400/40';
  return 'bg-white/5 text-slate-400 border-white/10';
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
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;

    const targetAgent = selectedAgent;
    const priorHistory = (chatsByAgent[targetAgent] ?? []).slice(-14).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };

    setChatsByAgent((prev) => ({
      ...prev,
      [targetAgent]: [...(prev[targetAgent] ?? []), userMsg],
    }));
    setDraft('');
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
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0f0c05]/85 backdrop-blur-xl px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-300">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-white tracking-wide">Agents &amp; Skills Chat Hub</h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono uppercase bg-gold-500/15 text-gold-300 border border-gold-400/30">
                UI/UX Skill Active
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Private 1-on-1 channels for all {AGENTS_META.length} specialists in a single unified tab.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-white/10 bg-black/40 text-[11px] font-mono text-slate-200">
            <span className={cn('w-2 h-2 rounded-full', activeCount > 0 ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500')} />
            {activeCount} Working
          </span>
          <button
            type="button"
            onClick={() => void fetchAgents()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-white/5 text-[11px] font-mono text-slate-200 hover:border-gold-400/40 hover:text-white transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Sync
          </button>
        </div>
      </header>

      {statusError && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-mono text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" /> {statusError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[310px_minmax(0,1fr)] gap-4 min-h-[640px]">
        <aside className="rounded-2xl border border-white/10 bg-[#0d0a04]/90 backdrop-blur-xl flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
            <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-slate-300">
              Direct Channels
            </span>
            <span className="text-[10px] font-mono text-slate-500">{AGENTS_META.length} Agents</span>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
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
                      ? cn('bg-white/[0.08] text-white shadow-md', meta.accentBorder)
                      : 'bg-transparent border-transparent text-slate-300 hover:bg-white/[0.04] hover:border-white/10',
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
                        <span className="px-1.5 py-0.5 rounded-full bg-white/10 text-[10px] font-mono text-slate-200">
                          {msgCount}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <span className="text-[10px] text-slate-400 truncate">{meta.role}</span>
                      <span
                        className={cn(
                          'w-2 h-2 rounded-full shrink-0',
                          status === 'working'
                            ? 'bg-emerald-400 animate-pulse'
                            : status === 'error'
                              ? 'bg-rose-400'
                              : status === 'done'
                                ? 'bg-sky-400'
                                : 'bg-slate-600',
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

        <div className="rounded-2xl border border-white/10 bg-[#0d0a04]/90 backdrop-blur-xl flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-white/10 bg-gradient-to-r from-white/[0.04] to-transparent flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
                  <h3 className="text-sm font-bold text-white">{activeMeta.name}</h3>
                  <span className={cn('px-2 py-0.5 rounded-full border text-[10px] font-mono uppercase', statusChip(activeState?.status || 'idle'))}>
                    {activeState?.status || 'idle'}
                  </span>
                  {activeMeta.skillRefs?.length && (
                    <span className="px-2 py-0.5 rounded-full border border-gold-400/30 bg-gold-500/10 text-[9px] font-mono text-gold-300 uppercase tracking-tighter">
                      UI/UX Pro Max
                    </span>
                  )}
                  <span className="text-[10px] font-mono text-slate-500">
                    {formatFreshness(activeState?.updated_at || '', now)}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">{activeMeta.mission}</p>
                {activeMeta.skillRefs?.length && (
                  <div className="mt-1.5 flex items-center gap-1.5 text-[9px] font-mono text-slate-500">
                    <span className="w-0.5 h-0.5 rounded-full bg-gold-400/40" />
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
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-[10px] font-mono text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
              >
                <Activity className="w-3 h-3" /> Working
              </button>
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => void handleStatusTrigger('done')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-sky-500/30 bg-sky-500/10 text-[10px] font-mono text-sky-300 hover:bg-sky-500/20 disabled:opacity-50"
              >
                <Check className="w-3 h-3" /> Done
              </button>
              <button
                type="button"
                disabled={activeMessages.length === 0}
                onClick={handleClearChat}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-white/10 bg-white/5 text-[10px] font-mono text-slate-300 hover:border-rose-500/40 hover:text-rose-300 disabled:opacity-40"
                title="Clear private chat"
              >
                <Trash2 className="w-3 h-3" /> Clear
              </button>
            </div>
          </div>

          {statusNotice && (
            <div className="px-5 py-2 bg-emerald-500/10 border-b border-emerald-500/20 text-[11px] font-mono text-emerald-300">
              {statusNotice}
            </div>
          )}

          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4 max-h-[460px]">
            {activeMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-10 max-w-lg mx-auto">
                <div className={cn('w-12 h-12 rounded-2xl border flex items-center justify-center mb-3', activeMeta.accentBadge)}>
                  <MessageSquare className="w-5 h-5" />
                </div>
                <h4 className="text-sm font-bold text-white">Direct Chat with {activeMeta.name}</h4>
                <p className="text-xs text-slate-400 mt-1 mb-5">
                  This conversation is isolated to <strong className="text-slate-200">{activeMeta.name}</strong>. Switch to any other agent on the left anytime without losing this thread.
                </p>
                <div className="w-full space-y-2">
                  {activeMeta.starterPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="w-full text-left px-3.5 py-2.5 rounded-xl border border-white/10 bg-white/[0.03] hover:bg-white/[0.07] hover:border-gold-400/30 text-xs text-slate-200 transition-colors flex items-center gap-2"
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
                        ? 'bg-gold-500/15 border-gold-400/35 text-white rounded-br-sm'
                        : 'bg-white/[0.04] border-white/10 text-slate-100 rounded-bl-sm',
                    )}
                  >
                    {msg.content}
                  </div>
                  <span className="mt-1 px-1 text-[10px] font-mono text-slate-500">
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
            <div className="mx-5 mb-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-mono text-rose-300">
              {chatError}
            </div>
          )}

          <form onSubmit={handleSubmit} className="p-4 border-t border-white/10 bg-black/40">
            <div className="flex items-end gap-2.5">
              <textarea
                rows={2}
                value={draft}
                onChange={(e) => setDraft(e.target.value.slice(0, 4000))}
                onKeyDown={handleKeyDown}
                placeholder={`Message ${activeMeta.name} directly… (Enter to send, Shift+Enter for new line)`}
                className="flex-1 resize-none rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-gold-400/50 focus:ring-1 focus:ring-gold-400/30"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className="h-10 px-4 rounded-xl bg-gold-500 text-black font-bold text-xs inline-flex items-center gap-1.5 hover:bg-gold-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0"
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

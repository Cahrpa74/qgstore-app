import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Shield, Users, Plus, Edit, Trash2, LogOut, Monitor, RefreshCw, Activity, X } from 'lucide-react';
import { cn } from '../../lib/utils';

interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: string;
  permissions?: Record<string, unknown> | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

interface SectionToggle {
  id: string;
  label: string;
}

const SECTIONS: SectionToggle[] = [
  { id: 'digital_office', label: 'Digital Office' },
  { id: 'radar_leadgen', label: 'Radar & LeadGen' },
  { id: 'show_operations', label: 'Show Operations' },
  { id: 'pricing_rates', label: 'Pricing & Rates' },
  { id: 'agents_skills', label: 'Agents & Skills' },
  { id: 'super_admin', label: 'Super Admin' },
];

const ROLE_PRESETS: Record<string, { role: string; sections: string[] }> = {
  'Super Admin': { role: 'super_admin', sections: SECTIONS.map((s) => s.id) },
  'Ops Manager': { role: 'member', sections: ['digital_office', 'show_operations', 'pricing_rates'] },
  LeadGen: { role: 'member', sections: ['digital_office', 'radar_leadgen'] },
  'Show Locator': { role: 'member', sections: ['show_operations'] },
  'Pricing Analyst': { role: 'member', sections: ['pricing_rates'] },
  Sales: { role: 'member', sections: ['digital_office'] },
  Viewer: { role: 'member', sections: ['digital_office', 'radar_leadgen', 'show_operations', 'pricing_rates', 'agents_skills'] },
  Custom: { role: 'member', sections: [] },
};

type View = 'list' | 'edit';

const SCOPE_LABELS: Record<string, string> = {
  github_repo: 'GitHub Repo',
  gmail: 'Gmail',
  outlook: 'Outlook',
  platform_ops: 'Platform Ops',
  mailshake: 'Mailshake',
  signnow: 'SignNow',
  supabase: 'Supabase',
  hostinger: 'Hostinger',
  enrichment_apis: 'Enrichment APIs',
};

function AgentToolPermissionsPanel() {
  const [agents, setAgents] = useState<string[]>([]);
  const [scopes, setScopes] = useState<string[]>([]);
  const [perms, setPerms] = useState<Record<string, string[]>>({});
  const [storage, setStorage] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setErr('');
    try {
      const res = await fetch('/api/office/agent-permissions', { credentials: 'same-origin', cache: 'no-store' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Unable to load agent permissions.');
      setAgents(body.agents ?? []);
      setScopes(body.scopes ?? []);
      setPerms(body.permissions ?? {});
      setStorage(body.storage ?? '');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to load agent permissions.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = (agent: string, scope: string) => {
    setMsg('');
    setPerms((prev) => {
      const cur = prev[agent] ?? [];
      return { ...prev, [agent]: cur.includes(scope) ? cur.filter((s) => s !== scope) : [...cur, scope] };
    });
  };

  const save = async () => {
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const res = await fetch('/api/office/agent-permissions', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({ permissions: perms }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Unable to save permissions.');
      setPerms(body.permissions ?? perms);
      setStorage(body.storage ?? storage);
      setMsg('Permissions saved.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to save permissions.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="glass-panel p-4">
      <div className="flex items-center justify-between mb-3 gap-3">
        <div>
          <h3 className="text-xs font-mono font-bold uppercase tracking-widest text-ink">Agent Tool Permissions</h3>
          <p className="text-[9px] text-ink-muted font-mono mt-1">
            Default is no access. Write actions always require your approval in chat.
            {storage ? ` Storage: ${storage === 'supabase' ? 'Supabase' : 'server file / memory (run supabase_agent_permissions.sql for persistence)'}.` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={save}
          disabled={busy}
          className="px-3 py-2 bg-gold-500 hover:bg-gold-400 text-surface font-mono font-bold text-[11px] uppercase tracking-tighter rounded-lg disabled:opacity-50 shrink-0"
        >
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
      {err && <p className="text-[10px] text-danger font-mono mb-2">{err}</p>}
      {msg && <p className="text-[10px] text-success font-mono mb-2">{msg}</p>}
      <div
        tabIndex={0}
        role="region"
        aria-label="Agent Tool Permissions Matrix"
        className="overflow-x-auto rounded-lg border border-border"
      >
        <table className="w-full text-left border-separate border-spacing-0 min-w-[820px]">
          <thead className="bg-surface-elev">
            <tr>
              <th className="sticky left-0 z-10 bg-surface-elev text-[9px] text-ink-secondary font-mono uppercase tracking-widest py-2.5 px-3 border-b border-border">
                Agent ({agents.length})
              </th>
              {scopes.map((s) => (
                <th key={s} className="text-[9px] text-ink-secondary font-mono uppercase tracking-wider py-2.5 px-2 text-center border-b border-border whitespace-nowrap">
                  {SCOPE_LABELS[s] ?? s}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {agents.map((agent) => (
              <tr key={agent} className="hover:bg-surface-elev-2/40 transition-colors">
                <th className="sticky left-0 z-10 bg-surface-elev-2 py-2.5 px-3 text-[11px] text-ink font-mono font-semibold border-b border-border whitespace-nowrap">
                  {agent}
                </th>
                {scopes.map((s) => (
                  <td key={s} className="py-2.5 px-2 text-center border-b border-border">
                    <input
                      type="checkbox"
                      checked={(perms[agent] ?? []).includes(s)}
                      onChange={() => toggle(agent, s)}
                      aria-label={`${agent} ${SCOPE_LABELS[s] ?? s}`}
                      className="w-3.5 h-3.5 accent-gold-400 cursor-pointer"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
interface TeamPresenceUser {
  userId: string;
  email: string;
  name: string;
  role: string;
  activeSection: string;
  lastAction: string;
  lastSeenAt: string;
  online: boolean;
  isSharingScreen: boolean;
}

interface TeamActivityItem {
  id: string;
  userId: string;
  name: string;
  email: string;
  section: string;
  action: string;
  timestamp: string;
}

function LiveTeamActivityPanel() {
  const [presenceUsers, setPresenceUsers] = useState<TeamPresenceUser[]>([]);
  const [log, setLog] = useState<TeamActivityItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [viewingUser, setViewingUser] = useState<{ userId: string; name: string } | null>(null);
  const [frameUrl, setFrameUrl] = useState<string>('');
  const [frameUpdated, setFrameUpdated] = useState<string>('');
  const [frameError, setFrameError] = useState<string>('');

  const loadActivity = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/team-activity', { credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) return;
      const body = await res.json();
      setPresenceUsers(Array.isArray(body.users) ? body.users : []);
      setLog(Array.isArray(body.log) ? body.log : []);
    } catch {
      // Ignore transient poll errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadActivity();
    const timer = setInterval(() => { void loadActivity(); }, 8000);
    return () => clearInterval(timer);
  }, [loadActivity]);

  useEffect(() => {
    if (!viewingUser) {
      setFrameUrl('');
      setFrameError('');
      return;
    }
    let active = true;
    const pollFrame = async () => {
      try {
        const res = await fetch(`/api/admin/screen-share/${encodeURIComponent(viewingUser.userId)}`, {
          credentials: 'same-origin',
          cache: 'no-store',
        });
        if (!res.ok) {
          if (active) setFrameError('Screen sharing stopped or expired.');
          return;
        }
        const data = await res.json();
        if (active) {
          setFrameUrl(String(data.dataUrl || ''));
          setFrameUpdated(String(data.updatedAt || ''));
          setFrameError('');
        }
      } catch {
        if (active) setFrameError('Unable to fetch screen frame.');
      }
    };
    void pollFrame();
    const timer = setInterval(() => { void pollFrame(); }, 1800);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [viewingUser]);

  const relativeTime = (iso: string) => {
    const diff = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
    if (diff < 10) return 'just now';
    if (diff < 60) return `${diff}s ago`;
    const mins = Math.floor(diff / 60);
    if (mins < 60) return `${mins}m ago`;
    return `${Math.floor(mins / 60)}h ago`;
  };

  return (
    <div className="glass-panel p-4 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-xs font-mono font-bold uppercase tracking-widest text-ink flex items-center gap-2">
            <Activity className="w-3.5 h-3.5 text-success" />
            Live Team Activity &amp; Consent-Based Support
          </h3>
          <p className="text-[9px] text-ink-secondary font-mono mt-1">
            Tracks online workspace status and in-app actions. Screen viewing is strictly consent-based: users must click &quot;Share Screen&quot; in the top bar.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadActivity()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-surface-elev-2/50 text-[10px] font-mono text-ink-secondary hover:border-border-hover hover:text-ink cursor-pointer"
        >
          <RefreshCw className={cn('w-3 h-3', loading && 'animate-spin')} /> Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-border bg-surface/50 p-3 space-y-2">
          <div className="text-[9px] font-mono uppercase tracking-widest text-ink-secondary">
            Active Sessions ({presenceUsers.filter((u) => u.online).length} online)
          </div>
          {presenceUsers.length === 0 ? (
            <p className="text-[10px] text-ink-muted font-mono italic py-3">No active session pings yet.</p>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto custom-scrollbar pr-1">
              {presenceUsers.map((u) => (
                <div key={u.userId} className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-surface-elev-2/40 border border-border">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={cn('w-2 h-2 rounded-full shrink-0', u.online ? 'bg-success' : 'bg-ink-muted')} />
                      <span className="text-[11px] font-mono font-bold text-ink truncate">{u.name}</span>
                      <span className="px-1.5 py-0.5 rounded bg-surface-elev-2 border border-border text-[8px] font-mono uppercase text-gold-300">
                        {u.activeSection}
                      </span>
                    </div>
                    <div className="text-[9px] text-ink-secondary font-mono mt-0.5 truncate">
                      {u.lastAction} · {relativeTime(u.lastSeenAt)}
                    </div>
                  </div>
                  {u.isSharingScreen && (
                    <button
                      type="button"
                      onClick={() => setViewingUser({ userId: u.userId, name: u.name })}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-success/20 border border-success/40 text-success text-[9px] font-mono font-bold uppercase shrink-0 hover:bg-success/30 cursor-pointer"
                    >
                      <Monitor className="w-3 h-3" /> View Screen
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border bg-surface/50 p-3 space-y-2">
          <div className="text-[9px] font-mono uppercase tracking-widest text-ink-secondary">
            Recent Audit Log ({log.length})
          </div>
          {log.length === 0 ? (
            <p className="text-[10px] text-ink-muted font-mono italic py-3">No recent activity recorded yet.</p>
          ) : (
            <div className="space-y-1.5 max-h-56 overflow-y-auto custom-scrollbar pr-1">
              {log.slice(0, 20).map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-2 text-[10px] font-mono py-1.5 border-b border-border last:border-0">
                  <div className="min-w-0">
                    <span className="text-gold-300 font-semibold">{item.name}</span>{' '}
                    <span className="text-ink-secondary">{item.action}</span>
                  </div>
                  <span className="text-[9px] text-ink-muted shrink-0">{relativeTime(item.timestamp)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {viewingUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-surface/85 backdrop-blur-sm p-4"
          onClick={() => setViewingUser(null)}
        >
          <div
            className="w-full max-w-4xl rounded-2xl border border-success/30 bg-surface-elev p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-success animate-pulse" />
                <h4 className="text-sm font-mono font-bold text-ink">
                  {viewingUser.name} — Live Shared Screen (Consent-Based)
                </h4>
                {frameUpdated && (
                  <span className="text-[9px] font-mono text-ink-secondary">Updated {relativeTime(frameUpdated)}</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setViewingUser(null)}
                className="p-1.5 rounded-lg border border-border text-ink-secondary hover:text-ink hover:bg-surface-elev-2"
                aria-label="Close live screen view"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {frameError ? (
              <div className="py-16 text-center text-xs font-mono text-warning">{frameError}</div>
            ) : frameUrl ? (
              <img
                src={frameUrl}
                alt={`Shared screen from ${viewingUser.name}`}
                className="w-full max-h-[70vh] object-contain rounded-xl border border-border bg-surface"
              />
            ) : (
              <div className="py-16 text-center text-xs font-mono text-ink-secondary">Waiting for live frame…</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function SuperAdmin(_props: { role?: string | null; allowedSections?: string[] }) {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [view, setView] = useState<View>('list');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [preset, setPreset] = useState<'Super Admin' | 'Ops Manager' | 'LeadGen' | 'Show Locator' | 'Pricing Analyst' | 'Sales' | 'Viewer' | 'Custom'>('Viewer');
  const [selectedSections, setSelectedSections] = useState<string[]>([]);
  const [isActive, setIsActive] = useState(true);
  const [password, setPassword] = useState('');
  const emailInputRef = useRef<HTMLInputElement | null>(null);

  const activePreset = ROLE_PRESETS[preset];

  const handlePresetChange = (value: string) => {
    setPreset(value as any);
    setSelectedSections(ROLE_PRESETS[value]?.sections ?? []);
    setFormError('');
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/users', { credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) {
        if (res.status === 401) throw new Error('Session expired. Sign in again.');
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Unable to load users.');
      }
      const data = await res.json();
      setUsers(Array.isArray(data.users) ? data.users : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load users.');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError('');
    if (!email.includes('@')) {
      setFormError('Provide a valid email.');
      return;
    }
    const payload: Record<string, unknown> = {
      email: email.toLowerCase().trim(),
      name: name.trim(),
      role: activePreset.role,
      permissions: { allowed_sections: selectedSections },
      is_active: isActive,
      password,
    };
    setSaving(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Unable to create user.');
      }
      const body = await res.json();
      setUsers([(body.user as AdminUser), ...users]);
      resetForm();
      setView('list');
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Failed to create user.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError('');
    if (!editingId) return;
    if (password && password.length < 8) {
      setFormError('Password must be at least 8 characters.');
      return;
    }
    const payload: Record<string, unknown> = {
      name: name.trim(),
      role: activePreset.role,
      permissions: { allowed_sections: selectedSections },
      is_active: isActive,
      password,
    };
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/users/${editingId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Unable to update user.');
      }
      const body = await res.json();
      setUsers(users.map((u) => (u.id === editingId ? (body.user as AdminUser) : u)));
      resetForm();
      setEditingId(null);
      setView('list');
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Failed to update user.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this user?')) return;
    try {
      const res = await fetch(`/api/admin/users/${id}`, {
        method: 'DELETE',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!res.ok) throw new Error('Unable to delete user.');
      setUsers(users.filter((u) => u.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete user.');
    }
  };

  const handleToggleActive = async (user: AdminUser) => {
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({ is_active: !user.is_active }),
      });
      if (!res.ok) throw new Error('Unable to toggle user.');
      setUsers(users.map((u) => (u.id === user.id ? { ...u, is_active: !u.is_active } : u)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update user.');
    }
  };

  const handleRevokeSession = async (id: string) => {
    setError('');
    if (!window.confirm('Revoke this user\'s active session? They will be signed out immediately and must sign in again.')) return;
    setRevokingId(id);
    try {
      const res = await fetch(`/api/office/users/${id}/revoke-session`, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Unable to revoke session.');
      }
      await res.json();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to revoke session.');
    } finally {
      setRevokingId(null);
    }
  };

  const resetForm = () => {
    setEmail('');
    setName('');
    setPreset('Viewer');
    setSelectedSections([]);
    setIsActive(true);
    setPassword('');
    setFormError('');
    setEditingId(null);
    setView('list');
  };

  const editUser = (user: AdminUser) => {
    setEditingId(user.id);
    setEmail(user.email);
    setName(user.name);
    setIsActive(user.is_active);
    setPassword('');
    const allowed = (user.permissions as Record<string, unknown>)?.allowed_sections as string[] | undefined;
    const sections = Array.isArray(allowed) ? allowed : [];
    const presetKey = Object.entries(ROLE_PRESETS).find(([, p]) => p.role === user.role && p.sections.length === sections.length && sections.every((s) => p.sections.includes(s)))?.[0];
    setPreset((presetKey ?? 'Custom') as any);
    setSelectedSections(sections);
    setView('edit');
    setFormError('');
  };

  const cancelEdit = () => {
    resetForm();
    setView('list');
  };

  const hasSuperAdmin = users.some((u) => u.role === 'super_admin' && u.is_active);
  const activeUsers = users.filter((u) => u.is_active);

  const canRevoke = (user: AdminUser) => !(user.role === 'super_admin' && !hasSuperAdmin);

  const disabledActions = view === 'edit' && editingId && users.find((u) => u.id === editingId)?.role === 'super_admin' && !hasSuperAdmin;

  return (
    <div className="space-y-6">
      <header className="glass-panel p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-light text-ink tracking-tight flex items-center gap-3">
              <Shield className="w-5 h-5 text-section-admin" />
              Super Admin
            </h2>
            <p className="text-[10px] text-ink-muted mt-1 uppercase tracking-widest font-mono">
              User management &amp; role-based section access
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                resetForm();
                setTimeout(() => emailInputRef.current?.focus(), 0);
              }}
              onMouseDown={(e) => e.preventDefault()}
              className="inline-flex items-center px-4 py-2.5 text-[11px] font-mono font-bold uppercase tracking-tighter bg-gold-500/20 border border-gold-400/40 rounded-xl hover:bg-gold-500/30 text-gold-300 transition-colors shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 mr-1.5" /> Add User
            </button>
          </div>
        </div>
      </header>

      {error && (
        <div className="glass-card p-3 rounded-lg border border-danger/25 bg-danger/10">
          <p className="text-[11px] text-danger font-mono">{error}</p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* User list */}
        <div className="lg:col-span-7 space-y-3">
          <div className="glass-panel p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-mono font-bold uppercase tracking-widest text-ink">
                Users ({activeUsers.length} active / {users.length} total)
              </h3>
              {loading && <span className="text-[10px] text-gold-400 animate-pulse">loading…</span>}
            </div>
            {users.length === 0 && !loading && (
              <div className="h-24 flex flex-col items-center justify-center text-center">
                <Users className="w-8 h-8 text-ink-muted mb-2" />
                <p className="text-[10px] text-ink-muted font-mono uppercase tracking-widest">No users found</p>
              </div>
            )}
            <div className="overflow-y-auto max-h-[60vh]">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-[9px] text-ink-secondary font-mono uppercase tracking-widest pb-2">User</th>
                    <th className="text-[9px] text-ink-secondary font-mono uppercase tracking-widest pb-2">Role</th>
                    <th className="text-[9px] text-ink-secondary font-mono uppercase tracking-widest pb-2">Status</th>
                    <th className="text-[9px] text-ink-secondary font-mono uppercase tracking-widest pb-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((user) => (
                    <tr key={user.id} className="border-b border-border hover:bg-surface-elev-2/50 transition-colors">
                      <td className="py-2 text-[11px] text-ink font-mono truncate max-w-[140px]">
                        {user.name}
                      </td>
                      <td className="py-2 text-[10px] font-mono">
                        <span
                          className={cn(
                            'inline-block px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-tighter',
                            user.role === 'super_admin'
                              ? 'bg-gold-500/15 border border-gold-500/30 text-gold-400'
                              : 'bg-surface-elev-2/60 border border-border text-ink-secondary',
                          )}
                        >
                          {user.role}
                        </span>
                      </td>
                      <td className="py-2 text-[10px] font-mono">
                        <span
                          className={cn(
                            'inline-block px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-tighter',
                            user.is_active
                              ? 'bg-success/15 border border-success/30 text-success'
                              : 'bg-danger/15 border border-danger/30 text-danger',
                          )}
                        >
                          {user.is_active ? 'active' : 'inactive'}
                        </span>
                      </td>
                      <td className="py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {!disabledActions && (
                            <button
                              onClick={() => editUser(user)}
                              className="p-1.5 text-ink-secondary hover:text-gold-400 transition-colors"
                              title="Edit"
                            >
                              <Edit className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            onClick={() => handleToggleActive(user)}
                            className="p-1.5 text-ink-secondary hover:text-ink transition-colors"
                            title={user.is_active ? 'Deactivate' : 'Activate'}
                          >
                            {user.is_active ? (
                              <span className="w-3 h-3 bg-danger/70 rounded-full" />
                            ) : (
                              <span className="w-3 h-3 bg-success/70 rounded-full" />
                            )}
                          </button>
                          {canRevoke(user) && (
                            <button
                              onClick={() => handleRevokeSession(user.id)}
                              disabled={revokingId === user.id}
                              className="p-1.5 text-ink-secondary hover:text-danger transition-colors"
                              title="Revoke Session"
                            >
                              <LogOut className="w-3 h-3" />
                            </button>
                          )}
                          {user.role !== 'super_admin' && (
                            <button
                              onClick={() => handleDelete(user.id)}
                              className="p-1.5 text-ink-secondary hover:text-danger transition-colors"
                              title="Delete"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Form panel */}
        <div className="lg:col-span-5 space-y-3">
          <div className="glass-panel p-4">
            <h3 className="text-xs font-mono font-bold uppercase tracking-widest text-ink mb-3">
              {editingId ? 'Edit User' : 'Create User'}
            </h3>
            <form onSubmit={editingId ? handleUpdate : handleSubmit} className="space-y-3">
              <div className="space-y-2">
                <label className="block text-[9px] text-ink-secondary font-mono uppercase tracking-widest">Email</label>
                <input
                  ref={emailInputRef}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-surface/60 border border-border rounded-lg text-[11px] text-ink font-mono placeholder:text-ink-muted focus:outline-none focus:border-border-hover"
                  placeholder="name@company.com"
                />
              </div>
              <div className="space-y-2">
                <label className="block text-[9px] text-ink-secondary font-mono uppercase tracking-widest">Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 bg-surface/60 border border-border rounded-lg text-[11px] text-ink font-mono placeholder:text-ink-muted focus:outline-none focus:border-border-hover"
                  placeholder="Full name"
                />
              </div>
              <div className="space-y-2">
                <label className="block text-[9px] text-ink-secondary font-mono uppercase tracking-widest">Role preset</label>
                <select
                  value={preset}
                  onChange={(e) => handlePresetChange(e.target.value)}
                  className="w-full px-3 py-2 bg-surface/60 border border-border rounded-lg text-[11px] text-ink font-mono focus:outline-none focus:border-border-hover"
                >
                  {Object.keys(ROLE_PRESETS).map((key) => (
                    <option key={key} value={key}>
                      {key}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <label className="block text-[9px] text-ink-secondary font-mono uppercase tracking-widest">Allowed sections</label>
                <div className="grid grid-cols-2 gap-2">
                  {SECTIONS.map((section) => (
                    <label key={section.id} className="flex items-center gap-2 p-2 bg-surface/60 border border-border rounded-lg cursor-pointer hover:border-border-strong transition-colors">
                      <input
                        type="checkbox"
                        checked={selectedSections.includes(section.id)}
                        onChange={() => {
                          const next = selectedSections.includes(section.id)
                            ? selectedSections.filter((s) => s !== section.id)
                            : [...selectedSections, section.id];
                          setSelectedSections(next);
                          if (preset !== 'Custom') setPreset('Custom');
                        }}
                        className="w-3 h-3 bg-surface/80 border border-border-strong rounded text-gold-400 focus:ring-gold-500 accent-gold-400"
                      />
                      <span className="text-[10px] text-ink font-mono">{section.label}</span>
                    </label>
                  ))}
                </div>
              </div>
              {editingId ? (
                <div className="space-y-2">
                  <label className="block text-[9px] text-ink-secondary font-mono uppercase tracking-widest">Reset Password</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3 py-2 bg-surface/60 border border-border rounded-lg text-[11px] text-ink font-mono placeholder:text-ink-muted focus:outline-none focus:border-border-hover"
                    placeholder="Leave blank to keep current password"
                  />
                  <p className="text-[9px] text-ink-muted font-mono">Leave blank to keep the current password.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  <label className="block text-[9px] text-ink-secondary font-mono uppercase tracking-widest">Password (min 8)</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3 py-2 bg-surface/60 border border-border rounded-lg text-[11px] text-ink font-mono placeholder:text-ink-muted focus:outline-none focus:border-border-hover"
                    placeholder="••••••••"
                  />
                </div>
              )}
              <div className="flex items-center gap-2 pt-2 border-t border-border">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={() => setIsActive(!isActive)}
                  className="w-3 h-3 bg-surface/80 border border-border-strong rounded text-gold-400 focus:ring-gold-500 accent-gold-400"
                />
                <label className="text-[10px] text-ink font-mono cursor-pointer">Active</label>
              </div>
              {formError && (
                <p className="text-[10px] text-danger font-mono">{formError}</p>
              )}
              <div className="flex gap-2 mt-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-2.5 bg-gold-500 hover:bg-gold-400 text-surface font-mono font-bold text-[11px] uppercase tracking-tighter rounded-lg disabled:opacity-50 transition-colors shrink-0"
                >
                  {saving ? (editingId ? 'Saving…' : 'Creating…') : editingId ? 'Save Changes' : 'Create User'}
                </button>
                <button
                  type="button"
                  onClick={cancelEdit}
                  disabled={saving}
                  className="px-3 py-2.5 bg-surface-elev-2/50 border border-border text-[11px] font-mono font-bold uppercase tracking-tighter text-ink rounded-lg disabled:opacity-50 hover:bg-surface-elev-2 transition-colors shrink-0"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>

          <div className="glass-card p-3 rounded-lg">
            <h4 className="text-[9px] text-ink-secondary font-mono uppercase tracking-widest mb-2">Role presets</h4>
            <div className="space-y-1">
              {Object.entries(ROLE_PRESETS).map(([key, value]) => (
                <div key={key} className="flex justify-between items-center p-1.5 bg-surface-elev-2/40 rounded text-[9px]">
                  <span className="text-ink font-mono">{key}</span>
                  <span className="text-ink-muted font-mono">{value.sections.length} sections</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <LiveTeamActivityPanel />

      <AgentToolPermissionsPanel />
    </div>
  );
}
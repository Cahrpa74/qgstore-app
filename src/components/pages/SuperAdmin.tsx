import { useCallback, useEffect, useMemo, useState } from 'react';
import { Shield, Users, Settings, Activity } from 'lucide-react';
import { cn } from '../../lib/utils';

interface AgentState {
  agent_name: string;
  status: string;
  current_task: string;
  updated_at: string;
}

export default function SuperAdmin() {
  const [agents, setAgents] = useState<AgentState[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadAgents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/office/agents');
      if (!res.ok) throw new Error('Failed to load agents');
      const data = await res.json();
      setAgents(Array.isArray(data) ? data : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAgents();
  }, [loadAgents]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    agents.forEach((a) => {
      counts[a.status] = (counts[a.status] || 0) + 1;
    });
    return counts;
  }, [agents]);

  return (
    <div className="space-y-6">
      <div className="glass-panel p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-light text-white tracking-tight flex items-center gap-3">
              <Shield className="w-5 h-5 text-gold-400" />
              Super Admin
            </h2>
            <p className="text-[10px] text-slate-500 mt-1 uppercase tracking-widest font-mono">
              Office command center &amp; agent registry
            </p>
          </div>
          <div className="flex gap-2">
            <NavStat label="Total" value={agents.length} color="cyan" />
            <NavStat
              label="Working"
              value={statusCounts['working'] || 0}
              color="emerald"
            />
            <NavStat label="Idle" value={statusCounts['idle'] || 0} color="slate" />
          </div>
        </div>
      </div>
    </div>
  );
}

function NavStat({ label, value, color }: { label: string; value: number; color: string }) {
  const bg = color === 'cyan' ? 'rgba(34,211,238,0.15)' : color === 'emerald' ? 'rgba(16,185,129,0.15)' : 'rgba(143,165,164,0.15)';
  const text = color === 'cyan' ? '#22d3ee' : color === 'emerald' ? '#10b981' : '#8fa5a4';
  return (
    <div className="flex flex-col items-center gap-1 p-2 rounded-lg" style={{ background: bg }}>
      <div className="w-6 h-6 rounded-full flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.3)' }}>
        <span className="text-[9px] font-bold">{String(value).charAt(0)}</span>
      </div>
      <p className="text-[9px] font-mono font-bold uppercase tracking-tighter" style={{ color: text }}>
        {value}
      </p>
      <p className="text-[8px] text-slate-500 uppercase tracking-widest">{label}</p>
    </div>
  );
}

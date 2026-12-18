import React, { useMemo } from 'react';
import {
  LayoutDashboard,
  Radar,
  Briefcase,
  DollarSign,
  Users,
  Shield,
  ChevronRight,
  ChevronLeft,
  Activity,
} from 'lucide-react';
import { cn } from '../lib/utils';

type SectionId =
  | 'digitaloffice'
  | 'leadgen'
  | 'showops'
  | 'pricing'
  | 'agents'
  | 'superadmin';

interface Section {
  id: SectionId;
  label: string;
  icon: React.ElementType;
}

const SECTIONS: Section[] = [
  { id: 'digitaloffice', label: 'Digital Office', icon: LayoutDashboard },
  { id: 'leadgen', label: 'Radar & LeadGen', icon: Radar },
  { id: 'showops', label: 'Show Operations', icon: Briefcase },
  { id: 'pricing', label: 'Pricing & Rates', icon: DollarSign },
  { id: 'agents', label: 'Agents & Skills', icon: Users },
  { id: 'superadmin', label: 'Super Admin', icon: Shield },
];

interface SidebarProps {
  active: SectionId;
  onSelect: (id: SectionId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  role?: string | null;
  allowedSections: SectionId[];
}

export default function Sidebar({
  active,
  onSelect,
  collapsed,
  onToggleCollapse,
  role,
  allowedSections,
}: SidebarProps) {
  const visibleSections = useMemo(() => {
    if (role === 'super_admin') return SECTIONS;
    return SECTIONS.filter((section) => allowedSections.includes(section.id));
  }, [role, allowedSections]);

  return (
    <aside
      className={cn(
        'fixed inset-y-0 left-0 z-40 flex flex-col transition-all duration-300 shrink-0',
        collapsed ? 'w-16' : 'w-72',
      )}
    >
      <div className="flex items-center justify-between h-20 px-6 border-b border-white/5 bg-[#0a0800]/40 backdrop-blur shrink-0">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 bg-gradient-to-br from-gold-400 to-amber-600 rounded-xl flex items-center justify-center shadow-[0_0_15px_rgba(212,175,55,0.3)]">
            <Activity className="w-4.5 h-4.5 text-white" />
          </div>
          {!collapsed && (
            <span className="text-xs font-bold text-white uppercase tracking-widest leading-none">QGStore</span>
          )}
        </div>
        <button
          onClick={onToggleCollapse}
          className="p-2 text-slate-400 hover:text-white transition-colors rounded hover:bg-white/5 shrink-0"
          aria-label="Collapse sidebar"
        >
          {collapsed ? (
            <ChevronRight className="w-4 h-4" />
          ) : (
            <ChevronLeft className="w-4 h-4" />
          )}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1 min-w-0">
        {visibleSections.map((section) => {
          const isActive = active === section.id;
          const Icon = section.icon;
          return (
            <button
              key={section.id}
              onClick={() => onSelect(section.id)}
              className={cn(
                'flex items-center gap-3 px-4 py-3 rounded-xl text-[11px] font-mono font-bold uppercase tracking-tighter transition-all duration-200 min-w-0',
                isActive
                  ? 'bg-gold-500/10 border border-gold-500/20 text-gold-400 shadow-[0_0_15px_rgba(212,175,55,0.15)]'
                  : 'text-slate-400 hover:bg-white/5 hover:text-white hover:border-white/10 border border-transparent',
              )}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {!collapsed && (
                <span className="min-w-0 truncate">{section.label}</span>
              )}
              {isActive && !collapsed && (
                <span className="ml-auto shrink-0 w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_#10b981]" />
              )}
            </button>
          );
        })}
        {role !== 'super_admin' && visibleSections.length === 0 && (
          <div className="px-4 py-3 text-[10px] text-slate-500 font-mono uppercase tracking-widest">
            No sections assigned
          </div>
        )}
      </nav>
    </aside>
  );
}

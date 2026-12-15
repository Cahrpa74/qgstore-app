import React from 'react';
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
}

export default function Sidebar({ active, onSelect, collapsed, onToggleCollapse }: SidebarProps) {
  return (
    <aside
      className={cn(
        'fixed inset-y-0 left-0 z-40 flex flex-col transition-all duration-300',
        collapsed ? 'w-16' : 'w-64',
      )}
    >
      <div className="flex items-center justify-between h-16 px-4 border-b border-white/5 bg-[#0a0800]/40 backdrop-blur">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 bg-gradient-to-br from-gold-400 to-amber-600 rounded flex items-center justify-center">
            <Activity className="w-4 h-4 text-white" />
          </div>
          {!collapsed && (
            <span className="text-xs font-bold text-white uppercase tracking-widest">QGStore</span>
          )}
        </div>
        <button
          onClick={onToggleCollapse}
          className="p-1 text-slate-400 hover:text-white transition-colors"
          aria-label="Collapse sidebar"
        >
          {collapsed ? (
            <ChevronRight className="w-4 h-4" />
          ) : (
            <ChevronLeft className="w-4 h-4" />
          )}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-1">
        {SECTIONS.map((section) => {
          const isActive = active === section.id;
          const Icon = section.icon;
          return (
            <button
              key={section.id}
              onClick={() => onSelect(section.id)}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-[10px] font-mono font-bold uppercase tracking-tighter transition-all duration-200',
                isActive
                  ? 'bg-gold-500/10 border border-gold-500/20 text-gold-400 shadow-[0_0_15px_rgba(212,175,55,0.15)]'
                  : 'text-slate-400 hover:bg-white/5 hover:text-white hover:border-white/10 border border-transparent',
              )}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {!collapsed && <span>{section.label}</span>}
              {isActive && !collapsed && (
                <span className="ml-auto w-1.5 h-1.5 rounded-full bg-emerald-500" />
              )}
            </button>
          );
        })}
      </nav>
    </aside>
  );
}

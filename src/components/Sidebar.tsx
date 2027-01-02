import React, { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Radar,
  Briefcase,
  DollarSign,
  Users,
  Shield,
  PanelLeftClose,
  ExternalLink,
} from 'lucide-react';
import { motion, MotionConfig } from 'motion/react';
import { cn } from '../lib/utils';
import { SPRING, listVariants, itemVariants } from '../lib/motion';
import AnimatedNumber from './AnimatedNumber';

export type SectionId =
  | 'digitaloffice'
  | 'leadgen'
  | 'showops'
  | 'pricing'
  | 'agents'
  | 'superadmin';

interface SectionItem {
  id: SectionId;
  label: string;
  subtitle: string;
  subdomain: string;
  group: 'workspace' | 'operations' | 'control';
  icon: React.ElementType;
  iconColor: string;
  activeBg: string;
  activeBorder: string;
  activeBar: string;
  dotColor: string;
}

const SECTIONS: SectionItem[] = [
  {
    id: 'digitaloffice',
    label: 'Digital Office',
    subtitle: '2D / 3D Villa Floor',
    subdomain: 'office',
    group: 'workspace',
    icon: LayoutDashboard,
    iconColor: 'text-amber-400',
    activeBg: 'bg-amber-500/15',
    activeBorder: 'border-amber-400/40',
    activeBar: 'bg-amber-400',
    dotColor: 'bg-amber-400 shadow-[0_0_8px_#fbbf24]',
  },
  {
    id: 'leadgen',
    label: 'Radar & LeadGen',
    subtitle: 'Waterfall & Speaker Mode',
    subdomain: 'radar',
    group: 'workspace',
    icon: Radar,
    iconColor: 'text-cyan-400',
    activeBg: 'bg-cyan-500/15',
    activeBorder: 'border-cyan-400/40',
    activeBar: 'bg-cyan-400',
    dotColor: 'bg-cyan-400 shadow-[0_0_8px_#22d3ee]',
  },
  {
    id: 'showops',
    label: 'Show Operations',
    subtitle: 'Trade-Show Pipeline',
    subdomain: 'ops',
    group: 'operations',
    icon: Briefcase,
    iconColor: 'text-emerald-400',
    activeBg: 'bg-emerald-500/15',
    activeBorder: 'border-emerald-400/40',
    activeBar: 'bg-emerald-400',
    dotColor: 'bg-emerald-400 shadow-[0_0_8px_#34d399]',
  },
  {
    id: 'pricing',
    label: 'Pricing & Rates',
    subtitle: 'Con vs Direct & TBO',
    subdomain: 'pricing',
    group: 'operations',
    icon: DollarSign,
    iconColor: 'text-violet-400',
    activeBg: 'bg-violet-500/15',
    activeBorder: 'border-violet-400/40',
    activeBar: 'bg-violet-400',
    dotColor: 'bg-violet-400 shadow-[0_0_8px_#a78bfa]',
  },
  {
    id: 'agents',
    label: 'Agents & Skills',
    subtitle: '1-on-1 Agent Chat Hub',
    subdomain: 'agents',
    group: 'control',
    icon: Users,
    iconColor: 'text-sky-400',
    activeBg: 'bg-sky-500/15',
    activeBorder: 'border-sky-400/40',
    activeBar: 'bg-sky-400',
    dotColor: 'bg-sky-400 shadow-[0_0_8px_#38bdf8]',
  },
  {
    id: 'superadmin',
    label: 'Super Admin',
    subtitle: 'Team & RBAC Access',
    subdomain: 'admin',
    group: 'control',
    icon: Shield,
    iconColor: 'text-rose-400',
    activeBg: 'bg-rose-500/15',
    activeBorder: 'border-rose-400/40',
    activeBar: 'bg-rose-400',
    dotColor: 'bg-rose-400 shadow-[0_0_8px_#fb7185]',
  },
];

const GROUPS: Array<{ id: SectionItem['group']; label: string; accent: string }> = [
  { id: 'workspace', label: 'Workspace', accent: 'text-amber-400/90' },
  { id: 'operations', label: 'Operations', accent: 'text-emerald-400/90' },
  { id: 'control', label: 'AI & Control', accent: 'text-sky-400/90' },
];

interface SidebarProps {
  active: SectionId;
  onSelect: (id: SectionId) => void;
  open: boolean;
  onToggle: () => void;
  role?: string | null;
  allowedSections: SectionId[];
}

export default function Sidebar({
  active,
  onSelect,
  open,
  onToggle,
  role,
  allowedSections,
}: SidebarProps) {
  const [showOpsVisible, setShowOpsVisible] = useState(true);

  const isProduction = useMemo(() => {
    const host = window.location.hostname.toLowerCase();
    return host === 'qgstore.shop' || host === 'www.qgstore.shop' || host.endsWith('.qgstore.shop');
  }, []);

  const PATH_TO_SUBDOMAIN: Record<string, string> = {
    digitaloffice: 'office',
    leadgen: 'radar',
    showops: 'ops',
    pricing: 'pricing',
    agents: 'agents',
    superadmin: 'admin',
  };

  const currentSubdomain = useMemo(() => {
    const pathname = window.location.pathname.replace(/^\/+/, '').replace(/\/+$/, '');
    return PATH_TO_SUBDOMAIN[pathname] ?? '';
  }, []);

  const openSectionInNewTab = (section: SectionItem) => {
    const targetUrl = isProduction
      ? `https://qgstore.shop/${section.subdomain}`
      : window.location.href;
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
  };

  const handleSectionSelect = (section: SectionItem, event?: React.MouseEvent) => {
    if (event?.ctrlKey || event?.metaKey || event?.shiftKey) {
      openSectionInNewTab(section);
      return;
    }
    // SPA Keep-Alive navigation: preserves running Agent chats, LeadGen batches,
    // and Live Screen sessions across module switches instead of reloading the page.
    if (isProduction) {
      const nextPath = `/${section.subdomain}`;
      if (window.location.pathname !== nextPath) {
        window.history.pushState({ section: section.id }, '', nextPath);
      }
    }
    onSelect(section.id);
  };

  const visibleSections = useMemo(() => {
    let permitted: SectionItem[];
    if (role === 'super_admin') {
      permitted = SECTIONS;
    } else {
      permitted = SECTIONS.filter(
        (section) => section.id !== 'superadmin' && allowedSections.includes(section.id),
      );
    }
    if (!showOpsVisible) {
      permitted = permitted.filter((section) => section.id !== 'showops');
    }
    return permitted;
  }, [role, allowedSections, showOpsVisible]);

  const groupedSections = useMemo(
    () =>
      GROUPS.map((group) => ({
        ...group,
        items: visibleSections.filter((s) => s.group === group.id),
      })).filter((g) => g.items.length > 0),
    [visibleSections],
  );

  return (
    <MotionConfig reducedMotion="user">
      {open && (
        <div
          className="fixed inset-0 top-20 z-30 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={onToggle}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Workspace navigation"
        className={cn(
          'fixed top-20 bottom-12 left-0 z-40 w-72 flex flex-col border-r border-slate-400/15 bg-[#09101f]/95 backdrop-blur-2xl shadow-[12px_0_40px_rgba(2,6,23,0.72)] transition-transform duration-300 ease-out',
          open ? 'translate-x-0' : '-translate-x-full pointer-events-none',
        )}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-400/15 bg-gradient-to-r from-teal-500/10 via-amber-500/5 to-transparent">
          <div className="flex flex-col">
            <span className="text-[10px] font-mono font-bold uppercase tracking-[0.22em] text-gold-400">
              Navigation Deck
            </span>
            <span className="text-[10px] text-slate-400 font-mono">
              <AnimatedNumber value={visibleSections.length} /> Active Modules
            </span>
          </div>
          <button
            type="button"
            onClick={onToggle}
            className="p-1.5 rounded-lg border border-white/10 bg-white/5 text-slate-300 hover:text-white hover:border-gold-400/40 hover:bg-gold-500/10 transition-colors"
            title="Hide sidebar"
            aria-label="Hide sidebar"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto custom-scrollbar px-3 py-4 space-y-4">
          {groupedSections.map((group, groupIndex) => (
            <div key={group.id}>
              {groupIndex > 0 && (
                <div className="my-3 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" />
              )}
              <div className="px-3 mb-2 flex items-center justify-between">
                <span className={cn('text-[10px] font-mono font-bold uppercase tracking-[0.2em]', group.accent)}>
                  {group.label}
                </span>
                <span className="h-px flex-1 ml-3 bg-white/10" />
              </div>
              <motion.div
                className="space-y-1.5"
                variants={listVariants}
                initial="hidden"
                animate="show"
              >
                {group.items.map((section) => {
                  const isActive = active === section.id;
                  const Icon = section.icon;
                  return (
                    <motion.button
                      key={section.id}
                      variants={itemVariants}
                      whileHover={{ x: 3 }}
                      whileTap={{ scale: 0.97 }}
                      transition={SPRING.snappy}
                      type="button"
                      onClick={(event) => handleSectionSelect(section, event)}
                      className={cn(
                        'group relative w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left border transition-all duration-200',
                        isActive
                          ? cn(section.activeBorder, 'text-white shadow-lg')
                          : 'bg-white/[0.02] border-transparent text-slate-300 hover:bg-white/[0.06] hover:border-white/10 hover:text-white',
                      )}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="sidebar-active-pill"
                          transition={SPRING.smooth}
                          className={cn('absolute inset-0 rounded-xl', section.activeBg)}
                        />
                      )}
                      <span
                        className={cn(
                          'relative w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border transition-colors',
                          isActive
                            ? 'bg-black/50 border-white/15'
                            : 'bg-black/30 border-white/5 group-hover:border-white/15',
                        )}
                      >
                        <Icon className={cn('w-4 h-4', section.iconColor)} />
                      </span>
                      <div className="relative min-w-0 flex-1">
                        <div className="text-[11px] font-mono font-bold uppercase tracking-wide truncate">
                          {section.label}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">{section.subtitle}</div>
                      </div>
                      <span
                        role="link"
                        tabIndex={0}
                        title={`Open ${section.label} in new tab`}
                        aria-label={`Open ${section.label} in new tab`}
                        onClick={(event) => {
                          event.stopPropagation();
                          openSectionInNewTab(section);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            event.stopPropagation();
                            openSectionInNewTab(section);
                          }
                        }}
                        className="relative p-1 rounded-md text-slate-500 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-gold-300 hover:bg-white/10 transition-all shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </span>
                      {isActive && (
                        <motion.span
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          transition={SPRING.snappy}
                          className={cn('relative w-2 h-2 rounded-full shrink-0', section.dotColor)}
                        />
                      )}
                    </motion.button>
                  );
                })}
              </motion.div>
            </div>
          ))}

          {role !== 'super_admin' && visibleSections.length === 0 && (
            <div className="mx-2 p-4 rounded-xl border border-rose-500/20 bg-rose-500/5 text-[11px] text-rose-300 font-mono">
              No sections assigned to this account. Contact your Super Admin.
            </div>
          )}
        </nav>

        {role === 'super_admin' && (
          <div className="px-4 py-3 border-t border-white/10 bg-black/40">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">
                Show Operations
              </span>
              <button
                type="button"
                onClick={() => setShowOpsVisible((prev) => !prev)}
                className={cn(
                  'inline-flex items-center gap-1.5 px-2 py-1 rounded border text-[10px] font-mono uppercase transition-colors',
                  showOpsVisible
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-white/5 border-white/10 text-slate-500',
                )}
              >
                <span className={cn('w-1.5 h-1.5 rounded-full', showOpsVisible ? 'bg-emerald-400' : 'bg-slate-600')} />
                {showOpsVisible ? 'SHOW' : 'HIDE'}
              </button>
            </div>
            <span className="text-[9px] text-slate-500 font-mono uppercase tracking-tighter ml-1">
              Toggle ops.qgstore.shop module visibility
            </span>
          </div>
        )}
        <div className="px-4 py-3 border-t border-white/10 bg-black/40 flex items-center justify-between text-[10px] font-mono text-slate-400">
          <span className="uppercase tracking-wider">Scope</span>
          <span className="text-gold-400 font-bold">
            {isProduction ? `${currentSubdomain}.qgstore.shop` : 'qgstore.shop'}
          </span>
        </div>
      </aside>
    </MotionConfig>
  );
}

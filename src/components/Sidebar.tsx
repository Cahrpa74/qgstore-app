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
    iconColor: 'text-section-office',
    activeBg: 'bg-section-office/15',
    activeBorder: 'border-section-office/40',
    activeBar: 'bg-section-office',
    dotColor: 'bg-section-office shadow-[0_0_8px_var(--color-section-office)]',
  },
  {
    id: 'leadgen',
    label: 'Radar & LeadGen',
    subtitle: 'Waterfall & Speaker Mode',
    subdomain: 'radar',
    group: 'workspace',
    icon: Radar,
    iconColor: 'text-section-radar',
    activeBg: 'bg-section-radar/15',
    activeBorder: 'border-section-radar/40',
    activeBar: 'bg-section-radar',
    dotColor: 'bg-section-radar shadow-[0_0_8px_var(--color-section-radar)]',
  },
  {
    id: 'showops',
    label: 'Show Operations',
    subtitle: 'Trade-Show Pipeline',
    subdomain: 'ops',
    group: 'operations',
    icon: Briefcase,
    iconColor: 'text-section-ops',
    activeBg: 'bg-section-ops/15',
    activeBorder: 'border-section-ops/40',
    activeBar: 'bg-section-ops',
    dotColor: 'bg-section-ops shadow-[0_0_8px_var(--color-section-ops)]',
  },
  {
    id: 'pricing',
    label: 'Pricing & Rates',
    subtitle: 'Con vs Direct & TBO',
    subdomain: 'pricing',
    group: 'operations',
    icon: DollarSign,
    iconColor: 'text-section-pricing',
    activeBg: 'bg-section-pricing/15',
    activeBorder: 'border-section-pricing/40',
    activeBar: 'bg-section-pricing',
    dotColor: 'bg-section-pricing shadow-[0_0_8px_var(--color-section-pricing)]',
  },
  {
    id: 'agents',
    label: 'Agents & Skills',
    subtitle: '1-on-1 Agent Chat Hub',
    subdomain: 'agents',
    group: 'control',
    icon: Users,
    iconColor: 'text-section-agents',
    activeBg: 'bg-section-agents/15',
    activeBorder: 'border-section-agents/40',
    activeBar: 'bg-section-agents',
    dotColor: 'bg-section-agents shadow-[0_0_8px_var(--color-section-agents)]',
  },
  {
    id: 'superadmin',
    label: 'Super Admin',
    subtitle: 'Team & RBAC Access',
    subdomain: 'admin',
    group: 'control',
    icon: Shield,
    iconColor: 'text-section-admin',
    activeBg: 'bg-section-admin/15',
    activeBorder: 'border-section-admin/40',
    activeBar: 'bg-section-admin',
    dotColor: 'bg-section-admin shadow-[0_0_8px_var(--color-section-admin)]',
  },
];

const GROUPS: Array<{ id: SectionItem['group']; label: string; accent: string }> = [
  { id: 'workspace', label: 'Workspace', accent: 'text-section-office/90' },
  { id: 'operations', label: 'Operations', accent: 'text-section-ops/90' },
  { id: 'control', label: 'AI & Control', accent: 'text-section-agents/90' },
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
          className="fixed inset-0 top-20 z-30 bg-surface/70 backdrop-blur-sm lg:hidden"
          onClick={onToggle}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Workspace navigation"
        className={cn(
          'fixed top-20 bottom-12 left-0 z-40 w-72 flex flex-col border-r border-border-strong bg-surface-elev/95 backdrop-blur-2xl shadow-[12px_0_40px_color-mix(in_srgb,var(--color-surface)_78%,transparent)] transition-transform duration-300 ease-out',
          open ? 'translate-x-0' : '-translate-x-full pointer-events-none',
        )}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-border-strong bg-gradient-to-r from-brand-teal/10 via-brand-gold/5 to-transparent">
          <div className="flex flex-col">
            <span className="text-[10px] font-mono font-bold uppercase tracking-[0.22em] text-gold-400">
              Navigation Deck
            </span>
            <span className="text-[10px] text-ink-secondary font-mono">
              <AnimatedNumber value={visibleSections.length} /> Active Modules
            </span>
          </div>
          <button
            type="button"
            onClick={onToggle}
            className="p-1.5 rounded-lg border border-border bg-surface-elev-2/60 text-ink-secondary hover:text-ink hover:border-border-hover hover:bg-gold-400/10 transition-colors"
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
                <div className="my-3 h-px bg-gradient-to-r from-transparent via-border-strong to-transparent" />
              )}
              <div className="px-3 mb-2 flex items-center justify-between">
                <span className={cn('text-[10px] font-mono font-bold uppercase tracking-[0.2em]', group.accent)}>
                  {group.label}
                </span>
                <span className="h-px flex-1 ml-3 bg-border" />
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
                          ? cn(section.activeBorder, 'text-ink shadow-lg')
                          : 'bg-surface-elev-2/25 border-transparent text-ink-secondary hover:bg-surface-elev-2/70 hover:border-border hover:text-ink',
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
                            ? 'bg-surface/60 border-border-strong'
                            : 'bg-surface/40 border-border group-hover:border-border-strong',
                        )}
                      >
                        <Icon className={cn('w-4 h-4', section.iconColor)} />
                      </span>
                      <div className="relative min-w-0 flex-1">
                        <div className="text-[11px] font-mono font-bold uppercase tracking-wide truncate">
                          {section.label}
                        </div>
                        <div className="text-[10px] text-ink-muted truncate">{section.subtitle}</div>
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
                        className="relative p-1 rounded-md text-ink-muted opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-gold-300 hover:bg-surface-elev-3/70 transition-all shrink-0"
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
            <div className="mx-2 p-4 rounded-xl border border-danger/25 bg-danger/10 text-[11px] text-danger font-mono">
              No sections assigned to this account. Contact your Super Admin.
            </div>
          )}
        </nav>

        {role === 'super_admin' && (
          <div className="px-4 py-3 border-t border-border bg-surface/50">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-ink-secondary">
                Show Operations
              </span>
              <button
                type="button"
                onClick={() => setShowOpsVisible((prev) => !prev)}
                className={cn(
                  'inline-flex items-center gap-1.5 px-2 py-1 rounded border text-[10px] font-mono uppercase transition-colors',
                  showOpsVisible
                    ? 'bg-success/10 border-success/30 text-success'
                    : 'bg-surface-elev-2/50 border-border text-ink-muted',
                )}
              >
                <span className={cn('w-1.5 h-1.5 rounded-full', showOpsVisible ? 'bg-success' : 'bg-ink-muted')} />
                {showOpsVisible ? 'SHOW' : 'HIDE'}
              </button>
            </div>
            <span className="text-[9px] text-ink-muted font-mono uppercase tracking-tighter ml-1">
              Toggle ops.qgstore.shop module visibility
            </span>
          </div>
        )}
        <div className="px-4 py-3 border-t border-border bg-surface/50 flex items-center justify-between text-[10px] font-mono text-ink-secondary">
          <span className="uppercase tracking-wider">Scope</span>
          <span className="text-gold-400 font-bold">
            {isProduction ? `${currentSubdomain}.qgstore.shop` : 'qgstore.shop'}
          </span>
        </div>
      </aside>
    </MotionConfig>
  );
}

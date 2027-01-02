import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FormEvent } from "react";
import {
  ArrowRight,
  Calendar,
  Clock,
  MapPin,
  RefreshCw,
  Trash2,
  User,
  Check,
  X,
  DollarSign,
} from 'lucide-react';
import { cn } from '../../lib/utils';

const PIPELINE_STAGES: Array<{
  key: string;
  label: string;
  team: 'Locator' | 'Pricing' | 'Sales Agent' | 'Client Closer & Follow-Up';
}> = [
  { key: 'locator', label: 'Locator — Intake', team: 'Locator' },
  { key: 'pricing', label: 'Pricing — Rate Review', team: 'Pricing' },
  { key: 'sales', label: 'Sales Agent — Outreach', team: 'Sales Agent' },
  { key: 'closer', label: 'Client Closer — Follow-Up', team: 'Client Closer & Follow-Up' },
];

function deriveStage(show: Record<string, unknown>): string {
  const pricing_status = String(show.pricing_status || '');
  const mailshake_status = String(show.mailshake_status || '');
  const signnow_status = String(show.signnow_status || '');

  if (pricing_status !== 'priced') return PIPELINE_STAGES[0].label;
  if (mailshake_status === 'not_started' || !mailshake_status)
    return PIPELINE_STAGES[1].label;
  if (mailshake_status === 'sent' || mailshake_status === 'replied')
    return PIPELINE_STAGES[2].label;
  if (signnow_status) return PIPELINE_STAGES[3].label;
  return PIPELINE_STAGES[2].label;
}

function stageColor(stage: string): string {
  if (stage.startsWith('Locator')) return 'border-section-radar/30 text-section-radar bg-section-radar/10';
  if (stage.startsWith('Pricing')) return 'border-section-pricing/30 text-section-pricing bg-section-pricing/10';
  if (stage.startsWith('Sales')) return 'border-info/30 text-info bg-info/10';
  return 'border-success/30 text-success bg-success/10';
}

function money(value: unknown): string {
  const amount = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(amount) || amount < 0) return '—';
  return `$${amount.toFixed(2)}`;
}

interface OfficeShow {
  id: string;
  show_name: string;
  venue: string | null;
  city_state: string | null;
  start_date: string | null;
  end_date: string | null;
  nights: number | null;
  pricing_status: string;
  booking_platform: string | null;
  cancellation_deadline: string | null;
  hotel_offers: unknown[];
  mailshake_status: string;
  signnow_status: string;
  con_rate: number | null;
  tbo_rate: number | null;
  travellanda_rate: number | null;
  days_until_show: number | null;
  urgency: 'critical' | 'warning' | 'normal';
}

export default function ShowOperations() {
  const [shows, setShows] = useState<OfficeShow[]>([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [quickName, setQuickName] = useState('');
  const [quickVenue, setQuickVenue] = useState('');
  const [quickCity, setQuickCity] = useState('');
  const [quickDate, setQuickDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [stageFilter, setStageFilter] = useState<'all' | string>('all');
  const [selectedShow, setSelectedShow] = useState<OfficeShow | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchShows = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/office/shows', {
        cache: 'no-store',
        credentials: 'include',
      });
      if (response.status === 401) {
        setError('Session expired. Please sign in again.');
        return;
      }
      if (!response.ok) throw new Error(`Unable to load shows (${response.status}).`);
      const payload = await response.json();
      const rows = Array.isArray(payload.shows) ? payload.shows : [];
      setShows(
        rows
          .map((row: Record<string, unknown>) => ({
            id: String(row.id || row.show_key || ''),
            show_name: String(row.show_name || 'Untitled Show'),
            venue: row.venue ?? null,
            city_state: row.city_state ?? null,
            start_date: row.start_date ?? null,
            end_date: row.end_date ?? null,
            nights: typeof row.nights === 'number' ? row.nights : null,
            pricing_status: String(row.pricing_status || 'pending_pricing'),
            booking_platform: row.booking_platform ?? null,
            cancellation_deadline: row.cancellation_deadline ?? null,
            hotel_offers: Array.isArray(row.hotel_offers) ? row.hotel_offers : [],
            mailshake_status: String(row.mailshake_status || 'not_started'),
            signnow_status: String(row.signnow_status || ''),
            con_rate: row.con_rate,
            tbo_rate: row.tbo_rate,
            travellanda_rate: row.travellanda_rate,
            days_until_show: row.days_until_show ?? null,
            urgency: row.urgency || 'normal',
          }))
          .sort(
            (a, b) =>
              (a.days_until_show ?? Number.MAX_SAFE_INTEGER) -
              (b.days_until_show ?? Number.MAX_SAFE_INTEGER),
          ),
      );
    } catch (err: any) {
      setError(err instanceof Error ? err.message : 'Unable to load the show pipeline.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchShows();
  }, [fetchShows]);

  const handleSync = async () => {
    setSyncing(true);
    setNotice('');
    setError('');
    try {
      const response = await fetch('/api/office/shows/sync', {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
      });
      if (response.status === 401) {
        setError('Session expired. Please sign in again.');
        return;
      }
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || `Sync failed (${response.status}).`);
      }
      setNotice('Show sources synced.');
      await fetchShows();
    } catch (err: any) {
      setError(err instanceof Error ? err.message : 'Unable to sync shows.');
    } finally {
      setSyncing(false);
    }
  };

  const handleQuickShow = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/office/shows', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        cache: 'no-store',
        body: JSON.stringify({
          show_name: quickName.trim(),
          venue: quickVenue.trim() || undefined,
          city: quickCity.trim() || undefined,
          start_date: quickDate || undefined,
        }),
      });
      if (response.status === 401) {
        setError('Session expired. Please sign in again.');
        return;
      }
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || `Unable to add show (${response.status}).`);
      }
      setQuickName('');
      setQuickVenue('');
      setQuickCity('');
      setQuickDate('');
      setNotice('Show added to the pipeline.');
      await fetchShows();
    } catch (err: any) {
      setError(err instanceof Error ? err.message : 'Unable to add this show.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteShow = async (showId: string) => {
    setDeletingId(showId);
    setError('');
    try {
      const response = await fetch(`/api/office/shows/${encodeURIComponent(showId)}`, {
        method: 'DELETE',
        credentials: 'include',
        cache: 'no-store',
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || `Delete failed (${response.status}).`);
      }
      setSelectedShow(null);
      setNotice('Show removed from pipeline.');
      await fetchShows();
    } catch (err: any) {
      setError(err instanceof Error ? err.message : 'Unable to delete show.');
    } finally {
      setDeletingId(null);
    }
  };

  const visibleShows = useMemo(() => {
    if (stageFilter === 'all') return shows;
    return shows.filter((show) => deriveStage(show) === stageFilter);
  }, [shows, stageFilter]);

  const urgencyDot = (urgency: string) => {
    if (urgency === 'critical') return 'bg-danger/20 text-danger border border-danger/30';
    if (urgency === 'warning') return 'bg-warning/20 text-warning border border-warning/30';
    return 'bg-surface-elev-2/60 text-ink-secondary border border-border';
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 glass-panel p-4 border-border">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-widest text-section-ops">Show Pipeline</span>
          <h2 className="text-xl font-bold text-ink">Show Operations</h2>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={syncing}
            onClick={handleSync}
            className="flex items-center gap-2 px-3 py-2 rounded-lg border border-border bg-surface/60 text-[10px] font-mono font-bold text-gold-300 uppercase tracking-wider hover:bg-surface-elev-2/60 disabled:opacity-50 transition-all"
          >
            <RefreshCw className={cn('w-3 h-3', syncing && 'animate-spin')} /> {syncing ? 'SYNCING…' : 'SYNC SOURCES'}
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-lg border border-success/25 bg-success/10 px-4 py-3 text-[10px] font-mono text-success uppercase tracking-tighter">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-danger/25 bg-danger/10 px-4 py-3 text-[10px] font-mono text-danger uppercase tracking-tighter">
          {error}
        </div>
      )}

      <div className="glass-panel p-1 border border-border">
        <form onSubmit={handleQuickShow} className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-4 border-b border-border">
          <div className="flex flex-col gap-1.5">
            <span className="text-[9px] font-mono uppercase text-ink-muted">Show Name</span>
            <input
              value={quickName}
              onChange={(e) => setQuickName(e.target.value)}
              placeholder="e.g. CES 2027"
              className="input-dark text-xs"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-[9px] font-mono uppercase text-ink-muted">Venue</span>
            <input
              value={quickVenue}
              onChange={(e) => setQuickVenue(e.target.value)}
              placeholder="Venue"
              className="input-dark text-xs"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-[9px] font-mono uppercase text-ink-muted">City</span>
            <input
              value={quickCity}
              onChange={(e) => setQuickCity(e.target.value)}
              placeholder="City"
              className="input-dark text-xs"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-[9px] font-mono uppercase text-ink-muted">Start Date</span>
            <input type="date" value={quickDate} onChange={(e) => setQuickDate(e.target.value)} className="input-dark text-xs" />
          </div>
          <button
            type="submit"
            disabled={saving || !quickName.trim()}
            className="col-span-1 sm:col-span-1 h-10 bg-gradient-to-r from-gold-500 to-gold-400 hover:from-gold-400 hover:to-gold-300 text-surface text-[10px] font-bold uppercase rounded py-2 disabled:opacity-50"
          >
            Add Show
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-surface/40">
                <th className="px-4 py-3 text-[9px] font-mono uppercase text-ink-secondary tracking-wider">Show</th>
                <th className="px-4 py-3 text-[9px] font-mono uppercase text-ink-secondary tracking-wider">Stage</th>
                <th className="px-4 py-3 text-[9px] font-mono uppercase text-ink-secondary tracking-wider">Venue · City</th>
                <th className="px-4 py-3 text-[9px] font-mono uppercase text-ink-secondary tracking-wider">Dates</th>
                <th className="px-4 py-3 text-[9px] font-mono uppercase text-ink-secondary tracking-wider text-right">Rates</th>
                <th className="px-4 py-3 text-[9px] font-mono uppercase text-ink-secondary tracking-wider text-right">Until</th>
                <th className="px-4 py-3 text-[9px] font-mono uppercase text-ink-secondary tracking-wider">Status</th>
                <th className="px-4 py-3 text-[9px] font-mono uppercase text-ink-secondary tracking-wider text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleShows.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center">
                    <p className="text-[10px] text-ink-muted font-mono uppercase tracking-tighter">
                      {loading ? 'Loading pipeline…' : 'No shows in the radar yet. Add a show or sync sources.'}
                    </p>
                  </td>
                </tr>
              )}
              {visibleShows.map((show) => {
                const stage = deriveStage(show);
                const venueText = [show.venue, show.city_state].filter(Boolean).join(' · ') || '—';
                const dateText = show.start_date
                  ? `${show.start_date}${show.end_date ? ` – ${show.end_date}` : ''}`
                  : '—';
                const bestRate = Math.min(
                  Number(show.con_rate || Infinity),
                  Number(show.tbo_rate || Infinity),
                  Number(show.travellanda_rate || Infinity),
                );
                return (
                  <tr
                    key={show.id}
                    className="border-b border-border hover:bg-surface-elev-2/50 transition-colors group"
                  >
                    <td className="px-4 py-3">
                      <div className="text-sm font-mono text-ink">{show.show_name}</div>
                      <div className="flex items-center gap-2 mt-1">
                        <MapPin className="w-3 h-3 text-ink-muted shrink-0" />
                        <span className="text-[9px] text-ink-secondary font-mono">{venueText}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[9px] font-bold uppercase ${stageColor(stage)}`}
                      >
                        <ArrowRight className="w-2.5 h-2.5 shrink-0" /> {stage.split(' — ')[0]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[10px] font-mono text-ink-secondary">{venueText}</td>
                    <td className="px-4 py-3 text-[10px] font-mono text-ink-secondary">{dateText}</td>
                    <td className="px-4 py-3 text-right text-[10px] font-mono text-ink-secondary">
                      <div>
                        Con {money(show.con_rate)}
                      </div>
                      <div>
                        TBO {money(show.tbo_rate)}
                      </div>
                      <div>
                        Trav {money(show.travellanda_rate)}
                      </div>
                      {Number.isFinite(bestRate) && bestRate >= 0 && (
                        <div className="mt-1 text-[9px] font-mono text-success">
                          Best {money(bestRate)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-mono font-bold ${urgencyDot(show.urgency)}`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full" />
                        {show.days_until_show === null ? '—' : `${show.days_until_show}d`}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[10px] font-mono text-ink-secondary">
                      {show.mailshake_status !== 'not_started' && show.mailshake_status ? (
                        <>
                          <div>{show.mailshake_status.replace(/_/g, ' ')}</div>
                          {show.signnow_status && (
                            <div className="mt-0.5 text-[9px] text-ink-muted">
                              SignNow: {show.signnow_status}
                            </div>
                          )}
                        </>
                      ) : (
                        <span className="text-ink-muted italic">Awaiting outreach</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedShow(show)}
                        className="text-[9px] text-gold-400 hover:text-gold-300 font-mono uppercase tracking-tighter inline-flex items-center gap-1 cursor-pointer"
                        title="Open show details"
                      >
                        <User className="w-3 h-3" /> View
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-4 border-t border-border flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-[9px] font-mono text-ink-secondary uppercase tracking-tighter">
            <button
              type="button"
              onClick={() => setStageFilter('all')}
              className={cn(
                'px-2.5 py-1 rounded border transition-colors cursor-pointer',
                stageFilter === 'all'
                  ? 'bg-gold-500/20 border-gold-400/40 text-gold-300'
                  : 'border-transparent text-ink-secondary hover:bg-surface-elev-2 hover:text-ink',
              )}
            >
              All ({shows.length})
            </button>
            {PIPELINE_STAGES.map((stageItem) => (
              <button
                key={stageItem.key}
                type="button"
                onClick={() => setStageFilter(stageItem.label)}
                className={cn(
                  'px-2.5 py-1 rounded border transition-colors cursor-pointer',
                  stageFilter === stageItem.label
                    ? 'bg-surface-elev-2 border-border-strong text-ink'
                    : 'border-transparent text-ink-secondary hover:bg-surface-elev-2 hover:text-ink',
                )}
              >
                {stageItem.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 text-[9px] font-mono text-ink-secondary">
            <span className="w-1.5 h-1.5 rounded-full bg-gold-400" /> {visibleShows.length} showing
          </div>
        </div>
      </div>

      {selectedShow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-surface/80 backdrop-blur-sm p-4"
          onClick={() => setSelectedShow(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-border-strong bg-surface-elev p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[9px] font-mono uppercase tracking-widest text-gold-400">Show Details</span>
                <h3 className="text-lg font-bold text-ink mt-0.5">{selectedShow.show_name}</h3>
                <p className="text-xs text-ink-secondary font-mono mt-1">
                  {[selectedShow.venue, selectedShow.city_state].filter(Boolean).join(' · ') || 'Venue TBD'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedShow(null)}
                className="p-1.5 rounded-lg border border-border text-ink-secondary hover:text-ink hover:bg-surface-elev-2"
                aria-label="Close show details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-[11px] font-mono">
              <div className="rounded-xl bg-surface/60 border border-border p-3">
                <div className="text-[9px] text-ink-muted uppercase">Dates</div>
                <div className="text-ink mt-1">
                  {selectedShow.start_date ? `${selectedShow.start_date}${selectedShow.end_date ? ` – ${selectedShow.end_date}` : ''}` : 'TBD'}
                </div>
              </div>
              <div className="rounded-xl bg-surface/60 border border-border p-3">
                <div className="text-[9px] text-ink-muted uppercase">Stage</div>
                <div className="text-gold-300 mt-1">{deriveStage(selectedShow)}</div>
              </div>
              <div className="rounded-xl bg-surface/60 border border-border p-3">
                <div className="text-[9px] text-ink-muted uppercase">Rates (Con / TBO / Trav)</div>
                <div className="text-ink mt-1">
                  {money(selectedShow.con_rate)} / {money(selectedShow.tbo_rate)} / {money(selectedShow.travellanda_rate)}
                </div>
              </div>
              <div className="rounded-xl bg-surface/60 border border-border p-3">
                <div className="text-[9px] text-ink-muted uppercase">Cancellation</div>
                <div className="text-ink mt-1">
                  {selectedShow.cancellation_deadline || 'None recorded'}
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-border">
              <button
                type="button"
                disabled={deletingId === selectedShow.id}
                onClick={() => void handleDeleteShow(selectedShow.id)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-danger/30 bg-danger/10 text-danger hover:bg-danger/20 text-[10px] font-mono uppercase disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" /> {deletingId === selectedShow.id ? 'Deleting…' : 'Delete Show'}
              </button>
              <button
                type="button"
                onClick={() => setSelectedShow(null)}
                className="px-4 py-2 rounded-lg bg-surface-elev-2 text-ink hover:bg-surface-elev-3 text-[10px] font-mono uppercase"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
